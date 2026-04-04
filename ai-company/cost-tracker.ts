/**
 * AI 虚拟公司 - 成本追踪模块
 * 记录和计算 LLM API 调用成本
 * 
 * V1 收口版：从 company.yaml 读取价格配置，消除硬编码
 */

import { loadCompanyConfig } from './load-company-config';
import { ModelConfig } from './types';

export interface CostRecord {
  timestamp: Date;
  model: string;
  inputTokens: number;
  outputTokens: number;
  cost: number;
  taskId?: string;
  agentId?: string;
}

export class CostTracker {
  private records: CostRecord[] = [];
  private static instance: CostTracker;

  private constructor() {}

  static getInstance(): CostTracker {
    if (!CostTracker.instance) {
      CostTracker.instance = new CostTracker();
    }
    return CostTracker.instance;
  }

  /**
   * 获取模型定价（从 company.yaml）
   */
  private getModelPricing(model: string): { inputCostPerToken: number; outputCostPerToken: number } {
    const config = loadCompanyConfig();
    
    // 尝试从 model_mapping 查找
    const modelConfig = config.model_mapping[model];
    if (modelConfig) {
      return {
        inputCostPerToken: modelConfig.cost_per_1k_tokens / 1000,
        outputCostPerToken: modelConfig.cost_per_1k_tokens / 1000, // V1 简化：输入输出同价
      };
    }

    // 默认定价
    return {
      inputCostPerToken: 0.000010,
      outputCostPerToken: 0.000020,
    };
  }

  /**
   * 记录一次 API 调用的成本
   */
  recordCall(params: {
    model: string;
    inputTokens: number;
    outputTokens: number;
    taskId?: string;
    agentId?: string;
  }): CostRecord {
    const { model, inputTokens, outputTokens, taskId, agentId } = params;
    const pricing = this.getModelPricing(model);

    const inputCost = inputTokens * pricing.inputCostPerToken;
    const outputCost = outputTokens * pricing.outputCostPerToken;
    const totalCost = inputCost + outputCost;

    const record: CostRecord = {
      timestamp: new Date(),
      model,
      inputTokens,
      outputTokens,
      cost: totalCost,
      taskId,
      agentId,
    };

    this.records.push(record);
    return record;
  }

  /**
   * 获取总成本
   */
  getTotalCost(): number {
    return this.records.reduce((sum, record) => sum + record.cost, 0);
  }

  /**
   * 根据任务 ID 获取成本
   */
  getCostByTask(taskId: string): number {
    return this.records
      .filter(record => record.taskId === taskId)
      .reduce((sum, record) => sum + record.cost, 0);
  }

  /**
   * 根据 Agent ID 获取成本
   */
  getCostByAgent(agentId: string): number {
    return this.records
      .filter(record => record.agentId === agentId)
      .reduce((sum, record) => sum + record.cost, 0);
  }

  /**
   * 获取所有记录
   */
  getAllRecords(): readonly CostRecord[] {
    return [...this.records];
  }

  /**
   * 导出成本报告
   */
  exportReport(): string {
    const report = {
      generated_at: new Date().toISOString(),
      total_cost: this.getTotalCost(),
      by_agent: this.getAgentSummary(),
      records: this.records.slice(-100), // 最近 100 条
    };
    return JSON.stringify(report, null, 2);
  }

  /**
   * 获取按 Agent 汇总
   */
  private getAgentSummary(): Record<string, number> {
    const summary: Record<string, number> = {};
    for (const record of this.records) {
      if (!record.agentId) continue;
      summary[record.agentId] = (summary[record.agentId] || 0) + record.cost;
    }
    return summary;
  }

  /**
   * 清空记录
   */
  clear(): void {
    this.records = [];
  }
}

// 导出单例
export const costTracker = CostTracker.getInstance();
