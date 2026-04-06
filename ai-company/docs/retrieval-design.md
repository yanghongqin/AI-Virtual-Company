# AI 虚拟公司检索系统设计文档

> 基于 m_flow Bundle Search 算法的简化版实现方案

## 1. Bundle Search 核心流程分析

### 1.1 m_flow 原始算法概述

m_flow 的 Bundle Search 是一种**基于路径成本**的 episodic memory 检索算法，核心思想是：

- **Episode（情节）**：最高层级的记忆单元，代表一个完整的事件或任务
- **Facet（方面）**：Episode 的子单元，描述情节的不同维度
- **FacetPoint（要点）**：Facet 的具体内容点
- **Entity（实体）**：参与情节的人、物、概念等

### 1.2 核心检索流程

```
┌─────────────────────────────────────────────────────────────────┐
│                    Bundle Search 流程                            │
├─────────────────────────────────────────────────────────────────┤
│  1. 查询预处理 (Query Preprocessing)                             │
│     ├── 文本向量化                                               │
│     ├── 时间解析（可选）                                          │
│     └── 关键词提取                                               │
│                                                                  │
│  2. 向量搜索 (Vector Search)                                     │
│     ├── 多 Collection 并行搜索                                   │
│     ├── Episode / Facet / Point / Entity / Edge                  │
│     └── 返回带距离分数的候选节点                                  │
│                                                                  │
│  3. 匹配加分 (Match Bonus)                                       │
│     ├── 精确匹配奖励                                              │
│     └── 关键词匹配奖励                                            │
│                                                                  │
│  4. 两阶段图投影 (Two-phase Projection)                          │
│     ├── Phase 1: 初始投影（基于候选节点）                          │
│     └── Phase 2: 邻居扩展（按类型优先级排序）                       │
│                                                                  │
│  5. 关系索引构建 (Relationship Index)                            │
│     ├── 建立 Episode-Facet-Point-Entity 关系映射                  │
│     └── 构建邻接表                                               │
│                                                                  │
│  6. Bundle 评分 (Bundle Scoring)                                 │
│     ├── 计算各节点直接命中成本                                    │
│     ├── 计算路径传播成本（Point→Facet→Episode）                   │
│     ├── 计算实体关联成本（Entity→Episode/Facet）                  │
│     └── 选择每个 Episode 的最低成本路径                           │
│                                                                  │
│  7. 结果组装 (Output Assembly)                                   │
│     ├── 按分数排序                                               │
│     ├── 应用时间奖励（可选）                                       │
│     └── 返回 Top-K 边列表                                         │
└─────────────────────────────────────────────────────────────────┘
```

### 1.3 路径成本计算模型

Bundle Search 的核心是**路径成本最小化**，成本公式：

```
总成本 = 节点距离 + 边距离 + 跳数惩罚

其中：
- 节点距离：向量搜索返回的语义距离（越小越相似）
- 边距离：关系边的语义距离（通过 Edge embedding 查询获得）
- 跳数惩罚：每经过一跳增加的固定成本
```

**路径类型优先级**（按成本从低到高）：
1. `direct_episode` - 直接命中 Episode（+直接惩罚）
2. `facet` - 通过 Facet 命中
3. `point` - 通过 Point→Facet→Episode
4. `entity` - 通过 Entity→Episode
5. `facet_entity` - 通过 Entity→Facet→Episode

### 1.4 关键配置参数

```python
class EpisodicConfig:
    top_k: int = 10                          # 返回结果数
    wide_search_top_k: int = 200             # 向量搜索候选池
    max_relevant_ids: int = 100              # 最大相关节点数
    triplet_distance_penalty: float = 1.0    # 未命中节点惩罚
    edge_miss_cost: float = 0.5              # 边未命中成本
    hop_cost: float = 0.3                    # 每跳成本
    direct_episode_penalty: float = 0.2      # 直接命中 Episode 惩罚
    max_facets_per_episode: int = 3          # 每 Episode 最大 Facet 数
    max_points_per_facet: int = 2            # 每 Facet 最大 Point 数
```

---

## 2. 简化版设计方案

### 2.1 设计原则

