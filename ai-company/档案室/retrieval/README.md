# 档案室检索模块

基于 m_flow Bundle Search 算法的简化版实现，用于 AI 虚拟公司档案室的智能检索。

## 模块结构

```
retrieval/
├── config.ts          # 配置管理
├── relation-index.ts  # 关系索引
├── vector-utils.ts    # 向量工具
├── cache.ts           # 缓存层
├── index.ts           # 统一导出
└── example.ts         # 使用示例
```

## 快速开始

```typescript
import {
  RelationIndex,
  VectorUtils,
  RetrievalCache,
  getConfig,
  type ArchiveStore,
} from './retrieval';

// 1. 获取配置
const config = getConfig({ topK: 10 });

// 2. 构建关系索引
const index = new RelationIndex();
index.buildFromArchive(archiveStore);

// 3. 向量搜索
const queryVector = await VectorUtils.embed('查询文本');
const results = await VectorUtils.search(queryVector, candidates, 10);

// 4. 使用缓存
const cache = new RetrievalCache();
cache.setVector('node-id', vector);
cache.setIndex(index);
```

## 核心组件

### 1. 配置管理 (config.ts)

提供检索算法的配置参数：

- `topK`: 返回结果数量
- `wideSearchTopK`: 向量搜索候选池大小
- `hopCost`: 每跳成本
- `edgeMissCost`: 边未命中成本
- `directEpisodePenalty`: 直接命中 Episode 惩罚

预设模式：
- `fast`: 快速模式（牺牲召回率）
- `balanced`: 平衡模式（默认）
- `accurate`: 精确模式（牺牲速度）

### 2. 关系索引 (relation-index.ts)

构建 Episode-Facet-Point-Entity 的邻接表索引：

```typescript
class RelationIndex {
  // 构建方法
  buildFromArchive(store: ArchiveStore): void;
  
  // 查询方法
  getFacets(episodeId: string): string[];
  getPoints(facetId: string): string[];
  getEpisodesByEntity(entityId: string): string[];
  getOutEdges(nodeId: string): Edge[];
  getInEdges(nodeId: string): Edge[];
}
```

### 3. 向量工具 (vector-utils.ts)

提供简化的向量搜索功能：

```typescript
class VectorUtils {
  static async embed(text: string): Promise<number[]>;
  static cosineSimilarity(a: number[], b: number[]): number;
  static async search(query, candidates, topK): Promise<SearchResult[]>;
}
```

**注意**: `embed()` 方法当前使用简化实现，生产环境应替换为真实的 embedding API（如 OpenAI、Qwen 等）。

### 4. 缓存层 (cache.ts)

提供向量和索引的缓存功能：

```typescript
class RetrievalCache {
  getVector(id: string): number[] | null;
  setVector(id: string, vector: number[]): void;
  getIndex(): RelationIndex | null;
  setIndex(index: RelationIndex): void;
  clear(): void;
}
```

## 数据模型

### 节点类型

- **Episode**: 最高层级，代表完整任务（如 TASK-001）
- **Facet**: Episode 的子维度（如 performance、issues）
- **Point**: Facet 的具体内容点
- **Entity**: 参与的实体（如 Agent、Model）

### 关系类型

- `has_facet`: Episode → Facet
- `has_point`: Facet → Point
- `involves_entity`: Episode/Facet → Entity

## 与档案室集成

### 1. 实现 ArchiveStore 接口

```typescript
interface ArchiveStore {
  getAllNodes(): ArchiveNode[];
  getAllEdges(): Edge[];
  getNodeById(id: string): ArchiveNode | null;
  getEdgeById(id: string): Edge | null;
}
```

### 2. 从 Task 记录生成节点和边

参考设计文档第 4.1-4.2 节，将现有 Task JSON 转换为 Episode/Facet/Point/Entity。

### 3. 初始化索引

```typescript
const store = new ArchiveStoreImpl(); // 实现 ArchiveStore
const index = new RelationIndex();
index.buildFromArchive(store);

// 缓存索引
const cache = new RetrievalCache();
cache.setIndex(index);
```

## 性能优化

1. **向量缓存**: 预计算并缓存所有节点向量
2. **增量更新**: 新任务到达时只更新相关索引
3. **分层检索**: 先检索 Episode，结果不足再扩展到 Facet/Point

## 下一步

Phase 1 补充完成后，下一步实现：

- `bundle-search.ts`: Bundle 搜索核心算法
- 与档案室存储的完整集成
- 真实 embedding API 接入

## 参考文档

- [检索系统设计文档](../../docs/retrieval-design.md)
- [使用示例](./example.ts)
