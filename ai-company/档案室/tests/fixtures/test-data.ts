/**
 * 档案室检索系统测试数据
 * 包含完整的 Episode/Facet/Entity/Edge 数据结构
 */

import type { ArchiveNode, ArchiveEdge } from '../../src/types/retrieval.js';

// ============================================
// Episode 测试数据（任务记录）
// ============================================

export const testEpisodes: ArchiveNode[] = [
  {
    id: 'EP-2026-04-04-001',
    type: 'episode',
    name: 'OpenClaw 对比分析任务',
    summary: '分析二次开发版与原版 OpenClaw 的差异，输出对比报告',
    content: 'OpenClaw 对比分析任务：分析二次开发版与原版 OpenClaw 的差异，包括功能扩展、性能优化、安全加固等方面，最终输出详细的对比报告',
    status: 'closed',
    memory_type: 'episodic',
    metadata: {
      from: 'Sean',
      dispatcher: '花枝鼠',
      assignees: [
        { model: 'qwen3.5-plus', role: '分析师' },
        { model: 'glm-5', role: '测试员' }
      ],
      created_at: '2026-04-04T09:00:00+08:00',
      completed_at: '2026-04-04T12:30:00+08:00',
      cost_usd: 0.45
    },
    created_at: '2026-04-04T09:00:00+08:00'
  },
  {
    id: 'EP-2026-04-04-002',
    type: 'episode',
    name: '档案室检索系统设计',
    summary: '设计基于 Bundle Search 的档案室检索系统',
    content: '档案室检索系统设计：基于 m_flow Bundle Search 算法，实现无图数据库的简化版检索系统，支持 Episode/Facet/Entity/Edge 的路径成本计算',
    status: 'closed',
    memory_type: 'episodic',
    metadata: {
      from: 'Sean',
      dispatcher: '花枝鼠',
      assignees: [
        { model: 'MiniMax-M2.5', role: '分析师' },
        { model: 'qwen3.5-plus', role: '程序员' }
      ],
      created_at: '2026-04-04T13:00:00+08:00',
      completed_at: '2026-04-04T16:00:00+08:00',
      cost_usd: 0.78
    },
    created_at: '2026-04-04T13:00:00+08:00'
  },
  {
    id: 'EP-2026-04-03-001',
    type: 'episode',
    name: '员工调度规则优化',
    summary: '优化 AI 虚拟公司的员工调度规则，提高任务分配效率',
    content: '员工调度规则优化：根据任务复杂度（low/medium/high/very_high）自动分配不同模型组合，包括程序员、分析师、测试员、财务等角色',
    status: 'closed',
    memory_type: 'episodic',
    metadata: {
      from: 'Sean',
      dispatcher: '花枝鼠',
      assignees: [
        { model: 'qwen3.5-plus', role: '分析师' },
        { model: 'glm-5', role: '财务' }
      ],
      created_at: '2026-04-03T10:00:00+08:00',
      completed_at: '2026-04-03T11:30:00+08:00',
      cost_usd: 0.32
    },
    created_at: '2026-04-03T10:00:00+08:00'
  },
  {
    id: 'EP-2026-04-02-001',
    type: 'episode',
    name: '飞书文档技能开发',
    summary: '开发 Feishu 文档读写技能',
    content: '飞书文档技能开发：实现 Feishu Doc 的 read/write/append/insert 等操作，支持表格创建、单元格写入、图片上传等功能',
    status: 'closed',
    memory_type: 'episodic',
    metadata: {
      from: 'Sean',
      dispatcher: '花枝鼠',
      assignees: [
        { model: 'qwen3.5-plus', role: '程序员' },
        { model: 'qwen3.5-plus', role: '测试员' }
      ],
      created_at: '2026-04-02T14:00:00+08:00',
      completed_at: '2026-04-02T17:00:00+08:00',
      cost_usd: 0.56
    },
    created_at: '2026-04-02T14:00:00+08:00'
  }
];

// ============================================
// Facet 测试数据（任务维度）
// ============================================

