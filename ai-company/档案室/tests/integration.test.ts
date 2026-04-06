/**
 * 档案室检索系统集成测试
 * 测试存储层、检索层、评分系统的协同工作
 */

import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

// 导入存储层
import { ArchiveStore } from '../storage/archive-store.js';

// 导入检索层
import {
  buildRelationshipIndex,
  computeEpisodeBundles,
  addToSetMap
} from '../src/retrieval/bundleSearch.js';

// 导入评分系统
import { ErrorAnalyzer, ScoreCalculator, PerformanceTracker } from '../scoring/index.js';

// 导入测试数据
import {
  testEpisodes,
  testEntities,
  testEdges,
  getTestMemoryFragment
} from './fixtures/test-data.js';

import type {
  RetrievalConfig,
  EpisodeBundle
} from '../src/types/retrieval.js';

// ============================================
// 测试配置
// ============================================

const __filename = fileURLToPath(import.meta.url);
const TEST_DATA_DIR = path.join(path.dirname(__filename), 'test-data-temp');

const defaultRetrievalConfig: RetrievalConfig = {
  top_k: 10,
  wide_search_top_k: 100,
  max_relevant_ids: 50,
  triplet_distance_penalty: 1.0,
  edge_miss_cost: 0.5,
  hop_cost: 0.3,
  direct_episode_penalty: 0.2,
  max_facets_per_episode: 3,
  max_points_per_facet: 2
};

// ============================================
// 辅助函数：模拟向量搜索结果
// ============================================

function mockNodeDistances(
  nodeIds: string[],
  baseDistance: number = 0.1
): Map<string, number> {
  const distances = new Map<string, number>();
  nodeIds.forEach((id, index) => {
    distances.set(id, baseDistance + index * 0.05);
  });
  return distances;
}

// ============================================
// 集成测试套件
// ============================================

