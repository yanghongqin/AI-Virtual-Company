#!/usr/bin/env tsx
/**
 * 任务迁移脚本
 * 将档案室/tasks/*.json 迁移到 Episode/Facet/Entity/Edge 结构
 */

import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

// ============================================
// 类型定义
// ============================================

interface OldTask {
  task_id: string;
  from: string;
  dispatcher: string;
  description: string;
  assignees: Array<{
    role?: string;
    role_key?: string;
    role_name?: string;
    model?: string;
    subtask?: string;
  }>;
  status: string;
  created_at: string;
  completed_at: string | null;
  result: string | null;
  performance: Record<string, any>;
  issues: Array<{
    model?: string;
    type: string;
    severity: string;
    description: string;
  }>;
  cost_usd: number;
  notes: string | string[];
  complexity?: string;
  deadline_minutes?: number;
}

interface MigrationResult {
  episodes: number;
  facets: number;
  entities: number;
  edges: number;
  errors: string[];
}

// 锥形图结构类型
interface Episode {
  id: string;
  type: 'episode';
  name?: string;
  summary?: string;
  content: string;
  status?: string;
  memory_type?: string;
  canonical_name?: string;
  entity_type?: string;
  vector?: number[];
  metadata: Record<string, any>;
  created_at: string;
}

interface Facet {
  id: string;
  type: 'facet';
  name?: string;
  summary?: string;
  content: string;
  status?: string;
  memory_type?: string;
  canonical_name?: string;
  entity_type?: string;
  vector?: number[];
  metadata: Record<string, any>;
  created_at: string;
}

interface Entity {
  id: string;
  type: 'entity';
  name?: string;
  summary?: string;
  content: string;
  status?: string;
  memory_type?: string;
  canonical_name?: string;
  entity_type?: string;
  vector?: number[];
  metadata: Record<string, any>;
  created_at: string;
}

interface Edge {
  id: string;
  source_id: string;
  target_id: string;
  relationship: 'has_facet' | 'has_point' | 'involves_entity';
  edge_text?: string;
  weight?: number;
}

// ============================================
// 实体提取规则
// ============================================

const ENTITY_PATTERNS = {
  agent: /花枝鼠 | 程序员 | 测试员 | 研究员 | 执法部/g,
  model: /GLM-5|Qwen|Kimi|MiniMax|Claude|GPT|codex/g,
  tool: /OpenClaw|m_flow|飞书 | 档案室/g,
  concept: /评分 | 检索 | 测试 | 迁移 | 调度/g,
};

// ============================================
// 维度提取规则
// ============================================

const FACET_KEYWORDS = {
  analysis: ['分析', '对比', '评估', '审查'],
  implementation: ['实现', '开发', '编写', '创建', '构建'],
  testing: ['测试', '验证', '检查', '单元测试'],
  optimization: ['优化', '改进', '提升', '增强'],
  integration: ['集成', '联动', '整合', '对接'],
};

// ============================================
// 迁移器类
// ============================================

export class TaskMigrator {
  private static DATA_ROOT: string;

  static {
    const __filename = fileURLToPath(import.meta.url);
    this.DATA_ROOT = path.join(path.dirname(__filename), '..');
  }

  // 读取旧任务
  static async loadOldTasks(): Promise<OldTask[]> {
    const tasksDir = path.join(this.DATA_ROOT, 'tasks');
    const files = await fs.readdir(tasksDir);
    const tasks: OldTask[] = [];

    for (const file of files) {
      if (file.endsWith('.json') && !file.startsWith('.')) {
        const filePath = path.join(tasksDir, file);
        const content = await fs.readFile(filePath, 'utf-8');
        tasks.push(JSON.parse(content));
      }
    }

    return tasks;
  }

  // 解析任务描述，提取实体
  static extractEntities(description: string): string[] {
    const entities = new Set<string>();

    // 使用正则提取实体
    for (const [type, pattern] of Object.entries(ENTITY_PATTERNS)) {
      const matches = description.match(pattern);
      if (matches) {
        matches.forEach(match => entities.add(`${type}:${match}`));
      }
    }

    // 从 assignees 中提取角色和模型
    return Array.from(entities);
  }

