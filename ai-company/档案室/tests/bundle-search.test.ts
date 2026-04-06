/**
 * BundleSearch 检索系统测试用例
 * 测试基于路径成本的 Episode 检索算法
 */

import { describe, test, expect, beforeEach } from 'vitest';
import {
  testEpisodes,
  testFacets,
  testPoints,
  testEntities,
  testEdges,
  allTestNodes,
  allTestEdges,
  getTestMemoryFragment,
  testQueries
} from './fixtures/test-data.js';
import {
  buildRelationshipIndex,
  computeEpisodeBundles
} from '../src/retrieval/bundleSearch.js';
import type {
  RelationshipIndex,
  EpisodeBundle,
  RetrievalConfig
} from '../src/types/retrieval.js';

// ============================================
// 测试配置
// ============================================

const defaultConfig: RetrievalConfig = {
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
    // 模拟距离：索引越小越相似
    distances.set(id, baseDistance + index * 0.05);
  });
  return distances;
}

function mockEdgeHitMap(edgeKeys: string[]): Map<string, number> {
  const hitMap = new Map<string, number>();
  edgeKeys.forEach((key, index) => {
    hitMap.set(key, 0.1 + index * 0.05);
  });
  return hitMap;
}

// ============================================
// BundleSearch 测试套件
// ============================================

