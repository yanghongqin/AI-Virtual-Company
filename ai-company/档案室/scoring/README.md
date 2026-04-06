# 评分系统模块

基于命令行日志的 Agent 绩效评分系统。

## 功能

- **错误分类**: 语法/类型/依赖/测试/运行时
- **严重度判定**: 高/中/低 → 不同惩罚系数
- **评分计算**: 基础分 100 - 惩罚 + 自动修复奖励
- **等级判定**: S(90+)/A(75+)/B(60+)/C(<60)
- **错误原因分析**: 方案A - 自动推断环境/代码/外部原因
- **绩效追踪**: 累计绩效 + 趋势分析

## 使用方法

```typescript
import { ErrorAnalyzer, ScoreCalculator, PerformanceTracker } from './scoring/index.js';

// 分析错误
const errorInfo = ErrorAnalyzer.classifyError("Cannot find name 'Map'");
const cause = ErrorAnalyzer.analyzeCause(errors);

// 计算评分
const scoreResult = ScoreCalculator.calculate(taskResult);

// 更新绩效
await PerformanceTracker.updatePerformance(scoreResult);
const performance = await PerformanceTracker.getPerformance('agent-001');
```

## 评分公式

```
finalScore = 100 - errorPenalty + autoFixBonus

errorPenalty = Σ(error.severity === 'high' ? 1.5 : medium ? 1.0 : 0.5)
autoFixBonus = min(autoFixed * 5, 20)  // 上限 20 分
```

## 等级判定

| 等级 | 分数 | 说明 |
|------|------|------|
| S | 90-100 | 优秀，优先派发 |
| A | 75-89 | 良好，正常派发 |
| B | 60-74 | 一般，观察记录 |
| C | 0-59 | 较差，降权审核 |

## 文件结构

```
scoring/
├── types.ts            # 类型定义
├── error-analyzer.ts   # 错误分析器
├── score-calculator.ts # 评分计算器
├── performance-tracker.ts # 绩效追踪器
└── index.ts            # 统一导出
```

---

*创建时间: 2026-04-04*