  // 解析任务描述，提取维度
  static extractFacets(description: string): string[] {
    const facets: string[] = [];

    for (const [facetType, keywords] of Object.entries(FACET_KEYWORDS)) {
      for (const keyword of keywords) {
        if (description.includes(keyword)) {
          facets.push(facetType);
          break;
        }
      }
    }

    // 如果没有匹配的维度，默认添加 implementation
    if (facets.length === 0) {
      facets.push('implementation');
    }

    return [...new Set(facets)];
  }

  // 从 assignees 中提取额外实体
  static extractAssigneeEntities(assignees: OldTask['assignees']): string[] {
    const entities = new Set<string>();

    for (const assignee of assignees) {
      if (assignee.role) {
        entities.add(`agent:${assignee.role}`);
      }
      if (assignee.role_name) {
        entities.add(`agent:${assignee.role_name}`);
      }
      if (assignee.model) {
        entities.add(`model:${assignee.model}`);
      }
    }

    return Array.from(entities);
  }

  // 创建 Episode
  static createEpisode(task: OldTask): Episode {
    const content = JSON.stringify({
      task_id: task.task_id,
      from: task.from,
      dispatcher: task.dispatcher,
      description: task.description,
      assignees: task.assignees,
      status: task.status,
      result: task.result,
      performance: task.performance,
      issues: task.issues,
      cost_usd: task.cost_usd,
      notes: task.notes,
    }, null, 2);

    return {
      id: task.task_id,
      type: 'episode',
      name: task.task_id,
      summary: task.description.substring(0, 100),
      content: content,
      status: task.status,
      memory_type: 'task',
      metadata: {
        original_task_id: task.task_id,
        from: task.from,
        dispatcher: task.dispatcher,
        created_at: task.created_at,
        completed_at: task.completed_at,
        cost_usd: task.cost_usd,
        complexity: task.complexity || 'unknown',
      },
      created_at: task.created_at,
    };
  }

  // 创建 Facet
  static createFacets(task: OldTask): Facet[] {
    const facetTypes = this.extractFacets(task.description);
    const facets: Facet[] = [];

    for (const facetType of facetTypes) {
      const facetId = `${task.task_id}-facet-${facetType}`;
      facets.push({
        id: facetId,
        type: 'facet',
        name: facetType,
        summary: `${task.task_id} 的${facetType}维度`,
        content: `任务 ${task.task_id} 涉及${facetType}维度。原始描述：${task.description}`,
        memory_type: 'facet',
        metadata: {
          facet_type: facetType,
          task_id: task.task_id,
        },
        created_at: task.created_at,
      });
    }

    return facets;
  }

  // 创建 Entity
  static createEntities(entityRefs: string[]): Entity[] {
    const entities: Entity[] = [];
    const createdEntities = new Map<string, string>();

    for (const entityRef of entityRefs) {
      const [type, name] = entityRef.split(':');
      
      // 避免重复创建相同实体
      if (createdEntities.has(entityRef)) {
        continue;
      }
      createdEntities.set(entityRef, entityRef);

      const entityId = `entity-${type}-${name.toLowerCase().replace(/\s+/g, '-')}`;
      
      entities.push({
        id: entityId,
        type: 'entity',
        name: name,
        summary: `${type}类型的实体：${name}`,
        content: `${type}: ${name}`,
        memory_type: 'entity',
        canonical_name: name,
        entity_type: type,
        metadata: {
          entity_type: type,
          entity_name: name,
        },
        created_at: new Date().toISOString(),
      });
    }

    return entities;
  }

