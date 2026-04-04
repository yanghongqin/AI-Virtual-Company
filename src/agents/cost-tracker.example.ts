/**
 * 成本追踪模块使用示例
 * @author 程序员
 */

import { CostTracker, CostRecord } from './cost-tracker';

// 创建成本追踪器实例
const costTracker = new CostTracker();

// 示例：记录一次API调用
const exampleRecord = costTracker.recordCall({
  model: 'qwen3.5-plus',
  inputTokens: 1000,
  outputTokens: 500,
  taskId: 'TASK-001',
  agentId: 'programmer-agent'
});

console.log('记录的成本:', exampleRecord);

// 获取各种汇总信息
console.log('总成本:', costTracker.getTotalCost());
console.log('任务TASK-001的总成本:', costTracker.getCostByTask('TASK-001'));
console.log('代理programmer-agent的总成本:', costTracker.getCostByAgent('programmer-agent'));
console.log('使用qwen3.5-plus模型的总成本:', costTracker.getCostByModel('qwen3.5-plus'));

// 添加更多记录进行测试
costTracker.recordCall({
  model: 'MiniMax-M2.5',
  inputTokens: 1200,
  outputTokens: 600,
  taskId: 'TASK-002',
  agentId: 'analyst-agent'
});

costTracker.recordCall({
  model: 'qwen3.5-plus',
  inputTokens: 800,
  outputTokens: 400,
  taskId: 'TASK-001',
  agentId: 'programmer-agent'
});

// 获取详细报告
const report = costTracker.getReport();
console.log('成本报告:', {
  totalCost: report.totalCost.toFixed(6),
  totalInputTokens: report.totalInputTokens,
  totalOutputTokens: report.totalOutputTokens,
  recordsCount: report.recordsCount,
  summaryByTask: Object.fromEntries(report.summaryByTask),
  summaryByAgent: Object.fromEntries(report.summaryByAgent),
  summaryByModel: Object.fromEntries(report.summaryByModel)
});

// 按日期范围查询成本
const today = new Date();
const yesterday = new Date(today);
yesterday.setDate(yesterday.getDate() - 1);

console.log('今天到现在的时间段内成本:', costTracker.getCostByDateRange(yesterday, today));

// 获取所有记录
const allRecords = costTracker.getAllRecords();
console.log('所有记录数:', allRecords.length);

// 按模型查看成本汇总
const modelSummary = costTracker.getCostSummaryByModel();
console.log('按模型汇总成本:', Object.fromEntries(modelSummary));