1. **无图数据库**：不使用 Neo4j 等图数据库，用文件系统模拟层级结构
2. **扁平化存储**：用 JSON 文件存储节点和边，内存中构建索引
3. **延迟优先**：优化检索延迟，适合实时调度场景
4. **TypeScript 原生**：与现有代码库无缝集成

### 2.2 数据模型映射

将 m_flow 的图模型映射到 AI 虚拟公司的档案室结构：

| m_flow 概念 | AI 虚拟公司映射 | 存储位置 |
|------------|----------------|----------|
| Episode | Task | `档案室/tasks/*.json` |
| Facet | Task 字段分组 | Task JSON 内嵌 |
| FacetPoint | 具体字段值 | Task JSON 字段 |
| Entity | Agent / Model / Role | `档案室/entities/*.json` |
| Edge | 关系定义 | `档案室/edges/*.json` |

### 2.3 锥形结构模拟

用文件系统目录结构模拟锥形层级：

```
档案室/
├── episodes/              # Episode 存储（任务记录）
│   └── TASK-XXX.json      # 每个任务一个文件
├── entities/              # Entity 存储（代理、模型等）
│   ├── AGENT-XXX.json     # 代理实体
│   └── MODEL-XXX.json     # 模型实体
├── edges/                 # 关系边存储
│   └── REL-XXX.json       # 关系定义
└── index/                 # 索引文件（自动生成）
    ├── episode_facet.json # Episode-Facet 映射
    ├── facet_entity.json  # Facet-Entity 映射
    └── node_vectors.json  # 节点向量缓存
```

---

## 3. 伪代码实现

### 3.1 核心类型定义

```typescript
// types/retrieval.ts

// 节点类型
interface ArchiveNode {
  id: string;
  type: 'episode' | 'facet' | 'point' | 'entity';
  content: string;           // 用于向量化的文本内容
  vector?: number[];         // 预计算向量（可选）
  metadata: Record<string, any>;
  created_at: string;
}

// 边类型
interface ArchiveEdge {
  id: string;
  source_id: string;
  target_id: string;
  relationship: string;      // has_facet | has_point | involves_entity
  edge_text?: string;        // 用于边向量化
  weight?: number;
}

// Bundle 定义
interface EpisodeBundle {
  episode_id: string;
  score: number;             // 总成本（越小越好）
  best_path: 'direct_episode' | 'facet' | 'point' | 'entity' | 'facet_entity';
  best_support_id?: string;  // 最佳支持节点 ID
  best_facet_id?: string;
  best_point_id?: string;
  best_entity_id?: string;
}

// 关系索引
interface RelationshipIndex {
  episode_ids: Set<string>;
  facet_ids: Set<string>;
  point_ids: Set<string>;
  entity_ids: Set<string>;
  
  // 邻接表
  facets_by_episode: Map<string, Set<string>>;
  points_by_facet: Map<string, Set<string>>;
  entities_by_episode: Map<string, Set<string>>;
  entities_by_facet: Map<string, Set<string>>;
  
  // 边查找
  ep_facet_edge: Map<string, ArchiveEdge>;      // key: "ep|facet"
  facet_point_edge: Map<string, ArchiveEdge>;   // key: "facet|point"
  ep_entity_edge: Map<string, ArchiveEdge>;     // key: "ep|entity"
  facet_entity_edge: Map<string, ArchiveEdge>;  // key: "facet|entity"
}

// 检索配置
interface RetrievalConfig {
  top_k: number;
  wide_search_top_k: number;
  max_relevant_ids: number;
  triplet_distance_penalty: number;
  edge_miss_cost: number;
  hop_cost: number;
  direct_episode_penalty: number;
  max_facets_per_episode: number;
  max_points_per_facet: number;
}
```

### 3.2 主检索流程