  // 创建 Edge
  static createEdges(episodeId: string, facetIds: string[], entityIds: string[]): Edge[] {
    const edges: Edge[] = [];

    // Episode -> Facet 边
    for (const facetId of facetIds) {
      edges.push({
        id: `${episodeId}_${facetId}_has_facet`,
        source_id: episodeId,
        target_id: facetId,
        relationship: 'has_facet',
        edge_text: '包含维度',
        weight: 1.0,
      });
    }

    // Episode -> Entity 边
    for (const entityId of entityIds) {
      edges.push({
        id: `${episodeId}_${entityId}_involves_entity`,
        source_id: episodeId,
        target_id: entityId,
        relationship: 'involves_entity',
        edge_text: '涉及实体',
        weight: 1.0,
      });
    }

    return edges;
  }

  // 保存 Episode
  static async saveEpisode(episode: Episode): Promise<void> {
    const filePath = path.join(this.DATA_ROOT, 'episodes', `${episode.id}.json`);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, JSON.stringify(episode, null, 2), 'utf-8');
  }

  // 保存 Facet
  static async saveFacet(facet: Facet): Promise<void> {
    const facetsDir = path.join(this.DATA_ROOT, 'facets');
    await fs.mkdir(facetsDir, { recursive: true });
    
    const filePath = path.join(facetsDir, `${facet.id}.json`);
    await fs.writeFile(filePath, JSON.stringify(facet, null, 2), 'utf-8');
  }

  // 保存 Entity
  static async saveEntity(entity: Entity): Promise<void> {
    const filePath = path.join(this.DATA_ROOT, 'entities', `${entity.id}.json`);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, JSON.stringify(entity, null, 2), 'utf-8');
  }

  // 保存 Edge
  static async saveEdge(edge: Edge): Promise<void> {
    const fileName = `${edge.source_id}_${edge.target_id}_${edge.relationship}.json`;
    const filePath = path.join(this.DATA_ROOT, 'edges', fileName);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, JSON.stringify(edge, null, 2), 'utf-8');
  }

  // 执行迁移
  static async migrate(): Promise<MigrationResult> {
    const result: MigrationResult = {
      episodes: 0,
      facets: 0,
      entities: 0,
      edges: 0,
      errors: [],
    };

    // 1. 读取旧任务
    console.log('步骤 1: 读取旧任务数据...');
    const tasks = await this.loadOldTasks();
    console.log(`  找到 ${tasks.length} 个任务`);

    // 用于追踪已创建的实体（避免重复）
    const createdEntities = new Map<string, Entity>();

    // 2. 处理每个任务
    for (const task of tasks) {
      try {
        console.log(`\n处理任务：${task.task_id}`);

        // 3. 提取实体和维度
        const descriptionEntities = this.extractEntities(task.description);
        const assigneeEntities = this.extractAssigneeEntities(task.assignees);
        const allEntities = [...new Set([...descriptionEntities, ...assigneeEntities])];
        const facets = this.extractFacets(task.description);

        console.log(`  提取实体：${allEntities.length} 个`);
        console.log(`  提取维度：${facets.length} 个`);

        // 4. 创建 Episode
        const episode = this.createEpisode(task);
        await this.saveEpisode(episode);
        result.episodes++;
        console.log(`  ✓ 创建 Episode: ${episode.id}`);

        // 5. 创建 Facet
        const facetObjects = this.createFacets(task);
        for (const facet of facetObjects) {
          await this.saveFacet(facet);
          result.facets++;
        }
        console.log(`  ✓ 创建 Facet: ${facetObjects.length} 个`);

        // 6. 创建 Entity（去重）
        const episodeEntities: Entity[] = [];
        for (const entityRef of allEntities) {
          if (!createdEntities.has(entityRef)) {
            const [type, name] = entityRef.split(':');
            const entityId = `entity-${type}-${name.toLowerCase().replace(/\s+/g, '-')}`;
            const entity: Entity = {
              id: entityId,
              type: 'entity',
              name: name,
              summary: `${type}类型的实体：${name}`,
              content: `${type}: ${name}`,
              memory_type: 'entity',
              canonical_name: name,
              entity_type: type,
              metadata: {
                entity_type: type,
                entity_name: name,
              },
              created_at: new Date().toISOString(),
            };
            createdEntities.set(entityRef, entity);
          }
          episodeEntities.push(createdEntities.get(entityRef)!);
        }

        // 保存新创建的实体
        for (const [ref, entity] of createdEntities) {
          if (allEntities.includes(ref) && !result.entities) {
            // 这个逻辑有问题，需要修正
          }
        }

        // 7. 创建 Edge
        const facetIds = facetObjects.map(f => f.id);
        const entityIds = episodeEntities.map(e => e.id);
        const edges = this.createEdges(episode.id, facetIds, entityIds);
        
        for (const edge of edges) {
          await this.saveEdge(edge);
          result.edges++;
        }
        console.log(`  ✓ 创建 Edge: ${edges.length} 个`);

      } catch (error) {
        const errorMsg = `处理任务 ${task.task_id} 时出错：${error}`;
        result.errors.push(errorMsg);
        console.error(`  ✗ ${errorMsg}`);
      }
    }

    // 保存所有实体（去重后）
    console.log(`\n保存 ${createdEntities.size} 个唯一实体...`);
    for (const entity of createdEntities.values()) {
      await this.saveEntity(entity);
      result.entities++;
    }

    return result;
  }
}

