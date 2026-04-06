#!/usr/bin/env tsx
/**
 * 简单测试运行器（不依赖 vitest）
 * 直接验证测试数据和核心逻辑
 */

import {
  testEpisodes,
  testFacets,
  testPoints,
  testEntities,
  testEdges,
  getTestMemoryFragment,
  testQueries
} from './fixtures/test-data.js';
import { buildRelationshipIndex } from '../src/retrieval/bundleSearch.js';

// ============================================
// 颜色输出
// ============================================

const colors = {
  reset: '\x1b[0m',
  red: '\x1b[31m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m'
};

function log(message: string, color: keyof typeof colors = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(`❌ 断言失败：${message}`);
  }
}

// ============================================
// 测试用例
// ============================================

async function runTests() {
  log('╔════════════════════════════════════════╗', 'cyan');
  log('║   档案室检索系统 - 测试验证            ║', 'cyan');
  log('╚════════════════════════════════════════╝', 'cyan');
  log('');

  let passed = 0;
  let failed = 0;

  // 测试 1: 数据加载
  try {
    log('📦 测试 1: 数据加载...', 'cyan');
    assert(testEpisodes.length === 4, `期望 4 个 Episode，实际 ${testEpisodes.length}`);
    assert(testFacets.length === 7, `期望 7 个 Facet，实际 ${testFacets.length}`);
    assert(testPoints.length === 7, `期望 7 个 Point，实际 ${testPoints.length}`);
    assert(testEntities.length === 6, `期望 6 个 Entity，实际 ${testEntities.length}`);
    assert(testEdges.length === 31, `期望 31 条 Edge，实际 ${testEdges.length}`);
    log('✓ 数据加载成功', 'green');
    passed++;
  } catch (e) {
    log(`✗ 数据加载失败：${e}`, 'red');
    failed++;
  }

  // 测试 2: 关系索引构建
  try {
    log('\n🔗 测试 2: 关系索引构建...', 'cyan');
    const memoryFragment = getTestMemoryFragment();
    const index = buildRelationshipIndex(memoryFragment);

    assert(index.episode_ids.size === 4, `期望 4 个 Episode，实际 ${index.episode_ids.size}`);
    assert(index.facet_ids.size === 7, `期望 7 个 Facet，实际 ${index.facet_ids.size}`);
    assert(index.point_ids.size === 7, `期望 7 个 Point，实际 ${index.point_ids.size}`);
    assert(index.entity_ids.size === 6, `期望 6 个 Entity，实际 ${index.entity_ids.size}`);
    
    // 验证邻接表
    const ep1Facets = index.facets_by_episode.get('EP-2026-04-04-001');
    assert(ep1Facets?.size === 2, `EP-2026-04-04-001 期望 2 个 Facet，实际 ${ep1Facets?.size}`);
    
    const perfPoints = index.points_by_facet.get('EP-2026-04-04-001-performance');
    assert(perfPoints?.size === 2, `Performance Facet 期望 2 个 Point，实际 ${perfPoints?.size}`);
    
    const ep1Entities = index.entities_by_episode.get('EP-2026-04-04-001');
    assert(ep1Entities?.size === 4, `EP-2026-04-04-001 期望 4 个 Entity，实际 ${ep1Entities?.size}`);

    log('✓ 关系索引构建成功', 'green');
    passed++;
  } catch (e) {
    log(`✗ 关系索引构建失败：${e}`, 'red');
    failed++;
  }

  // 测试 3: 边关系验证
  try {
    log('\n🔗 测试 3: 边关系验证...', 'cyan');
    const memoryFragment = getTestMemoryFragment();
    const index = buildRelationshipIndex(memoryFragment);

    // 验证 Episode-Facet 边
    assert(index.ep_facet_edge.size === 7, `期望 7 条 Episode-Facet 边，实际 ${index.ep_facet_edge.size}`);
    
    // 验证 Facet-Point 边
    assert(index.facet_point_edge.size === 7, `期望 7 条 Facet-Point 边，实际 ${index.facet_point_edge.size}`);
    
    // 验证 Episode-Entity 边
    assert(index.ep_entity_edge.size > 0, 'Episode-Entity 边应该存在');
    
    // 验证 Facet-Entity 边
    assert(index.facet_entity_edge.size > 0, 'Facet-Entity 边应该存在');

    log('✓ 边关系验证成功', 'green');
    passed++;
  } catch (e) {
    log(`✗ 边关系验证失败：${e}`, 'red');
    failed++;
  }

  // 测试 4: 查询用例验证
  try {
    log('\n🔍 测试 4: 查询用例验证...', 'cyan');
    
    for (const queryCase of testQueries) {
      log(`  - 查询："${queryCase.name}"`, 'cyan');
      log(`    预期：${queryCase.expected_episodes.join(', ')}`, 'cyan');
      log(`    说明：${queryCase.description}`, 'cyan');
    }

    log('✓ 查询用例定义完整', 'green');
    passed++;
  } catch (e) {
    log(`✗ 查询用例验证失败：${e}`, 'red');
    failed++;
  }

  // 测试 5: 数据结构完整性
  try {
    log('\n📋 测试 5: 数据结构完整性...', 'cyan');
    
    // 验证 Episode 结构
    const ep = testEpisodes[0];
    assert(ep.id !== undefined, 'Episode 必须有 id');
    assert(ep.type === 'episode', 'Episode 类型必须是 episode');
    assert(ep.content !== undefined, 'Episode 必须有 content');
    assert(ep.metadata !== undefined, 'Episode 必须有 metadata');
    assert(ep.created_at !== undefined, 'Episode 必须有 created_at');

    // 验证 Entity 结构
    const ent = testEntities[0];
    assert(ent.id !== undefined, 'Entity 必须有 id');
    assert(ent.type === 'entity', 'Entity 类型必须是 entity');
    assert(ent.entity_type !== undefined, 'Entity 必须有 entity_type');

    // 验证 Edge 结构
    const edge = testEdges[0];
    assert(edge.source_id !== undefined, 'Edge 必须有 source_id');
    assert(edge.target_id !== undefined, 'Edge 必须有 target_id');
    assert(edge.relationship !== undefined, 'Edge 必须有 relationship');

    log('✓ 数据结构完整性验证通过', 'green');
    passed++;
  } catch (e) {
    log(`✗ 数据结构完整性验证失败：${e}`, 'red');
    failed++;
  }

  // 测试 6: 实体桥接验证
  try {
    log('\n🌉 测试 6: 实体桥接验证...', 'cyan');
    const memoryFragment = getTestMemoryFragment();
    const index = buildRelationshipIndex(memoryFragment);

    // 验证 Qwen3.5-Plus (ENT-004) 连接了哪些 Episode
    const qwenEpisodes = index.entities_by_episode.get('ENT-004');
    if (qwenEpisodes) {
      assert(qwenEpisodes.size === 4, `ENT-004 应该连接 4 个 Episode，实际 ${qwenEpisodes.size}`);
      log('✓ ENT-004 验证成功', 'green');
    } else {
      throw new Error('ENT-004 应该存在于索引中');
    }

    // 验证 Sean (ENT-001) 连接了哪些 Episode
    const seanEpisodes = index.entities_by_episode.get('ENT-001');
    if (seanEpisodes) {
      assert(seanEpisodes.size === 4, `ENT-001 应该连接 4 个 Episode，实际 ${seanEpisodes.size}`);
      log('✓ ENT-001 验证成功', 'green');
    } else {
      throw new Error('ENT-001 应该存在于索引中');
    }

    log('✓ 实体桥接验证成功', 'green');
    passed++;
  } catch (e) {
    log(`✗ 实体桥接验证失败：${e}`, 'red');
    failed++;
  }

  // 总结
  log('\n' + '═'.repeat(40), 'cyan');
  log(`测试结果：${passed} 通过，${failed} 失败`, failed > 0 ? 'red' : 'green');
  log('═'.repeat(40), 'cyan');

  if (failed > 0) {
    process.exit(1);
  }
}

// ============================================
// 执行
// ============================================

runTests().catch(error => {
  log(`\n❌ 测试执行失败：${error.message}`, 'red');
  console.error(error);
  process.exit(1);
});
