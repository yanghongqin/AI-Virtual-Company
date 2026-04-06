/**
 * 档案室检索系统核心类型定义
 * 基于 m_flow Bundle Search 算法的简化版实现
 */

// 节点类型
export interface ArchiveNode {
  id: string;
  type: 'episode' | 'facet' | 'point' | 'entity';
  content: string;           // 用于向量化的文本内容
  vector?: number[];         // 预计算向量（可选）
  metadata: Record<string, any>;
  created_at: string;
}

// 边类型
export interface ArchiveEdge {
  id: string;
  source_id: string;
  target_id: string;
  relationship: string;      // has_facet | has_point | involves_entity
  edge_text?: string;        // 用于边向量化
  weight?: number;
}

// Episode（情节）接口 - 最高层级的记忆单元
export interface Episode {
  id: string;
  title: string;             // 情节标题
  description: string;       // 情节描述
  content: string;           // 详细内容，用于向量化
  created_at: string;        // 创建时间
  updated_at: string;        // 更新时间
  metadata: Record<string, any>; // 额外元数据
  vector?: number[];         // 预计算向量
}

// Facet（方面）接口 - Episode 的子单元
export interface Facet {
  id: string;
  episode_id: string;        // 所属 Episode ID
  name: string;              // 方面名称
  description: string;       // 方面描述
  content: string;           // 详细内容，用于向量化
  created_at: string;        // 创建时间
  updated_at: string;        // 更新时间
  metadata: Record<string, any>; // 额外元数据
  vector?: number[];         // 预计算向量
}

// FacetPoint（要点）接口 - Facet 的具体内容点
export interface FacetPoint {
  id: string;
  facet_id: string;          // 所属 Facet ID
  name: string;              // 要点名称
  content: string;           // 详细内容，用于向量化
  created_at: string;        // 创建时间
  updated_at: string;        // 更新时间
  metadata: Record<string, any>; // 额外元数据
  vector?: number[];         // 预计算向量
}

// Entity（实体）接口 - 参与情节的人、物、概念等
export interface Entity {
  id: string;
  name: string;              // 实体名称
  type: string;              // 实体类型 (agent, model, role, concept, etc.)
  description: string;       // 实体描述
  content: string;           // 详细内容，用于向量化
  canonical_name: string;    // 标准名称，用于精确查找
  created_at: string;        // 创建时间
  updated_at: string;        // 更新时间
  metadata: Record<string, any>; // 额外元数据
  vector?: number[];         // 预计算向量
}

// Bundle 定义 - Episode 的评分结果
export interface EpisodeBundle {
  episode_id: string;
  score: number;             // 总成本（越小越好）
  best_path: 'direct_episode' | 'facet' | 'point' | 'entity' | 'facet_entity';
  best_support_id?: string;  // 最佳支持节点 ID
  best_facet_id?: string;
  best_point_id?: string;
  best_entity_id?: string;
}

// 关系索引 - 用于快速查找节点间关系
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
  
  // 边查找
  ep_facet_edge: Map<string, ArchiveEdge>;      // key: "ep|facet"
  facet_point_edge: Map<string, ArchiveEdge>;   // key: "facet|point"
  ep_entity_edge: Map<string, ArchiveEdge>;     // key: "ep|entity"
  facet_entity_edge: Map<string, ArchiveEdge>;  // key: "facet|entity"
}

// 检索配置
export interface BundleSearchConfig {
  top_k: number;                              // 返回结果数
  wide_search_top_k: number;                  // 向量搜索候选池大小
  max_relevant_ids: number;                   // 最大相关节点数
  triplet_distance_penalty: number;           // 未命中节点惩罚
  edge_miss_cost: number;                     // 边未命中成本
  hop_cost: number;                           // 每跳成本
  direct_episode_penalty: number;             // 直接命中 Episode 惩罚
  max_facets_per_episode: number;             // 每 Episode 最大 Facet 数
  max_points_per_facet: number;               // 每 Facet 最大 Point 数
}

// 检索结果
export interface ArchiveSearchResult {
  bundles: EpisodeBundle[];                   // 检索到的 bundles
  query: string;                              // 原始查询
  execution_time_ms: number;                  // 执行时间
  total_nodes_searched: number;               // 搜索的节点总数
  config_used: BundleSearchConfig;            // 使用的配置
}

// 默认配置
export const DEFAULT_BUNDLE_SEARCH_CONFIG: BundleSearchConfig = {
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