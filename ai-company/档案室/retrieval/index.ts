/**
 * 检索模块导出
 * 
 * 统一导出所有检索相关的类和类型
 */

// 配置
export {
  DEFAULT_CONFIG,
  retrievalPresets,
  getConfig,
  getPreset,
  type BundleSearchConfig,
} from './config.js';

// 关系索引
export {
  RelationIndex,
  type Edge,
  type NodeType,
  type ArchiveNode,
  type ArchiveStore,
} from './relation-index.js';

// 向量工具
export {
  VectorUtils,
  type VectorSearchResult,
  type CandidateVector,
} from './vector-utils.js';

// 缓存层
export { RetrievalCache } from './cache.js';