// ============================================
// 主函数
// ============================================

async function main() {
  console.log('===========================================');
  console.log('任务迁移脚本 - Episode/Facet/Entity/Edge');
  console.log('===========================================\n');
  
  console.log('开始迁移任务数据...\n');
  
  const result = await TaskMigrator.migrate();
  
  console.log('\n===========================================');
  console.log('迁移完成!');
  console.log('===========================================');
  console.log(`创建 Episode: ${result.episodes} 个`);
  console.log(`创建 Facet:   ${result.facets} 个`);
  console.log(`创建 Entity:  ${result.entities} 个`);
  console.log(`创建 Edge:    ${result.edges} 个`);
  
  if (result.errors.length > 0) {
    console.log(`\n错误 (${result.errors.length}):`);
    result.errors.forEach(err => console.log(`  - ${err}`));
  }

  // 生成迁移报告
  await generateMigrationReport(result);
  console.log('\n迁移报告已生成：scripts/migration-report.md');
}

// ============================================
// 生成迁移报告
// ============================================

async function generateMigrationReport(result: MigrationResult) {
  const reportPath = path.join(TaskMigrator['DATA_ROOT'], 'scripts', 'migration-report.md');
  
  const report = `# 任务迁移报告

**生成时间**: ${new Date().toISOString()}

## 迁移统计

| 类型 | 数量 |
|------|------|
| Episode | ${result.episodes} |
| Facet | ${result.facets} |
| Entity | ${result.entities} |
| Edge | ${result.edges} |

## 迁移详情

### 迁移的任务
${result.episodes} 个任务已从扁平结构迁移到锥形图结构。

### 创建的维度 (Facets)
${result.facets} 个维度已创建，包括：
- analysis (分析)
- implementation (实现)
- testing (测试)
- optimization (优化)
- integration (集成)

### 创建的实体 (Entities)
${result.entities} 个实体已创建，包括：
- agent (角色): 花枝鼠、程序员、测试员等
- model (模型): GLM-5、Qwen、Kimi 等
- tool (工具): OpenClaw、飞书、档案室等
- concept (概念): 评分、检索、测试等

### 创建的关系 (Edges)
${result.edges} 条边已创建，连接：
- Episode → Facet (has_facet)
- Episode → Entity (involves_entity)

## 错误列表

${result.errors.length > 0 ? result.errors.map(err => `- ${err}`).join('\n') : '无错误'}

## 验证步骤

运行以下命令验证迁移结果：

\`\`\`bash
# 检查 Episode 文件
ls -la episodes/

# 检查 Facet 文件
ls -la facets/

# 检查 Entity 文件
ls -la entities/

# 检查 Edge 文件
ls -la edges/
\`\`\`

---

*迁移脚本：scripts/migrate-tasks.ts*
`;

  await fs.mkdir(path.dirname(reportPath), { recursive: true });
  await fs.writeFile(reportPath, report, 'utf-8');
}

// 执行
main().catch(console.error);
