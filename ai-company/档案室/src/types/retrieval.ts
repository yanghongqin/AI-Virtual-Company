/**
 * 档案室检索系统类型定义
 * 基于 m_flow Bundle Search 算法的简化版实现
 */

// ============================================
// 节点类型
// ============================================

export type NodeType = 'episode' | 'facet' | 'point' | 'entity';

export interface ArchiveNode {
  id: string;
  type: NodeType;
  name?: string;
  summary?: string;
  content: string;           // 用于向量化的文本内容
  status?: string;
  memory_type?: string;
  canonical_name?: string;
  entity_type?: string;
  vector?: number[];         // 预计算向量（可选）
  metadata: Record<string, any>;
  created_at: string;
}

// ============================================
// 边类型
// ============================================

export type RelationshipType = 'has_facet' | 'has_point' | 'involves_entity';

export interface ArchiveEdge {
  id: string;
  source_id: string;
  target_id: string;
  relationship: RelationshipType;
  edge_text?: string;        // 用于边向量化
  weight?: number;
}

// ============================================
// Bundle 定义
// ============================================

export type BundlePathType = 
  | 'direct_episode'
  | 'facet'
  | 'point'
  | 'entity'
  | 'facet_entity';

export interface EpisodeBundle {
  episode_id: string;
  score: number;             // 总成本（越小越好）
  best_path: BundlePathType;
  best_support_id?: string;  // 最佳支持节点 ID
  best_facet_id?: string;
  best_point_id?: string;
  best_entity_id?: string;
}

// ============================================
// 关系索引
// ============================================

export interface RelationshipIndex {
  episode_ids: Set<string>;
  facet_ids: Set<string>;
  point_ids: Set<string>;
  entity_ids: Set<string>;
  
  // 邻接表
  facets_by_episode: Map<string, Set<string>>;
  points_by_facet: Map<string, Set<string>>;
  entities_by_episode: Map<string, Set<string>>;
  entities_by_facet: Map<string, Set<string>>;
  
  // 边查找（key: "source_id|target_id"）
  ep_facet_edge: Map<string, ArchiveEdge>;      // Episode-Facet 边
  facet_point_edge: Map<string, ArchiveEdge>;   // Facet-Point 边
  ep_entity_edge: Map<string, ArchiveEdge>;     // Episode-Entity 边
  facet_entity_edge: Map<string, ArchiveEdge>;  // Facet-Entity 边
}

// ============================================
// 检索配置
// ============================================

export interface RetrievalConfig {
  // 结果数量
  top_k: number;
  
  // 向量搜索候选池（影响召回率）
  wide_search_top_k: number;
  
  // 最大相关节点数（控制内存使用）
  max_relevant_ids: number;
  
  // 成本参数（影响排序）
  triplet_distance_penalty: number;    // 未命中节点惩罚
  edge_miss_cost: number;              // 边缺失成本
  hop_cost: number;                    // 每跳成本
  direct_episode_penalty: number;      // 直接命中 Episode 的额外惩罚
  
  // 输出控制
  max_facets_per_episode: number;      // 每 Episode 最大返回 Facet 数
  max_points_per_facet: number;        // 每 Facet 最大返回 Point 数
}

// ============================================
// 向量搜索结果
// ============================================

export interface VectorHit {
  id: string;
  distance: number;        // 余弦距离（越小越相似）
  content: string;
  metadata: Record<string, any>;
}

// ============================================
// 检索结果
// ============================================

export interface RetrievalResult {
  episode_id: string;
  score: number;
  path_type: BundlePathType;
  support_nodes: string[];  // 支持节点 ID 列表
  facets?: string[];        // 相关 Facet ID
  points?: string[];        // 相关 Point ID
  entities?: string[];      // 相关 Entity ID
  metadata?: Record<string, any>;
}

// ============================================
// 内存片段
// ============================================

export interface MemoryFragment {
  nodes: Map<string, ArchiveNode>;
  edges: ArchiveEdge[];
}

// ============================================
// 查询预处理结果
// ============================================

export interface ProcessedQuery {
  text: string;
  vector: number[];
  time_range?: {
    start?: string;
    end?: string;
  };
  keywords?: string[];
  entity_mentions?: string[];
}

// ============================================
// 默认配置
// ============================================

export const defaultRetrievalConfig: RetrievalConfig = {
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
// 配置预设
// ============================================

export const retrievalPresets = {
  // 快速模式：牺牲召回率换取速度
  fast: {
    top_k: 5,
    wide_search_top_k: 50,
    max_relevant_ids: 30,
    triplet_distance_penalty: 1.0,
    edge_miss_cost: 0.5,
    hop_cost: 0.3,
    direct_episode_penalty: 0.2,
    max_facets_per_episode: 2,
    max_points_per_facet: 1
  },
  
  // 精确模式：牺牲速度换取准确率
  accurate: {
    top_k: 20,
    wide_search_top_k: 200,
    max_relevant_ids: 100,
    triplet_distance_penalty: 1.0,
    edge_miss_cost: 0.5,
    hop_cost: 0.3,
    direct_episode_penalty: 0.2,
    max_facets_per_episode: 5,
    max_points_per_facet: 3
  },
  
  // 平衡模式（默认）
  balanced: defaultRetrievalConfig
};