describe('BundleSearch', () => {
  let index: RelationshipIndex;
  let memoryFragment: ReturnType<typeof getTestMemoryFragment>;

  beforeEach(() => {
    memoryFragment = getTestMemoryFragment();
    index = buildRelationshipIndex(memoryFragment);
  });

  // ----------------------------------------
  // 测试 1: 基本检索功能
  // ----------------------------------------
  test('应该返回相关的 Episode', async () => {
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
      defaultConfig
    );

    // 验证返回了 Episode
    expect(bundles.length).toBeGreaterThan(0);

    // 验证最相关的 Episode 排在前面（成本最低）
    const topBundle = bundles[0];
    expect(topBundle.episode_id).toBe('EP-2026-04-04-001');

    // 验证路径类型
    expect(topBundle.best_path).toBe('direct_episode');
  });

  // ----------------------------------------
  // 测试 2: 路径成本计算
  // ----------------------------------------
  test('应该正确计算路径成本', async () => {
    // 场景 1: 直接命中 Episode
    const directDistances = mockNodeDistances(['EP-2026-04-04-001'], 0.1);
    const bundles1 = computeEpisodeBundles(
      index,
      directDistances,
      new Map(),
      defaultConfig
    );

    const directBundle = bundles1.find(b => b.episode_id === 'EP-2026-04-04-001');
    expect(directBundle).toBeDefined();
    expect(directBundle!.best_path).toBe('direct_episode');
    // 直接命中成本 = 节点距离 + direct_episode_penalty
    expect(directBundle!.score).toBeCloseTo(0.1 + 0.2, 2);

    // 场景 2: 通过 Facet 命中
    const facetDistances = mockNodeDistances([
      'EP-2026-04-04-001-performance'
    ], 0.15);
    const bundles2 = computeEpisodeBundles(
      index,
      facetDistances,
      new Map(),
      defaultConfig
    );

    const facetBundle = bundles2.find(b => b.episode_id === 'EP-2026-04-04-001');
    expect(facetBundle).toBeDefined();
    expect(facetBundle!.best_path).toBe('facet');
    // Facet 路径成本 = Facet 距离 + edge_cost + hop_cost
    // 应该高于直接命中
    expect(facetBundle!.score).toBeGreaterThan(directBundle!.score);

    // 场景 3: 通过 Point → Facet → Episode
    const pointDistances = mockNodeDistances([
      'EP-2026-04-04-001-perf-qwen'
    ], 0.2);
    const bundles3 = computeEpisodeBundles(
      index,
      pointDistances,
      new Map(),
      defaultConfig
    );

    const pointBundle = bundles3.find(b => b.episode_id === 'EP-2026-04-04-001');
    expect(pointBundle).toBeDefined();
    expect(pointBundle!.best_path).toBe('point');
    // Point 路径成本 = Point 距离 + edge_cost + hop_cost + Facet edge_cost + hop_cost
    // 应该高于 Facet 路径
    expect(pointBundle!.score).toBeGreaterThan(facetBundle!.score);
  });

  // ----------------------------------------
  // 测试 3: Entity 桥接跨 Episode
  // ----------------------------------------
  test('应该通过 Entity 桥接跨 Episode', async () => {
    // 模拟：搜索 "qwen3.5-plus"，直接命中 Entity
    const nodeDistances = mockNodeDistances([
      'ENT-004' // Qwen3.5-Plus
    ], 0.05);

    const bundles = computeEpisodeBundles(
      index,
      nodeDistances,
      new Map(),
      defaultConfig
    );

    // 应该找到所有涉及 qwen3.5-plus 的 Episode
    const episodeIds = bundles.map(b => b.episode_id);
    
    expect(episodeIds).toContain('EP-2026-04-04-001'); // 使用 qwen
    expect(episodeIds).toContain('EP-2026-04-04-002'); // 使用 qwen
    expect(episodeIds).toContain('EP-2026-04-03-001'); // 使用 qwen
    expect(episodeIds).toContain('EP-2026-04-02-001'); // 使用 qwen

    // 验证路径类型为 entity
    const qwenBundle = bundles.find(b => b.best_entity_id === 'ENT-004');
    expect(qwenBundle).toBeDefined();
    expect(qwenBundle!.best_path).toBe('entity');
  });

  // ----------------------------------------
  // 测试 4: 时间范围过滤
  // ----------------------------------------
  test('应该支持时间范围过滤', async () => {
    // 模拟搜索所有 Episode
    const nodeDistances = mockNodeDistances([
      'EP-2026-04-04-001',
      'EP-2026-04-04-002',
      'EP-2026-04-03-001',
      'EP-2026-04-02-001'
    ], 0.1);

    const bundles = computeEpisodeBundles(
      index,
      nodeDistances,
      new Map(),
      defaultConfig
    );

    // 过滤 2026-04-04 的任务
    const april04Bundles = bundles.filter(b => {
      const episode = testEpisodes.find(ep => ep.id === b.episode_id);
      return episode?.created_at?.startsWith('2026-04-04');
    });

    expect(april04Bundles.length).toBe(2);
    expect(april04Bundles.map(b => b.episode_id)).toEqual([
      'EP-2026-04-04-001',
      'EP-2026-04-04-002'
    ]);

    // 过滤 2026-04-03 的任务
    const april03Bundles = bundles.filter(b => {
      const episode = testEpisodes.find(ep => ep.id === b.episode_id);
      return episode?.created_at?.startsWith('2026-04-03');
    });

    expect(april03Bundles.length).toBe(1);
    expect(april03Bundles[0].episode_id).toBe('EP-2026-04-03-001');
  });

  // ----------------------------------------
  // 测试 5: 多路径选择最优
  // ----------------------------------------
  test('应该选择成本最低的路径', async () => {
    // 模拟：Episode 和 Facet 同时命中
    const nodeDistances = new Map<string, number>([
      ['EP-2026-04-04-001', 0.3], // Episode 距离较远
      ['EP-2026-04-04-001-performance', 0.1] // Facet 距离较近
    ]);

    const bundles = computeEpisodeBundles(
      index,
      nodeDistances,
      new Map(),
      defaultConfig
    );

    const bundle = bundles.find(b => b.episode_id === 'EP-2026-04-04-001');
    expect(bundle).toBeDefined();
    
    // 虽然直接命中 Episode，但因为距离远，应该选择 Facet 路径
    expect(bundle!.best_path).toBe('facet');
    expect(bundle!.best_facet_id).toBe('EP-2026-04-04-001-performance');
  });

  // ----------------------------------------
  // 测试 6: 关系索引构建
  // ----------------------------------------
  test('应该正确构建关系索引', async () => {
    // 验证 Episode 集合
    expect(index.episode_ids.size).toBe(4);
    expect(index.episode_ids.has('EP-2026-04-04-001')).toBe(true);
    expect(index.episode_ids.has('EP-2026-04-04-002')).toBe(true);

    // 验证 Facet 集合
    expect(index.facet_ids.size).toBe(7);
    expect(index.facet_ids.has('EP-2026-04-04-001-performance')).toBe(true);

    // 验证 Point 集合
    expect(index.point_ids.size).toBe(7);
    expect(index.point_ids.has('EP-2026-04-04-001-perf-qwen')).toBe(true);

    // 验证 Entity 集合
    expect(index.entity_ids.size).toBe(6);
    expect(index.entity_ids.has('ENT-001')).toBe(true);
    expect(index.entity_ids.has('ENT-004')).toBe(true);

    // 验证邻接表
    expect(index.facets_by_episode.get('EP-2026-04-04-001')?.size).toBe(2);
    expect(index.points_by_facet.get('EP-2026-04-04-001-performance')?.size).toBe(2);
    expect(index.entities_by_episode.get('EP-2026-04-04-001')?.size).toBe(4);
  });

  // ----------------------------------------
  // 测试 7: 边命中映射
  // ----------------------------------------
  test('应该正确处理边命中', async () => {
    // 模拟边命中
    const edgeHitMap = mockEdgeHitMap([
      'has performance data',
      'has issues',
      'contains performance point'
    ]);

    const nodeDistances = mockNodeDistances([
      'EP-2026-04-04-001-performance'
    ], 0.1);

    const bundles = computeEpisodeBundles(
      index,
      nodeDistances,
      edgeHitMap,
      defaultConfig
    );

    const bundle = bundles.find(b => b.episode_id === 'EP-2026-04-04-001');
    expect(bundle).toBeDefined();
    // 边命中应该降低成本
    expect(bundle!.score).toBeLessThan(0.5);
  });

  // ----------------------------------------
  // 测试 8: 查询预处理集成
  // ----------------------------------------
  test('应该处理测试查询用例', async () => {
    for (const queryCase of testQueries) {
      // 模拟查询向量化后的节点距离
      // 实际实现中这里会调用向量搜索
      const nodeDistances = new Map<string, number>();
      
      // 根据查询类型设置不同的命中节点
      if (queryCase.name.includes('OpenClaw')) {
        nodeDistances.set('EP-2026-04-04-001', 0.1);
      } else if (queryCase.name.includes('档案室')) {
        nodeDistances.set('EP-2026-04-04-002', 0.1);
      } else if (queryCase.name.includes('Sean')) {
        nodeDistances.set('ENT-001', 0.05); // 通过 Entity 桥接
      } else if (queryCase.name.includes('qwen')) {
        nodeDistances.set('ENT-004', 0.05); // 通过 Entity 桥接
      }

      const bundles = computeEpisodeBundles(
        index,
        nodeDistances,
        new Map(),
        defaultConfig
      );

      const foundEpisodeIds = bundles.map(b => b.episode_id);
      
      // 验证找到了预期的 Episode
      for (const expectedId of queryCase.expected_episodes) {
        expect(foundEpisodeIds).toContain(expectedId);
      }
    }
  });

  // ----------------------------------------
  // 测试 9: Top-K 截断
  // ----------------------------------------
  test('应该正确限制返回结果数量', async () => {
    const config: RetrievalConfig = {
      ...defaultConfig,
      top_k: 2
    };

    const nodeDistances = mockNodeDistances([
      'EP-2026-04-04-001',
      'EP-2026-04-04-002',
      'EP-2026-04-03-001',
      'EP-2026-04-02-001'
    ], 0.1);

    const bundles = computeEpisodeBundles(
      index,
      nodeDistances,
      new Map(),
      config
    );

    // 虽然所有 Episode 都有距离，但应该只返回 top_k 个
    expect(bundles.length).toBeLessThanOrEqual(config.top_k);
  });

  // ----------------------------------------
  // 测试 10: 边界情况处理
  // ----------------------------------------
  test('应该处理空输入', async () => {
    const emptyDistances = new Map<string, number>();
    
    const bundles = computeEpisodeBundles(
      index,
      emptyDistances,
      new Map(),
      defaultConfig
    );

    expect(bundles.length).toBe(0);
  });

  test('应该处理未命中节点', async () => {
    const nodeDistances = new Map<string, number>([
      ['NON_EXISTENT_NODE', 0.5]
    ]);

    const bundles = computeEpisodeBundles(
      index,
      nodeDistances,
      new Map(),
      defaultConfig
    );

    // 未命中的节点不应该产生 Bundle
    expect(bundles.length).toBe(0);
  });
});

// ============================================
// 性能测试（可选）
// ============================================

describe('BundleSearch Performance', () => {
  test('应该在合理时间内完成检索', async () => {
    const memoryFragment = getTestMemoryFragment();
    const index = buildRelationshipIndex(memoryFragment);

    const nodeDistances = mockNodeDistances(
      allTestNodes.map(n => n.id),
      0.1
    );

    const startTime = Date.now();
    
    const bundles = computeEpisodeBundles(
      index,
      nodeDistances,
      new Map(),
      defaultConfig
    );

    const elapsed = Date.now() - startTime;

    // 检索应该在 100ms 内完成（本地测试数据）
    expect(elapsed).toBeLessThan(100);
    expect(bundles.length).toBeGreaterThan(0);
  });
});