```typescript
// retrieval/bundleSearch.ts

async function bundleSearch(
  query: string,
  config: RetrievalConfig
): Promise<ArchiveEdge[]> {
  
  // Step 1: 查询预处理
  const queryVector = await embedText(query);
  
  // Step 2: 向量搜索（多集合并行）
  const [episodeHits, entityHits, edgeHits] = await Promise.all([
    vectorSearch('episodes', queryVector, config.wide_search_top_k),
    vectorSearch('entities', queryVector, config.wide_search_top_k),
    vectorSearch('edges', queryVector, config.wide_search_top_k / 2)
  ]);
  
  // 合并节点距离
  const nodeDistances = new Map<string, number>();
  for (const hit of [...episodeHits, ...entityHits]) {
    const prev = nodeDistances.get(hit.id);
    if (prev === undefined || hit.distance < prev) {
      nodeDistances.set(hit.id, hit.distance);
    }
  }
  
  // Step 3: 两阶段投影
  const relevantIds = selectRelevantIds(nodeDistances, config.max_relevant_ids);
  const memoryFragment = await twoPhaseProjection(relevantIds, config);
  
  // Step 4: 构建关系索引
  const index = buildRelationshipIndex(memoryFragment);
  
  // Step 5: 构建边命中映射
  const edgeHitMap = buildEdgeHitMap(edgeHits);
  
  // Step 6: 计算 Bundle 分数
  const bundles = computeEpisodeBundles(index, nodeDistances, edgeHitMap, config);
  
  // Step 7: 排序并取 Top-K
  const topBundles = bundles
    .sort((a, b) => a.score - b.score)
    .slice(0, config.top_k);
  
  // Step 8: 组装输出
  return assembleOutputEdges(topBundles, index, nodeDistances, edgeHitMap, config);
}
```

### 3.3 Bundle 评分核心算法

