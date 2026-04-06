# 档案室检索系统

基于 m_flow Bundle Search 算法的简化版实现，包含完整的评分系统和执法部联动机制。

## 目录结构

```
档案室/
├── models/                    # 类型定义
│   └── types.ts              # 核心类型
├── storage/                   # 存储层
│   └── archive-store.ts      # 存储适配器
├── retrieval/                 # 检索核心
│   ├── config.ts             # 配置管理
│   ├── relation-index.ts     # 关系索引
│   ├── vector-utils.ts       # 向量工具
│   ├── cache.ts              # 缓存层
│   ├── index.ts              # 统一导出
│   └── README.md             # 模块文档
├── scoring/                   # 评分系统
│   ├── types.ts              # 类型定义
│   ├── error-analyzer.ts     # 错误分析器（方案A）
│   ├── score-calculator.ts   # 评分计算器
│   ├── performance-tracker.ts # 绩效追踪器
│   ├── enforcement-link.ts   # 执法部联动
│   ├── index.ts              # 统一导出
│   └── README.md             # 模块文档
├── src/                       # 实现层
│   ├── types/
│   │   └── retrieval.ts      # 类型定义
│   └── retrieval/
│       └── bundleSearch.ts   # Bundle Search 算法
├── scripts/                   # 脚本工具
│   ├── migrate-tasks.ts      # 任务迁移脚本
│   └── migration-report.md   # 迁移报告
├── tests/                     # 测试
│   ├── fixtures/
│   │   └── test-data.ts      # 测试数据
│   ├── integration.test.ts   # 集成测试
│   ├── bundle-search.test.ts # 单元测试
│   └── run-tests.ts          # 测试脚本
├── enforcement_records/       # 执法记录
├── episodes/                  # Episode 存储
├── entities/                  # Entity 存储
├── edges/                     # Edge 存储
├── agent_performance/         # Agent 绩效档案
├── tsconfig.json             # TypeScript 配置
├── vitest.config.ts          # 测试配置
└── README.md                 # 本文件
```

## 核心功能

### 1. 检索系统
- 锥形图结构（Episode → Facet → FacetPoint → Entity）
- Bundle Search 算法
- 路径成本计算
- 多粒度索引

### 2. 评分系统
- 错误分类（语法/类型/依赖/测试/运行时）
- 严重度判定（高/中/低）
- 评分计算（基础分 100 - 惩罚 + 自动修复奖励）
- 等级判定（S/A/B/C）
- 错误原因分析（方案A）

### 3. 执法部联动
- 自动触发检测
- 动作生成（警告/降权/暂停/培训）
- 申诉流程

### 4. 数据迁移
- 扁平任务 → 锥形图结构
- 实体自动提取
- 维度自动识别

## 使用方法

### 存储数据
```typescript
import { ArchiveStore } from './storage/archive-store.js';

const store = new ArchiveStore();
await store.saveEpisode(episode);
await store.saveEntity(entity);
await store.saveEdge(edge);
```

### 检索数据
```typescript
import { buildRelationshipIndex, computeEpisodeBundles } from './src/retrieval/bundleSearch.js';

const index = buildRelationshipIndex(memoryFragment);
const bundles = computeEpisodeBundles(index, queryVector, config);
```

### 评分
```typescript
import { ErrorAnalyzer, ScoreCalculator, PerformanceTracker } from './scoring/index.js';

const errorInfo = ErrorAnalyzer.classifyError("Cannot find name 'Map'");
const scoreResult = ScoreCalculator.calculate(taskResult);
await PerformanceTracker.updatePerformance(taskResult, scoreResult);
```

### 迁移数据
```bash
cd /home/yanghq/workspace/AI-Virtual-Company_v2/ai-company/档案室
npx tsx scripts/migrate-tasks.ts
```

## 状态

- ✅ TypeScript 编译通过（0 错误）
- ✅ 集成测试通过（14/14）
- ✅ 评分系统完整
- ✅ 执法部联动就绪
- ✅ 迁移脚本可用

---

*创建时间: 2026-04-04*