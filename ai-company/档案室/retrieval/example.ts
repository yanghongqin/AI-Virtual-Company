/**
 * 检索模块使用示例
 * 
 * 演示如何使用 RelationIndex、VectorUtils、RetrievalCache 和配置
 */

import {
  RelationIndex,
  VectorUtils,
  RetrievalCache,
  getConfig,
  getPreset,
  type ArchiveStore,
  type ArchiveNode,
  type Edge,
} from './index.js';

/**
 * 模拟档案存储实现
 */
class MockArchiveStore implements ArchiveStore {
  private nodes: ArchiveNode[] = [];
  private edges: Edge[] = [];
  
  addNode(node: ArchiveNode): void {
    this.nodes.push(node);
  }
  
  addEdge(edge: Edge): void {
    this.edges.push(edge);
  }
  
  getAllNodes(): ArchiveNode[] {
    return this.nodes;
  }
  
  getAllEdges(): Edge[] {
    return this.edges;
  }
  
  getNodeById(id: string): ArchiveNode | null {
    return this.nodes.find(n => n.id === id) || null;
  }
  
  getEdgeById(id: string): Edge | null {
    return this.edges.find(e => e.id === id) || null;
  }
}

/**
 * 使用示例
 */
async function example(): Promise<void> {
  console.log('=== 检索模块使用示例 ===\n');
  
  // 1. 使用配置
  console.log('1. 配置管理');
  const config = getConfig({ topK: 5 });
  console.log('   配置:', JSON.stringify(config, null, 2));
  
  const fastConfig = getPreset('fast');
  console.log('   快速模式:', JSON.stringify(fastConfig, null, 2));
  
  // 2. 创建测试数据
  console.log('\n2. 创建测试数据');
  const store = new MockArchiveStore();
  
  // 添加节点
  const episode1: ArchiveNode = {
    id: 'TASK-001',
    type: 'episode',
    content: '编写调度脚本',
    metadata: { status: 'completed' },
    createdAt: '2026-04-02T16:00:00+08:00',
  };
  
  const facet1: ArchiveNode = {
    id: 'TASK-001-performance',
    type: 'facet',
    content: '任务性能数据',
    metadata: { parent: 'TASK-001' },
    createdAt: '2026-04-02T16:00:00+08:00',
  };
  
  const point1: ArchiveNode = {
    id: 'TASK-001-perf-codex',
    type: 'point',
    content: 'codex: success, 900s',
    metadata: { model: 'codex' },
    createdAt: '2026-04-02T16:00:00+08:00',
  };
  
  const entity1: ArchiveNode = {
    id: 'AGENT-codex',
    type: 'entity',
    content: '程序员代理',
    metadata: { role: '程序员' },
    createdAt: '2026-04-02T16:00:00+08:00',
  };
  
  store.addNode(episode1);
  store.addNode(facet1);
  store.addNode(point1);
  store.addNode(entity1);
  
  // 添加边
  store.addEdge({
    id: 'edge-1',
    sourceId: 'TASK-001',
    targetId: 'TASK-001-performance',
    relationship: 'has_facet',
  });
  
  store.addEdge({
    id: 'edge-2',
    sourceId: 'TASK-001-performance',
    targetId: 'TASK-001-perf-codex',
    relationship: 'has_point',
  });
  
  store.addEdge({
    id: 'edge-3',
    sourceId: 'TASK-001',
    targetId: 'AGENT-codex',
    relationship: 'involves_entity',
  });
  
  console.log('   已添加 4 个节点和 3 条边');
  
  // 3. 构建关系索引
  console.log('\n3. 构建关系索引');
  const index = new RelationIndex();
  index.buildFromArchive(store);
  
  const stats = index.getStats();
  console.log('   索引统计:', JSON.stringify(stats, null, 2));
  
  // 4. 查询关系
  console.log('\n4. 查询关系');
  console.log('   TASK-001 的 Facets:', index.getFacets('TASK-001'));
  console.log('   TASK-001-performance 的 Points:', index.getPoints('TASK-001-performance'));
  console.log('   AGENT-codex 关联的 Episodes:', index.getEpisodesByEntity('AGENT-codex'));
  console.log('   TASK-001 的出边:', index.getOutEdges('TASK-001').map(e => e.id));
  
  // 5. 向量搜索
  console.log('\n5. 向量搜索示例');
  const queryVector = await VectorUtils.embed('调度脚本');
  console.log('   查询向量维度:', queryVector.length);
  
  const candidates = [
    { id: 'TASK-001', vector: await VectorUtils.embed('编写调度脚本') },
    { id: 'TASK-002', vector: await VectorUtils.embed('测试代码') },
    { id: 'TASK-003', vector: await VectorUtils.embed('性能分析') },
  ];
  
  const results = await VectorUtils.search(queryVector, candidates, 2);
  console.log('   搜索结果:', JSON.stringify(results, null, 2));
  
  // 6. 缓存使用
  console.log('\n6. 缓存层示例');
  const cache = new RetrievalCache();
  
  // 缓存向量
  cache.setVector('TASK-001', queryVector);
  console.log('   缓存向量后命中:', cache.hasVector('TASK-001'));
  
  // 缓存索引
  cache.setIndex(index);
  const cachedIndex = cache.getIndex();
  console.log('   缓存索引后命中:', cachedIndex !== null);
  
  // 查看统计
  const cacheStats = cache.getStats();
  console.log('   缓存统计:', JSON.stringify(cacheStats, null, 2));
  
  console.log('\n=== 示例结束 ===');
}

// 运行示例
example().catch(console.error);