```typescript
// retrieval/bundleScorer.ts

function computeEpisodeBundles(
  index: RelationshipIndex,
  nodeDistances: Map<string, number>,
  edgeHitMap: Map<string, number>,
  config: RetrievalConfig
): EpisodeBundle[] {
  
  const INF = Infinity;
  const bundles: EpisodeBundle[] = [];
  
  // 辅助函数：获取节点直接成本
  const directCost = (nid: string): number => {
    return nodeDistances.get(nid) ?? INF;
  };
  
  // 辅助函数：获取边成本
  const getEdgeCost = (edge: ArchiveEdge): number => {
    const key = edge.edge_text || edge.relationship;
    return edgeHitMap.get(key) ?? config.edge_miss_cost;
  };
  
  // 预计算各节点直接成本
  const pointDirect = new Map<string, number>();
  for (const pid of index.point_ids) {
    pointDirect.set(pid, directCost(pid));
  }
  
  const facetDirect = new Map<string, number>();
  for (const fid of index.facet_ids) {
    facetDirect.set(fid, directCost(fid));
  }
  
  const entityDirect = new Map<string, number>();
  for (const eid of index.entity_ids) {
    entityDirect.set(eid, directCost(eid));
  }
  
  // Step 1: 计算 Facet 成本（考虑多路径传播）
  const facetCost = new Map<string, number>();
  const facetBestFrom = new Map<string, { kind: string; id: string; cost: number }>();
  
  for (const fid of index.facet_ids) {
    let best = facetDirect.get(fid) ?? INF;
    facetBestFrom.set(fid, { kind: 'direct', id: fid, cost: best });
    
    // 路径 1: 通过 Point → Facet
    const points = index.points_by_facet.get(fid) ?? new Set();
    for (const pid of points) {
      const pd = pointDirect.get(pid) ?? INF;
      if (pd === INF) continue;
      
      const edge = index.facet_point_edge.get(`${fid}|${pid}`);
      if (!edge) continue;
      
      const cost = pd + getEdgeCost(edge) + config.hop_cost;
      if (cost < best) {
        best = cost;
        facetBestFrom.set(fid, { kind: 'point', id: pid, cost });
      }
    }
    
    // 路径 2: 通过 Entity → Facet
    const entities = index.entities_by_facet.get(fid) ?? new Set();
    for (const eid of entities) {
      const ed = entityDirect.get(eid) ?? INF;
      if (ed === INF) continue;
      
      const edge = index.facet_entity_edge.get(`${fid}|${eid}`);
      if (!edge) continue;
      
      const cost = ed + getEdgeCost(edge) + config.hop_cost;
      if (cost < best) {
        best = cost;
        facetBestFrom.set(fid, { kind: 'facet_entity', id: eid, cost });
      }
    }
    
    facetCost.set(fid, best);
  }
  
  // Step 2: 计算 Episode Bundle 成本
  for (const ep of index.episode_ids) {
    const rawDirect = nodeDistances.get(ep) ?? INF;
    let best = rawDirect !== INF ? rawDirect + config.direct_episode_penalty : INF;
    let bestPath: EpisodeBundle['best_path'] = 'direct_episode';
    let bestSupport = ep;
    let bestFacetId: string | undefined;
    let bestPointId: string | undefined;
    let bestEntityId: string | undefined;
    
    // 路径 1: 通过 Facet → Episode
    const facets = index.facets_by_episode.get(ep) ?? new Set();
    for (const fid of facets) {
      const fc = facetCost.get(fid) ?? INF;
      if (fc === INF) continue;
      
      const edge = index.ep_facet_edge.get(`${ep}|${fid}`);
      if (!edge) continue;
      
      // Facet 直接命中的折扣
      const facetDirectScore = facetDirect.get(fid) ?? INF;
      let effectiveEdgeCost = getEdgeCost(edge);
      let effectiveHopCost = config.hop_cost;
      
      if (facetDirectScore < 0.1) {
        effectiveEdgeCost = 0.1;
        effectiveHopCost = 0.05;
      } else if (facetDirectScore < 0.2) {
        effectiveEdgeCost *= 0.3;
        effectiveHopCost *= 0.3;
      }
      
      const cost = fc + effectiveEdgeCost + effectiveHopCost;
      if (cost < best) {
        best = cost;
        const from = facetBestFrom.get(fid)!;
        
        if (from.kind === 'point') {
          bestPath = 'point';
          bestSupport = from.id;
          bestPointId = from.id;
          bestEntityId = undefined;
        } else if (from.kind === 'facet_entity') {
          bestPath = 'facet_entity';
          bestSupport = from.id;
          bestPointId = undefined;
          bestEntityId = from.id;
        } else {
          bestPath = 'facet';
          bestSupport = fid;
          bestPointId = undefined;
          bestEntityId = undefined;
        }
        bestFacetId = fid;
      }
    }
    
    // 路径 2: 通过 Entity → Episode
    const entities = index.entities_by_episode.get(ep) ?? new Set();
    for (const eid of entities) {
      const ed = entityDirect.get(eid) ?? INF;
      if (ed === INF) continue;
      
      const edge = index.ep_entity_edge.get(`${ep}|${eid}`);
      if (!edge) continue;
      
      const cost = ed + getEdgeCost(edge) + config.hop_cost;
      if (cost < best) {
        best = cost;
        bestPath = 'entity';
        bestSupport = eid;
        bestFacetId = undefined;
        bestPointId = undefined;
        bestEntityId = eid;
      }
    }
    
    if (best !== INF) {
      bundles.push({
        episode_id: ep,
        score: best,
        best_path: bestPath,
        best_support_id: bestSupport,
        best_facet_id: bestFacetId,
        best_point_id: bestPointId,
        best_entity_id: bestEntityId
      });
    }
  }
  
  return bundles;
}
```

### 3.4 关系索引构建