export const testFacets: ArchiveNode[] = [
  // EP-2026-04-04-001 的 Facets
  {
    id: 'EP-2026-04-04-001-performance',
    type: 'facet',
    content: '任务执行绩效',
    metadata: { parent_episode: 'EP-2026-04-04-001', facet_type: 'performance' },
    created_at: '2026-04-04T09:00:00+08:00'
  },
  {
    id: 'EP-2026-04-04-001-issues',
    type: 'facet',
    content: '任务问题记录',
    metadata: { parent_episode: 'EP-2026-04-04-001', facet_type: 'issues' },
    created_at: '2026-04-04T09:00:00+08:00'
  },
  // EP-2026-04-04-002 的 Facets
  {
    id: 'EP-2026-04-04-002-performance',
    type: 'facet',
    content: '任务执行绩效',
    metadata: { parent_episode: 'EP-2026-04-04-002', facet_type: 'performance' },
    created_at: '2026-04-04T13:00:00+08:00'
  },
  {
    id: 'EP-2026-04-04-002-design',
    type: 'facet',
    content: '设计方案详情',
    metadata: { parent_episode: 'EP-2026-04-04-002', facet_type: 'design' },
    created_at: '2026-04-04T13:00:00+08:00'
  },
  // EP-2026-04-03-001 的 Facets
  {
    id: 'EP-2026-04-03-001-performance',
    type: 'facet',
    content: '任务执行绩效',
    metadata: { parent_episode: 'EP-2026-04-03-001', facet_type: 'performance' },
    created_at: '2026-04-03T10:00:00+08:00'
  },
  // EP-2026-04-02-001 的 Facets
  {
    id: 'EP-2026-04-02-001-performance',
    type: 'facet',
    content: '任务执行绩效',
    metadata: { parent_episode: 'EP-2026-04-02-001', facet_type: 'performance' },
    created_at: '2026-04-02T14:00:00+08:00'
  },
  {
    id: 'EP-2026-04-02-001-issues',
    type: 'facet',
    content: '任务问题记录',
    metadata: { parent_episode: 'EP-2026-04-02-001', facet_type: 'issues' },
    created_at: '2026-04-02T14:00:00+08:00'
  }
];

// ============================================
// Point 测试数据（具体要点）
// ============================================

export const testPoints: ArchiveNode[] = [
  // Performance Points for EP-2026-04-04-001
  {
    id: 'EP-2026-04-04-001-perf-qwen',
    type: 'point',
    content: 'qwen3.5-plus: success, 延迟 2.3s, 成本 $0.25',
    metadata: {
      parent_facet: 'EP-2026-04-04-001-performance',
      model: 'qwen3.5-plus',
      status: 'success',
      latency_seconds: 2.3,
      cost_usd: 0.25
    },
    created_at: '2026-04-04T09:00:00+08:00'
  },
  {
    id: 'EP-2026-04-04-001-perf-glm',
    type: 'point',
    content: 'glm-5: success, 延迟 1.8s, 成本 $0.20',
    metadata: {
      parent_facet: 'EP-2026-04-04-001-performance',
      model: 'glm-5',
      status: 'success',
      latency_seconds: 1.8,
      cost_usd: 0.20
    },
    created_at: '2026-04-04T09:00:00+08:00'
  },
  // Issue Points for EP-2026-04-04-001
  {
    id: 'EP-2026-04-04-001-issue-0',
    type: 'point',
    content: 'timeout: 向量搜索超时，severity=moderate',
    metadata: {
      parent_facet: 'EP-2026-04-04-001-issues',
      type: 'timeout',
      severity: 'moderate',
      description: '向量搜索超时'
    },
    created_at: '2026-04-04T09:00:00+08:00'
  },
  // Performance Points for EP-2026-04-04-002
  {
    id: 'EP-2026-04-04-002-perf-minimax',
    type: 'point',
    content: 'MiniMax-M2.5: success, 延迟 3.1s, 成本 $0.48',
    metadata: {
      parent_facet: 'EP-2026-04-04-002-performance',
      model: 'MiniMax-M2.5',
      status: 'success',
      latency_seconds: 3.1,
      cost_usd: 0.48
    },
    created_at: '2026-04-04T13:00:00+08:00'
  },
  {
    id: 'EP-2026-04-04-002-perf-qwen',
    type: 'point',
    content: 'qwen3.5-plus: success, 延迟 2.5s, 成本 $0.30',
    metadata: {
      parent_facet: 'EP-2026-04-04-002-performance',
      model: 'qwen3.5-plus',
      status: 'success',
      latency_seconds: 2.5,
      cost_usd: 0.30
    },
    created_at: '2026-04-04T13:00:00+08:00'
  },
  // Design Points for EP-2026-04-04-002
  {
    id: 'EP-2026-04-04-002-design-0',
    type: 'point',
    content: '使用文件系统模拟锥形结构，无图数据库依赖',
    metadata: {
      parent_facet: 'EP-2026-04-04-002-design',
      design_decision: 'filesystem_over_graphdb'
    },
    created_at: '2026-04-04T13:00:00+08:00'
  },
  {
    id: 'EP-2026-04-04-002-design-1',
    type: 'point',
    content: '内存索引构建，O(1) 查找性能',
    metadata: {
      parent_facet: 'EP-2026-04-04-002-design',
      design_decision: 'memory_index'
    },
    created_at: '2026-04-04T13:00:00+08:00'
  }
];