describe('档案室集成测试', () => {
  let store: ArchiveStore;
  let originalDataDirs: { episodes: string; entities: string; edges: string };

  // ----------------------------------------
  // 测试前准备：创建临时测试目录
  // ----------------------------------------
  beforeAll(async () => {
    // 保存原始目录路径
    const dataRoot = path.join(path.dirname(__filename), '..');
    originalDataDirs = {
      episodes: path.join(dataRoot, 'episodes'),
      entities: path.join(dataRoot, 'entities'),
      edges: path.join(dataRoot, 'edges')
    };

    // 创建测试用临时目录
    await fs.promises.mkdir(TEST_DATA_DIR, { recursive: true });
    await fs.promises.mkdir(path.join(TEST_DATA_DIR, 'episodes'), { recursive: true });
    await fs.promises.mkdir(path.join(TEST_DATA_DIR, 'entities'), { recursive: true });
    await fs.promises.mkdir(path.join(TEST_DATA_DIR, 'edges'), { recursive: true });

    store = new ArchiveStore();
  });

  // ----------------------------------------
  // 测试后清理：删除临时目录
  // ----------------------------------------
  afterAll(async () => {
    try {
      await fs.promises.rm(TEST_DATA_DIR, { recursive: true, force: true });
    } catch (e) {
      // 忽略清理错误
    }
  });

  // ============================================
  // 存储层测试
  // ============================================

  describe('ArchiveStore', () => {
    const testEpisode = {
      id: 'TEST-EP-001',
      type: 'episode' as const,
      name: '集成测试 Episode',
      summary: '用于集成测试的 Episode',
      content: '这是一个测试用的 Episode，用于验证存储层功能',
      status: 'testing',
      memory_type: 'episodic',
      metadata: { test: true },
      created_at: '2026-04-04T18:00:00+08:00'
    };

    const testEntity = {
      id: 'TEST-ENT-001',
      type: 'entity' as const,
      name: '测试实体',
      canonical_name: 'test-entity',
      entity_type: 'test',
      content: '这是一个测试用的 Entity',
      metadata: { test: true },
      created_at: '2026-04-04T18:00:00+08:00'
    };

    const testEdge = {
      id: 'TEST-EDGE-001',
      source_id: 'TEST-EP-001',
      target_id: 'TEST-ENT-001',
      relationship: 'involves_entity' as const,
      edge_text: 'test edge'
    };

    it('应该正确保存和获取 Episode', async () => {
      // 保存 Episode
      await store.saveEpisode(testEpisode);

      // 获取 Episode
      const episode = await store.getEpisode(testEpisode.id);

      // 验证
      expect(episode).not.toBeNull();
      expect(episode?.id).toBe(testEpisode.id);
      expect(episode?.name).toBe(testEpisode.name);
      expect(episode?.type).toBe('episode');
    });

    it('应该正确保存和获取 Entity', async () => {
      // 保存 Entity
      await store.saveEntity(testEntity);

      // 获取 Entity
      const entity = await store.getEntity(testEntity.id);

      // 验证
      expect(entity).not.toBeNull();
      expect(entity?.id).toBe(testEntity.id);
      expect(entity?.name).toBe(testEntity.name);
      expect(entity?.type).toBe('entity');
      expect(entity?.canonical_name).toBe(testEntity.canonical_name);
    });

    it('应该正确保存和获取 Edge', async () => {
      // 保存 Edge
      await store.saveEdge(testEdge);

      // 获取 Edge 列表
      const edges = await store.listEdgesBySource(testEdge.source_id);

      // 验证
      expect(edges.length).toBeGreaterThan(0);
      const edge = edges.find(e => e.id === testEdge.id);
      expect(edge).toBeDefined();
      expect(edge?.relationship).toBe(testEdge.relationship);
      expect(edge?.target_id).toBe(testEdge.target_id);
    });

    it('应该返回 null 当获取不存在的 Episode', async () => {
      const episode = await store.getEpisode('NON-EXISTENT-ID');
      expect(episode).toBeNull();
    });

    it('应该列出所有 Episode', async () => {
      const episodes = await store.listEpisodes();
      expect(episodes.length).toBeGreaterThan(0);
    });
  });

  // ============================================
  // 检索层测试
  // ============================================

  describe('BundleSearch', () => {
    it('应该返回相关的 Episode', async () => {
      // 使用测试数据构建内存片段
      const memoryFragment = getTestMemoryFragment();
      const index = buildRelationshipIndex(memoryFragment);

      // 模拟向量搜索：直接命中 EP-2026-04-04-001
      const nodeDistances = mockNodeDistances([
        'EP-2026-04-04-001',
        'EP-2026-04-04-002',
        'EP-2026-04-03-001'
      ]);

      const edgeHitMap = new Map<string, number>();

      const bundles = computeEpisodeBundles(
        index,
        nodeDistances,
        edgeHitMap,
        defaultRetrievalConfig
      );

      // 验证返回了 Episode
      expect(bundles.length).toBeGreaterThan(0);

      // 验证最相关的 Episode 排在前面（成本最低）
      const topBundle = bundles[0];
      expect(topBundle.episode_id).toBe('EP-2026-04-04-001');

      // 验证路径类型
      expect(topBundle.best_path).toBe('direct_episode');
    });

    it('应该通过 Entity 桥接跨 Episode 检索', async () => {
      const memoryFragment = getTestMemoryFragment();
      const index = buildRelationshipIndex(memoryFragment);

      // 模拟：搜索 "qwen3.5-plus"，直接命中 Entity
      const nodeDistances = mockNodeDistances(['ENT-004'], 0.05);

      const bundles = computeEpisodeBundles(
        index,
        nodeDistances,
        new Map(),
        defaultRetrievalConfig
      );

      // 应该找到所有涉及 qwen3.5-plus 的 Episode
      const episodeIds = bundles.map(b => b.episode_id);

      expect(episodeIds).toContain('EP-2026-04-04-001');
      expect(episodeIds).toContain('EP-2026-04-04-002');
      expect(episodeIds).toContain('EP-2026-04-03-001');
      expect(episodeIds).toContain('EP-2026-04-02-001');

      // 验证路径类型为 entity
      const qwenBundle = bundles.find(b => b.best_entity_id === 'ENT-004');
      expect(qwenBundle).toBeDefined();
      expect(qwenBundle!.best_path).toBe('entity');
    });

    it('应该正确计算路径成本', async () => {
      const memoryFragment = getTestMemoryFragment();
      const index = buildRelationshipIndex(memoryFragment);

      // 场景 1: 直接命中 Episode
      const directDistances = mockNodeDistances(['EP-2026-04-04-001'], 0.1);
      const bundles1 = computeEpisodeBundles(
        index,
        directDistances,
        new Map(),
        defaultRetrievalConfig
      );

      const directBundle = bundles1.find(b => b.episode_id === 'EP-2026-04-04-001');
      expect(directBundle).toBeDefined();
      expect(directBundle!.best_path).toBe('direct_episode');
      // 直接命中成本 = 节点距离 + direct_episode_penalty
      expect(directBundle!.score).toBeCloseTo(0.1 + 0.2, 2);
    });

    it('应该处理空输入', async () => {
      const memoryFragment = getTestMemoryFragment();
      const index = buildRelationshipIndex(memoryFragment);

      const emptyDistances = new Map<string, number>();

      const bundles = computeEpisodeBundles(
        index,
        emptyDistances,
        new Map(),
        defaultRetrievalConfig
      );

      expect(bundles.length).toBe(0);
    });
  });

  // ============================================
  // 评分系统测试
  // ============================================

  describe('评分系统', () => {
    it('应该正确分析错误类型', () => {
      // 测试语法错误
      const syntaxError = ErrorAnalyzer.classifyError("SyntaxError: Unexpected token");
      expect(syntaxError.type).toBe('syntax_error');
      expect(syntaxError.autoFixable).toBe(false);

      // 测试类型错误
      const typeError = ErrorAnalyzer.classifyError("Type mismatch: expected string but got number");
      expect(typeError.type).toBe('type_error');
      expect(typeError.autoFixable).toBe(true);

      // 测试依赖错误
      const dependencyError = ErrorAnalyzer.classifyError("Cannot find module 'vitest'");
      expect(dependencyError.type).toBe('dependency_error');
      expect(dependencyError.severity).toBe('high');
      expect(dependencyError.autoFixable).toBe(false);

      // 测试运行时错误
      const runtimeError = ErrorAnalyzer.classifyError("Something went wrong");
      expect(runtimeError.type).toBe('runtime_error');

      // 测试 is not defined 错误（high severity）
      const notDefinedError = ErrorAnalyzer.classifyError("xxx is not defined");
      expect(notDefinedError.severity).toBe('high');

      // 测试 undefined is not a function 错误（high severity）
      const notFunctionError = ErrorAnalyzer.classifyError("undefined is not a function");
      expect(notFunctionError.severity).toBe('high');
    });

    it('应该正确计算评分', () => {
      // 模拟任务结果：无错误
      const perfectResult = {
        agentId: 'agent-001',
        agentName: '测试 Agent',
        taskId: 'task-001',
        commands: 5,
        errors: [] as any[],
        autoFixed: 0,
        duration: 1000
      };

      const perfectScore = ScoreCalculator.calculate(perfectResult);
      expect(perfectScore.finalScore).toBe(100);
      expect(perfectScore.level).toBe('S');
      expect(perfectScore.errorPenalty).toBe(0);

      // 模拟任务结果：有错误（错误惩罚超过自动修复奖励）
      const errorResult = {
        agentId: 'agent-002',
        agentName: '测试 Agent 2',
        taskId: 'task-002',
        commands: 10,
        errors: [
          { type: 'syntax_error' as const, message: 'Syntax error 1', severity: 'high' as const, autoFixable: false },
          { type: 'syntax_error' as const, message: 'Syntax error 2', severity: 'high' as const, autoFixable: false },
          { type: 'syntax_error' as const, message: 'Syntax error 3', severity: 'high' as const, autoFixable: false },
          { type: 'type_error' as const, message: 'Type error', severity: 'medium' as const, autoFixable: true }
        ],
        autoFixed: 1,
        duration: 2000
      };

      const errorScore = ScoreCalculator.calculate(errorResult);
      // 错误惩罚 = 1.5*3 + 1.0 = 5.5，自动修复奖励 = 5，最终 = 100 - 5.5 + 5 = 99.5
      expect(errorScore.finalScore).toBeLessThan(100);
      expect(errorScore.errorPenalty).toBeGreaterThan(0);
      expect(errorScore.autoFixBonus).toBe(5); // 修复 1 个错误得 5 分
    });

    it('应该正确判定等级', () => {
      // S 级：90+
      expect(ScoreCalculator.determineLevel(95)).toBe('S');
      expect(ScoreCalculator.determineLevel(90)).toBe('S');

      // A 级：75-89
      expect(ScoreCalculator.determineLevel(85)).toBe('A');
      expect(ScoreCalculator.determineLevel(75)).toBe('A');

      // B 级：60-74
      expect(ScoreCalculator.determineLevel(70)).toBe('B');
      expect(ScoreCalculator.determineLevel(60)).toBe('B');

      // C 级：<60
      expect(ScoreCalculator.determineLevel(50)).toBe('C');
      expect(ScoreCalculator.determineLevel(0)).toBe('C');
    });

    it('应该生成合理的建议', () => {
      const resultWithErrors = {
        agentId: 'agent-003',
        agentName: '测试 Agent 3',
        taskId: 'task-003',
        commands: 8,
        errors: [
          { type: 'syntax_error' as const, message: 'Syntax error 1', severity: 'high' as const, autoFixable: false },
          { type: 'syntax_error' as const, message: 'Syntax error 2', severity: 'medium' as const, autoFixable: false },
          { type: 'type_error' as const, message: 'Type error', severity: 'low' as const, autoFixable: true }
        ],
        autoFixed: 0,
        duration: 1500
      };

      const scoreResult = ScoreCalculator.calculate(resultWithErrors);
      expect(scoreResult.details.suggestions.length).toBeGreaterThan(0);
      expect(scoreResult.details.suggestions.some(s => s.includes('语法错误'))).toBe(true);
      expect(scoreResult.details.suggestions.some(s => s.includes('类型错误'))).toBe(true);
    });
  });

  // ============================================
  // 端到端集成测试
  // ============================================

  describe('端到端集成', () => {
    it('应该完成完整的存储 - 检索流程', async () => {
      // Step 1: 创建测试数据
      const testEp = {
        id: 'INTEGRATION-EP-001',
        type: 'episode' as const,
        name: '集成测试任务',
        summary: '测试完整流程',
        content: '这是一个端到端集成测试任务',
        status: 'testing',
        memory_type: 'episodic',
        metadata: { integration_test: true },
        created_at: '2026-04-04T19:00:00+08:00'
      };

      const testEnt = {
        id: 'INTEGRATION-ENT-001',
        type: 'entity' as const,
        name: '集成测试实体',
        canonical_name: 'integration-test',
        entity_type: 'test',
        content: '集成测试实体',
        metadata: {},
        created_at: '2026-04-04T19:00:00+08:00'
      };

      const testEdge = {
        id: 'INTEGRATION-EDGE-001',
        source_id: 'INTEGRATION-EP-001',
        target_id: 'INTEGRATION-ENT-001',
        relationship: 'involves_entity' as const,
        edge_text: 'integration test edge'
      };

      // Step 2: 存储数据
      await store.saveEpisode(testEp);
      await store.saveEntity(testEnt);
      await store.saveEdge(testEdge);

      // Step 3: 验证存储
      const savedEp = await store.getEpisode(testEp.id);
      expect(savedEp).not.toBeNull();
      expect(savedEp?.id).toBe(testEp.id);

      const savedEnt = await store.getEntity(testEnt.id);
      expect(savedEnt).not.toBeNull();

      const edges = await store.listEdgesBySource(testEp.id);
      expect(edges.length).toBeGreaterThan(0);

      // Step 4: 模拟检索（使用已有的测试数据）
      const memoryFragment = getTestMemoryFragment();
      const index = buildRelationshipIndex(memoryFragment);
      const nodeDistances = mockNodeDistances(['EP-2026-04-04-001'], 0.1);

      const bundles = computeEpisodeBundles(
        index,
        nodeDistances,
        new Map(),
        defaultRetrievalConfig
      );

      expect(bundles.length).toBeGreaterThan(0);
      expect(bundles[0].episode_id).toBe('EP-2026-04-04-001');

      // Step 5: 模拟评分
      const taskResult = {
        agentId: 'integration-agent',
        agentName: '集成测试 Agent',
        taskId: 'integration-task-001',
        commands: 3,
        errors: [] as any[],
        autoFixed: 0,
        duration: 500
      };

      const scoreResult = ScoreCalculator.calculate(taskResult);
      expect(scoreResult.finalScore).toBe(100);
      expect(scoreResult.level).toBe('S');
    });
  });
});