```typescript
// retrieval/indexBuilder.ts

function buildRelationshipIndex(memoryFragment: {
  nodes: Map<string, ArchiveNode>;
  edges: ArchiveEdge[];
}): RelationshipIndex {
  
  const index: RelationshipIndex = {
    episode_ids: new Set(),
    facet_ids: new Set(),
    point_ids: new Set(),
    entity_ids: new Set(),
    
    facets_by_episode: new Map(),
    points_by_facet: new Map(),
    entities_by_episode: new Map(),
    entities_by_facet: new Map(),
    
    ep_facet_edge: new Map(),
    facet_point_edge: new Map(),
    ep_entity_edge: new Map(),
    facet_entity_edge: new Map()
  };
  
  for (const edge of memoryFragment.edges) {
    const rel = edge.relationship;
    const source = memoryFragment.nodes.get(edge.source_id);
    const target = memoryFragment.nodes.get(edge.target_id);
    
    if (!source || !target) continue;
    
    const t1 = source.type;
    const t2 = target.type;
    const id1 = edge.source_id;
    const id2 = edge.target_id;
    
    // Episode has_facet Facet
    if (rel === 'has_facet') {
      if (t1 === 'episode' && t2 === 'facet') {
        index.episode_ids.add(id1);
        index.facet_ids.add(id2);
        addToSetMap(index.facets_by_episode, id1, id2);
        index.ep_facet_edge.set(`${id1}|${id2}`, edge);
      } else if (t2 === 'episode' && t1 === 'facet') {
        index.episode_ids.add(id2);
        index.facet_ids.add(id1);
        addToSetMap(index.facets_by_episode, id2, id1);
        index.ep_facet_edge.set(`${id2}|${id1}`, edge);
      }
    }
    
    // Facet has_point Point
    else if (rel === 'has_point') {
      if (t1 === 'facet' && t2 === 'point') {
        index.facet_ids.add(id1);
        index.point_ids.add(id2);
        addToSetMap(index.points_by_facet, id1, id2);
        index.facet_point_edge.set(`${id1}|${id2}`, edge);
      } else if (t2 === 'facet' && t1 === 'point') {
        index.facet_ids.add(id2);
        index.point_ids.add(id1);
        addToSetMap(index.points_by_facet, id2, id1);
        index.facet_point_edge.set(`${id2}|${id1}`, edge);
      }
    }
    
    // involves_entity 关系
    else if (rel === 'involves_entity') {
      // Episode involves Entity
      if (t1 === 'episode' && t2 === 'entity') {
        index.episode_ids.add(id1);
        index.entity_ids.add(id2);
        addToSetMap(index.entities_by_episode, id1, id2);
        index.ep_entity_edge.set(`${id1}|${id2}`, edge);
      } else if (t2 === 'episode' && t1 === 'entity') {
        index.episode_ids.add(id2);
        index.entity_ids.add(id1);
        addToSetMap(index.entities_by_episode, id2, id1);
        index.ep_entity_edge.set(`${id2}|${id1}`, edge);
      }
      // Facet involves Entity
      else if (t1 === 'facet' && t2 === 'entity') {
        index.facet_ids.add(id1);
        index.entity_ids.add(id2);
        addToSetMap(index.entities_by_facet, id1, id2);
        index.facet_entity_edge.set(`${id1}|${id2}`, edge);
      } else if (t2 === 'facet' && t1 === 'entity') {
        index.facet_ids.add(id2);
        index.entity_ids.add(id1);
        addToSetMap(index.entities_by_facet, id2, id1);
        index.facet_entity_edge.set(`${id2}|${id1}`, edge);
      }
    }
  }
  
  return index;
}

// 辅助函数：添加到 Map<string, Set<string>>
function addToSetMap(
  map: Map<string, Set<string>>,
  key: string,
  value: string
): void {
  if (!map.has(key)) {
    map.set(key, new Set());
  }
  map.get(key)!.add(value);
}
```

### 3.5 向量搜索实现（基于文件系统）

```typescript
// retrieval/vectorSearch.ts

interface VectorHit {
  id: string;
  distance: number;
  content: string;
  metadata: Record<string, any>;
}

// 简单的内存向量存储（生产环境可替换为 HNSW 或向量数据库）
class FileSystemVectorStore {
  private vectors = new Map<string, { id: string; vector: number[]; content: string }>();
  
  async loadFromDirectory(dirPath: string): Promise<void> {
    const files = await fs.readdir(dirPath);
    for (const file of files) {
      if (!file.endsWith('.json')) continue;
      const content = await fs.readFile(path.join(dirPath, file), 'utf-8');
      const data = JSON.parse(content);
      
      // 如果已有预计算向量，直接使用
      if (data.vector) {
        this.vectors.set(data.id, {
          id: data.id,
          vector: data.vector,
          content: data.content || ''
        });
      } else {
        // 否则实时计算
        const vector = await embedText(data.content || JSON.stringify(data));
        this.vectors.set(data.id, {
          id: data.id,
          vector,
          content: data.content || ''
        });
      }
    }
  }
  
  async search(queryVector: number[], topK: number): Promise<VectorHit[]> {
    const results: VectorHit[] = [];
    
    for (const [id, data] of this.vectors) {
      const distance = cosineDistance(queryVector, data.vector);
      results.push({
        id,
        distance,
        content: data.content,
        metadata: {}
      });
    }
    
    // 按距离排序（越小越相似）
    results.sort((a, b) => a.distance - b.distance);
    return results.slice(0, topK);
  }
}

// 余弦距离计算
function cosineDistance(a: number[], b: number[]): number {
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return 1 - dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

// 文本向量化（使用 OpenAI 或其他 embedding API）
async function embedText(text: string): Promise<number[]> {
  // 实际实现调用 embedding API
  // 这里返回 mock 数据用于演示
  return new Array(1536).fill(0).map(() => Math.random() - 0.5);
}
```