// ============================================
// Entity 测试数据（实体）
// ============================================

export const testEntities: ArchiveNode[] = [
  {
    id: 'ENT-001',
    type: 'entity',
    name: 'Sean',
    canonical_name: 'sean',
    entity_type: 'person',
    content: 'Sean，AI 虚拟公司 CEO，通过飞书下达指令',
    metadata: {
      role: 'CEO',
      timezone: 'Asia/Shanghai'
    },
    created_at: '2026-04-01T00:00:00+08:00'
  },
  {
    id: 'ENT-002',
    type: 'entity',
    name: '花枝鼠',
    canonical_name: 'huazhishu',
    entity_type: 'agent',
    content: '花枝鼠，AI 秘书/调度器，负责理解老板指令、分解任务、调度员工、汇总汇报',
    metadata: {
      role: '秘书/调度器',
      emoji: '🐹',
      model: 'qwen3.5-plus'
    },
    created_at: '2026-04-01T00:00:00+08:00'
  },
  {
    id: 'ENT-003',
    type: 'entity',
    name: 'GLM-5',
    canonical_name: 'glm-5',
    entity_type: 'model',
    content: 'GLM-5 模型，用于财务核算、测试验证等任务',
    metadata: {
      provider: 'Zhipu',
      recommended_for: ['财务', '测试员']
    },
    created_at: '2026-04-01T00:00:00+08:00'
  },
  {
    id: 'ENT-004',
    type: 'entity',
    name: 'Qwen3.5-Plus',
    canonical_name: 'qwen3.5-plus',
    entity_type: 'model',
    content: 'Qwen3.5-Plus 模型，用于程序员、分析师、测试员等角色',
    metadata: {
      provider: 'Alibaba',
      recommended_for: ['程序员', '分析师', '测试员']
    },
    created_at: '2026-04-01T00:00:00+08:00'
  },
  {
    id: 'ENT-005',
    type: 'entity',
    name: 'MiniMax-M2.5',
    canonical_name: 'minimax-m2.5',
    entity_type: 'model',
    content: 'MiniMax-M2.5 模型，用于深度分析任务',
    metadata: {
      provider: 'MiniMax',
      recommended_for: ['分析师']
    },
    created_at: '2026-04-01T00:00:00+08:00'
  },
  {
    id: 'ENT-006',
    type: 'entity',
    name: 'OpenClaw',
    canonical_name: 'openclaw',
    entity_type: 'system',
    content: 'OpenClaw 框架，AI 虚拟公司的运行环境',
    metadata: {
      type: 'framework',
      version: 'custom'
    },
    created_at: '2026-04-01T00:00:00+08:00'
  }
];

// ============================================
// Edge 测试数据（关系边）
// ============================================

export const testEdges: ArchiveEdge[] = [
  // Episode -> Facet (has_facet)
  {
    id: 'EDGE-001',
    source_id: 'EP-2026-04-04-001',
    target_id: 'EP-2026-04-04-001-performance',
    relationship: 'has_facet',
    edge_text: 'has performance data'
  },
  {
    id: 'EDGE-002',
    source_id: 'EP-2026-04-04-001',
    target_id: 'EP-2026-04-04-001-issues',
    relationship: 'has_facet',
    edge_text: 'has issues'
  },
  {
    id: 'EDGE-003',
    source_id: 'EP-2026-04-04-002',
    target_id: 'EP-2026-04-04-002-performance',
    relationship: 'has_facet',
    edge_text: 'has performance data'
  },
  {
    id: 'EDGE-004',
    source_id: 'EP-2026-04-04-002',
    target_id: 'EP-2026-04-04-002-design',
    relationship: 'has_facet',
    edge_text: 'has design details'
  },
  {
    id: 'EDGE-005',
    source_id: 'EP-2026-04-03-001',
    target_id: 'EP-2026-04-03-001-performance',
    relationship: 'has_facet',
    edge_text: 'has performance data'
  },
  {
    id: 'EDGE-006',
    source_id: 'EP-2026-04-02-001',
    target_id: 'EP-2026-04-02-001-performance',
    relationship: 'has_facet',
    edge_text: 'has performance data'
  },
  {
    id: 'EDGE-007',
    source_id: 'EP-2026-04-02-001',
    target_id: 'EP-2026-04-02-001-issues',
    relationship: 'has_facet',
    edge_text: 'has issues'
  },
  
  // Facet -> Point (has_point)
  {
    id: 'EDGE-008',
    source_id: 'EP-2026-04-04-001-performance',
    target_id: 'EP-2026-04-04-001-perf-qwen',
    relationship: 'has_point',
    edge_text: 'contains performance point'
  },
  {
    id: 'EDGE-009',
    source_id: 'EP-2026-04-04-001-performance',
    target_id: 'EP-2026-04-04-001-perf-glm',
    relationship: 'has_point',
    edge_text: 'contains performance point'
  },
  {
    id: 'EDGE-010',
    source_id: 'EP-2026-04-04-001-issues',
    target_id: 'EP-2026-04-04-001-issue-0',
    relationship: 'has_point',
    edge_text: 'contains issue point'
  },
  {
    id: 'EDGE-011',
    source_id: 'EP-2026-04-04-002-performance',
    target_id: 'EP-2026-04-04-002-perf-minimax',
    relationship: 'has_point',
    edge_text: 'contains performance point'
  },
  {
    id: 'EDGE-012',
    source_id: 'EP-2026-04-04-002-performance',
    target_id: 'EP-2026-04-04-002-perf-qwen',
    relationship: 'has_point',
    edge_text: 'contains performance point'
  },
  {
    id: 'EDGE-013',
    source_id: 'EP-2026-04-04-002-design',
    target_id: 'EP-2026-04-04-002-design-0',
    relationship: 'has_point',
    edge_text: 'contains design point'
  },
  {
    id: 'EDGE-014',
    source_id: 'EP-2026-04-04-002-design',
    target_id: 'EP-2026-04-04-002-design-1',
    relationship: 'has_point',
    edge_text: 'contains design point'
  },
  
  // Episode -> Entity (involves_entity)
  {
    id: 'EDGE-015',
    source_id: 'EP-2026-04-04-001',
    target_id: 'ENT-001',
    relationship: 'involves_entity',
    edge_text: 'assigned by Sean'
  },
  {
    id: 'EDGE-016',
    source_id: 'EP-2026-04-04-001',
    target_id: 'ENT-002',
    relationship: 'involves_entity',
    edge_text: 'dispatched by 花枝鼠'
  },
  {
    id: 'EDGE-017',
    source_id: 'EP-2026-04-04-001',
    target_id: 'ENT-004',
    relationship: 'involves_entity',
    edge_text: 'used model qwen3.5-plus'
  },
  {
    id: 'EDGE-018',
    source_id: 'EP-2026-04-04-001',
    target_id: 'ENT-003',
    relationship: 'involves_entity',
    edge_text: 'used model glm-5'
  },
  {
    id: 'EDGE-019',
    source_id: 'EP-2026-04-04-002',
    target_id: 'ENT-001',
    relationship: 'involves_entity',
    edge_text: 'assigned by Sean'
  },
  {
    id: 'EDGE-020',
    source_id: 'EP-2026-04-04-002',
    target_id: 'ENT-002',
    relationship: 'involves_entity',
    edge_text: 'dispatched by 花枝鼠'
  },
  {
    id: 'EDGE-021',
    source_id: 'EP-2026-04-04-002',
    target_id: 'ENT-005',
    relationship: 'involves_entity',
    edge_text: 'used model MiniMax-M2.5'
  },
  {
    id: 'EDGE-022',
    source_id: 'EP-2026-04-04-002',
    target_id: 'ENT-004',
    relationship: 'involves_entity',
    edge_text: 'used model qwen3.5-plus'
  },
  {
    id: 'EDGE-023',
    source_id: 'EP-2026-04-03-001',
    target_id: 'ENT-001',
    relationship: 'involves_entity',
    edge_text: 'assigned by Sean'
  },
  {
    id: 'EDGE-024',
    source_id: 'EP-2026-04-03-001',
    target_id: 'ENT-004',
    relationship: 'involves_entity',
    edge_text: 'used model qwen3.5-plus'
  },
  {
    id: 'EDGE-025',
    source_id: 'EP-2026-04-03-001',
    target_id: 'ENT-003',
    relationship: 'involves_entity',
    edge_text: 'used model glm-5'
  },
  {
    id: 'EDGE-026',
    source_id: 'EP-2026-04-02-001',
    target_id: 'ENT-001',
    relationship: 'involves_entity',
    edge_text: 'assigned by Sean'
  },
  {
    id: 'EDGE-027',
    source_id: 'EP-2026-04-02-001',
    target_id: 'ENT-004',
    relationship: 'involves_entity',
    edge_text: 'used model qwen3.5-plus'
  },
  
  // Facet -> Entity (involves_entity)
  {
    id: 'EDGE-028',
    source_id: 'EP-2026-04-04-001-performance',
    target_id: 'ENT-004',
    relationship: 'involves_entity',
    edge_text: 'performance by qwen3.5-plus'
  },
  {
    id: 'EDGE-029',
    source_id: 'EP-2026-04-04-001-performance',
    target_id: 'ENT-003',
    relationship: 'involves_entity',
    edge_text: 'performance by glm-5'
  },
  {
    id: 'EDGE-030',
    source_id: 'EP-2026-04-04-002-performance',
    target_id: 'ENT-005',
    relationship: 'involves_entity',
    edge_text: 'performance by MiniMax-M2.5'
  },
  {
    id: 'EDGE-031',
    source_id: 'EP-2026-04-04-002-performance',
    target_id: 'ENT-004',
    relationship: 'involves_entity',
    edge_text: 'performance by qwen3.5-plus'
  }
];