---

## 4. 与现有档案室结构的集成

### 4.1 现有数据结构映射

AI 虚拟公司的 Task 记录可以直接映射为 Episode：

```typescript
// 将现有 Task JSON 转换为 Episode 节点
function taskToEpisode(task: TaskRecord): ArchiveNode {
  return {
    id: task.task_id,
    type: 'episode',
    content: `${task.description} ${task.result || ''}`,
    metadata: {
      from: task.from,
      dispatcher: task.dispatcher,
      status: task.status,
      created_at: task.created_at,
      completed_at: task.completed_at,
      cost_usd: task.cost_usd
    },
    created_at: task.created_at
  };
}

// 从 Task 提取 Facets
function extractFacetsFromTask(task: TaskRecord): ArchiveNode[] {
  const facets: ArchiveNode[] = [];
  
  // Performance Facet
  if (task.performance) {
    facets.push({
      id: `${task.task_id}-performance`,
      type: 'facet',
      content: '任务执行绩效',
      metadata: { parent_episode: task.task_id }
    });
    
    // Performance Points
    for (const [model, perf] of Object.entries(task.performance)) {
      facets.push({
        id: `${task.task_id}-perf-${model}`,
        type: 'point',
        content: `${model}: ${perf.status}, 延迟 ${perf.latency_seconds}s`,
        metadata: {
          parent_facet: `${task.task_id}-performance`,
          model,
          ...perf
        }
      });
    }
  }
  
  // Issues Facet
  if (task.issues && task.issues.length > 0) {
    facets.push({
      id: `${task.task_id}-issues`,
      type: 'facet',
      content: '任务问题记录',
      metadata: { parent_episode: task.task_id }
    });
    
    for (let i = 0; i < task.issues.length; i++) {
      const issue = task.issues[i];
      facets.push({
        id: `${task.task_id}-issue-${i}`,
        type: 'point',
        content: `${issue.type}: ${issue.description}`,
        metadata: {
          parent_facet: `${task.task_id}-issues`,
          ...issue
        }
      });
    }
  }
  
  return facets;
}
```

### 4.2 关系边生成

```typescript
// 从 Task 记录生成关系边
function generateEdgesFromTask(task: TaskRecord): ArchiveEdge[] {
  const edges: ArchiveEdge[] = [];
  
  // Episode -> Performance Facet
  if (task.performance) {
    edges.push({
      id: `rel-${task.task_id}-perf`,
      source_id: task.task_id,
      target_id: `${task.task_id}-performance`,
      relationship: 'has_facet',
      edge_text: 'has performance data'
    });
  }
  
  // Episode -> Issues Facet
  if (task.issues && task.issues.length > 0) {
    edges.push({
      id: `rel-${task.task_id}-issues`,
      source_id: task.task_id,
      target_id: `${task.task_id}-issues`,
      relationship: 'has_facet',
      edge_text: 'has issues'
    });
  }
  
  // Episode involves Agent (from assignees)
  for (const assignee of task.assignees) {
    edges.push({
      id: `rel-${task.task_id}-${assignee.model}`,
      source_id: task.task_id,
      target_id: `AGENT-${assignee.model}`,
      relationship: 'involves_entity',
      edge_text: `assigned to ${assignee.role}`
    });
  }
  
  return edges;
}
```