// ============================================
// 导出所有测试数据
// ============================================

export const allTestNodes: ArchiveNode[] = [
  ...testEpisodes,
  ...testFacets,
  ...testPoints,
  ...testEntities
];

export const allTestEdges: ArchiveEdge[] = testEdges;

// ============================================
// 辅助函数：获取测试数据的完整集合
// ============================================

export function getTestMemoryFragment(): {
  nodes: Map<string, ArchiveNode>;
  edges: ArchiveEdge[];
} {
  const nodes = new Map<string, ArchiveNode>();
  for (const node of allTestNodes) {
    nodes.set(node.id, node);
  }
  return { nodes, edges: allTestEdges };
}

// ============================================
// 测试查询用例
// ============================================

export const testQueries = [
  {
    name: 'OpenClaw 对比分析',
    expected_episodes: ['EP-2026-04-04-001'],
    description: '应该找到 OpenClaw 相关任务'
  },
  {
    name: '档案室检索系统',
    expected_episodes: ['EP-2026-04-04-002'],
    description: '应该找到检索系统设计任务'
  },
  {
    name: 'Sean 任务',
    expected_episodes: ['EP-2026-04-04-001', 'EP-2026-04-04-002', 'EP-2026-04-03-001', 'EP-2026-04-02-001'],
    description: '应该找到所有 Sean 分配的任务'
  },
  {
    name: 'qwen3.5-plus 性能',
    expected_episodes: ['EP-2026-04-04-001', 'EP-2026-04-04-002', 'EP-2026-04-03-001', 'EP-2026-04-02-001'],
    description: '应该找到所有使用 qwen3.5-plus 的任务'
  },
  {
    name: '2026-04-04 任务',
    expected_episodes: ['EP-2026-04-04-001', 'EP-2026-04-04-002'],
    description: '应该找到指定日期的任务'
  }
];