### 4.3 初始化脚本

```typescript
// scripts/initRetrieval.ts

async function initializeRetrievalSystem(): Promise<void> {
  const archivePath = './ai-company/档案室';
  
  // 1. 读取所有 Task 记录
  const taskFiles = await fs.readdir(`${archivePath}/tasks`);
  const tasks: TaskRecord[] = [];
  
  for (const file of taskFiles) {
    if (file.endsWith('.json') && !file.startsWith('.')) {
      const content = await fs.readFile(`${archivePath}/tasks/${file}`, 'utf-8');
      tasks.push(JSON.parse(content));
    }
  }
  
  // 2. 生成 Episode 节点
  const episodes = tasks.map(taskToEpisode);
  
  // 3. 生成 Facet 和 Point 节点
  const allFacets: ArchiveNode[] = [];
  for (const task of tasks) {
    allFacets.push(...extractFacetsFromTask(task));
  }
  
  // 4. 生成边
  const allEdges: ArchiveEdge[] = [];
  for (const task of tasks) {
    allEdges.push(...generateEdgesFromTask(task));
  }
  
  // 5. 保存到对应目录
  for (const ep of episodes) {
    await fs.writeFile(
      `${archivePath}/episodes/${ep.id}.json`,
      JSON.stringify(ep, null, 2)
    );
  }
  
  for (const facet of allFacets) {
    await fs.writeFile(
      `${archivePath}/entities/${facet.id}.json`,
      JSON.stringify(facet, null, 2)
    );
  }
  
  for (const edge of allEdges) {
    await fs.writeFile(
      `${archivePath}/edges/${edge.id}.json`,
      JSON.stringify(edge, null, 2)
    );
  }
  
  console.log(`初始化完成: ${episodes.length} episodes, ${allFacets.length} facets/points, ${allEdges.length} edges`);
}
```

---

## 5. 关键设计点详解

### 5.1 无图数据库的路径评分实现

**核心思路**：用内存中的 Map 结构替代图数据库的遍历查询

```
传统图数据库方式:
  MATCH (e:Episode)-[:has_facet]->(f:Facet)-[:has_point]->(p:Point)
  WHERE p.id IN $candidate_ids
  RETURN e, f, p, cost

简化版内存实现:
  // 1. 预构建邻接表（一次性）
  facets_by_episode: Map<episode_id, Set<facet_id>>
  points_by_facet: Map<facet_id, Set<point_id>>
  
  // 2. 内存中遍历（O(1) 查找）
  for (const ep of episode_ids) {
    for (const facet of facets_by_episode.get(ep) || []) {
      for (const point of points_by_facet.get(facet) || []) {
        // 计算成本...
      }
    }
  }
```

**优势**：
- 无网络 IO 开销
- 单次加载后纯内存操作
- 适合中小规模数据（<10万节点）

### 5.2 文件系统模拟锥形结构

**层级映射**：

```
Episode (任务)
  ├── Facet: Performance (性能)
  │     ├── Point: model=codex, status=success
  │     └── Point: model=qwen, status=timeout
  ├── Facet: Issues (问题)
  │     ├── Point: type=timeout, severity=moderate
  │     └── Point: type=format_error, severity=minor
  └── Entities (代理)
        ├── Entity: AGENT-codex (role=程序员)
        └── Entity: AGENT-qwen (role=测试员)
```

**存储策略**：
- Episode: 独立 JSON 文件，便于快速读取
- Facet/Point: 作为 Episode 的子节点存储，或独立实体文件
- Edge: 独立存储，支持双向查找
- Index: 预构建的映射文件，加速启动

### 5.3 检索延迟优化建议

**1. 预计算向量缓存**
```typescript
// 启动时加载所有向量到内存
const vectorCache = new Map<string, number[]>();
await loadAllVectors(vectorCache);

// 搜索时直接使用缓存，避免重复计算
function cachedSearch(queryVector: number[]): VectorHit[] {
  const results = [];
  for (const [id, vector] of vectorCache) {
    results.push({ id, distance: cosineDistance(queryVector, vector) });
  }
  return results.sort((a, b) => a.distance - b.distance);
}
```

**2. 增量索引更新**
```typescript
// 不重建整个索引，只更新变更部分
async function incrementalUpdate(newTask: TaskRecord): Promise<void> {
  const episode = taskToEpisode(newTask);
  const facets = extractFacetsFromTask(newTask);
  const edges = generateEdgesFromTask(newTask);
  
  // 追加到现有存储
  await saveEpisode(episode);
  await saveFacets(facets);
  await saveEdges(edges);
  
  // 更新内存索引
  updateRelationshipIndex(episode, facets, edges);
}
```

**3. 分层检索策略**
```typescript
// 快速路径：先检索 Episode，如果没有足够结果再深入
async function hierarchicalSearch(query: string, config: RetrievalConfig): Promise<ArchiveEdge[]> {
  // Level 1: 仅搜索 Episode
  let hits = await searchEpisodesOnly(query, config.top_k);
  
  // 如果结果不足，扩展到 Facet
  if (hits.length < config.top_k) {
    const facetHits = await searchFacets(query, config.top_k * 2);
    hits = mergeAndRerank(hits, facetHits);
  }
  
  // 如果仍不足，扩展到 Point 和 Entity
  if (hits.length < config.top_k) {
    const deepHits = await searchDeep(query, config.top_k * 3);
    hits = mergeAndRerank(hits, deepHits);
  }
  
  return hits.slice(0, config.top_k);
}
```

**4. 延迟预算控制**
```typescript
async function searchWithBudget(
  query: string,
  maxLatencyMs: number
): Promise<ArchiveEdge[]> {
  const startTime = Date.now();
  
  // 快速向量搜索（固定时间预算）
  const vectorBudget = maxLatencyMs * 0.3;
  const hits = await vectorSearchWithTimeout(query, vectorBudget);
  
  // 剩余时间用于 Bundle 评分
  const remainingTime = maxLatencyMs - (Date.now() - startTime);
  const bundles = await computeBundlesWithTimeout(hits, remainingTime * 0.8);
  
  return bundles;
}
```

---

## 6. 配置推荐

```typescript
// config/retrieval.ts

export const defaultRetrievalConfig: RetrievalConfig = {
  // 结果数量
  top_k: 10,
  
  // 向量搜索候选池（影响召回率）
  wide_search_top_k: 100,
  
  // 最大相关节点数（控制内存使用）
  max_relevant_ids: 50,
  
  // 成本参数（影响排序）
  triplet_distance_penalty: 1.0,    // 未命中惩罚
  edge_miss_cost: 0.5,              // 边缺失成本
  hop_cost: 0.3,                    // 每跳成本
  direct_episode_penalty: 0.2,      // 直接命中 Episode 的额外惩罚
  
  // 输出控制
  max_facets_per_episode: 3,        // 每 Episode 最大返回 Facet 数
  max_points_per_facet: 2           // 每 Facet 最大返回 Point 数
};

// 不同场景的优化配置
export const retrievalPresets = {
  // 快速模式：牺牲召回率换取速度
  fast: {
    ...defaultRetrievalConfig,
    wide_search_top_k: 50,
    max_relevant_ids: 30,
    top_k: 5
  },
  
  // 精确模式：牺牲速度换取准确率
  accurate: {
    ...defaultRetrievalConfig,
    wide_search_top_k: 200,
    max_relevant_ids: 100,
    top_k: 20
  },
  
  // 平衡模式（默认）
  balanced: defaultRetrievalConfig
};
```

---

## 7. 总结

本设计文档提供了将 m_flow Bundle Search 算法适配到 AI 虚拟公司的完整方案：

1. **核心算法保留**：完整保留了路径成本计算和 Bundle 评分逻辑
2. **存储简化**：用文件系统 + 内存索引替代图数据库
3. **集成友好**：与现有 TypeScript 代码库和档案室结构无缝集成
4. **性能可控**：提供多种优化策略和配置选项

**建议实施路径**：
1. 先实现基础版本（向量搜索 + Bundle 评分）
2. 集成现有 Task 数据生成 Episode/Facet/Edge
3. 逐步添加优化（缓存、增量更新、分层检索）
4. 根据实际性能数据调优配置参数

