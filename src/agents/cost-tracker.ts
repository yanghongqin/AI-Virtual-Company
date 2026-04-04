/**
 * 成本追踪模块 - 记录和计算LLM API调用成本
 * @author 程序员
 */

export interface CostRecord {
  timestamp: Date;
  model: string;
  inputTokens: number;
  outputTokens: number;
  cost: number;
  taskId?: string;
  agentId?: string;
}

export interface ModelPricing {
  inputCostPerToken: number; // 每个输入token的成本
  outputCostPerToken: number; // 每个输出token的成本
}

export class CostTracker {
  private records: CostRecord[] = [];
  private pricingMap: Map<string, ModelPricing>;

  constructor() {
    // 初始化模型定价表 (单位: 每token成本)
    this.pricingMap = new Map<string, ModelPricing>([
      // Qwen系列模型
      ['qwen3-coder-plus', { 
        inputCostPerToken: 0.000007, 
        outputCostPerToken: 0.000014 
      }],
      ['qwen3.5-plus', { 
        inputCostPerToken: 0.000007, 
        outputCostPerToken: 0.000014 
      }],
      
      // MiniMax系列模型
      ['MiniMax-M2.5', { 
        inputCostPerToken: 0.000015, 
        outputCostPerToken: 0.000030 
      }],
      
      // Kimi系列模型
      ['kimi-k2.5', { 
        inputCostPerToken: 0.000012, 
        outputCostPerToken: 0.000025 
      }],
      
      // GLM系列模型
      ['glm-5', { 
        inputCostPerToken: 0.000008, 
        outputCostPerToken: 0.000016 
      }],
      
      // 默认定价 (如果模型未在列表中)
      ['default', { 
        inputCostPerToken: 0.000010, 
        outputCostPerToken: 0.000020 
      }]
    ]);
  }

  /**
   * 记录一次API调用的成本
   */
  recordCall(params: {
    model: string;
    inputTokens: number;
    outputTokens: number;
    taskId?: string;
    agentId?: string;
  }): CostRecord {
    const { model, inputTokens, outputTokens, taskId, agentId } = params;

    // 获取模型定价，如果没有则使用默认定价
    const pricing = this.pricingMap.get(model) || this.pricingMap.get('default')!;
    
    // 计算成本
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
      agentId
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
   * 根据任务ID获取成本汇总
   */
  getCostByTask(taskId: string): number {
    return this.records
      .filter(record => record.taskId === taskId)
      .reduce((sum, record) => sum + record.cost, 0);
  }

  /**
   * 根据代理ID获取成本汇总
   */
  getCostByAgent(agentId: string): number {
    return this.records
      .filter(record => record.agentId === agentId)
      .reduce((sum, record) => sum + record.cost, 0);
  }

  /**
   * 根据模型名称获取成本汇总
   */
  getCostByModel(model: string): number {
    return this.records
      .filter(record => record.model === model)
      .reduce((sum, record) => sum + record.cost, 0);
  }

  /**
   * 获取特定日期范围内的成本汇总
   */
  getCostByDateRange(startDate: Date, endDate: Date): number {
    return this.records
      .filter(record => 
        record.timestamp >= startDate && record.timestamp <= endDate
      )
      .reduce((sum, record) => sum + record.cost, 0);
  }

  /**
   * 获取所有记录
   */
  getAllRecords(): readonly CostRecord[] {
    return [...this.records]; // 返回副本以防止外部修改
  }

  /**
   * 获取按任务分组的成本汇总
   */
  getCostSummaryByTask(): Map<string, number> {
    const summary = new Map<string, number>();
    
    for (const record of this.records) {
      if (!record.taskId) continue;
      
      const currentCost = summary.get(record.taskId) || 0;
      summary.set(record.taskId, currentCost + record.cost);
    }
    
    return summary;
  }

  /**
   * 获取按代理分组的成本汇总
   */
  getCostSummaryByAgent(): Map<string, number> {
    const summary = new Map<string, number>();
    
    for (const record of this.records) {
      if (!record.agentId) continue;
      
      const currentCost = summary.get(record.agentId) || 0;
      summary.set(record.agentId, currentCost + record.cost);
    }
    
    return summary;
  }

  /**
   * 获取按模型分组的成本汇总
   */
  getCostSummaryByModel(): Map<string, number> {
    const summary = new Map<string, number>();
    
    for (const record of this.records) {
      const currentCost = summary.get(record.model) || 0;
      summary.set(record.model, currentCost + record.cost);
    }
    
    return summary;
  }

  /**
   * 清除所有记录
   */
  clearRecords(): void {
    this.records = [];
  }

  /**
   * 获取成本报告
   */
  getReport(): {
    totalCost: number;
    totalInputTokens: number;
    totalOutputTokens: number;
    recordsCount: number;
    summaryByTask: Map<string, number>;
    summaryByAgent: Map<string, number>;
    summaryByModel: Map<string, number>;
  } {
    const totalInputTokens = this.records.reduce((sum, record) => sum + record.inputTokens, 0);
    const totalOutputTokens = this.records.reduce((sum, record) => sum + record.outputTokens, 0);
    
    return {
      totalCost: this.getTotalCost(),
      totalInputTokens,
      totalOutputTokens,
      recordsCount: this.records.length,
      summaryByTask: this.getCostSummaryByTask(),
      summaryByAgent: this.getCostSummaryByAgent(),
      summaryByModel: this.getCostSummaryByModel()
    };
  }
}

// 创建全局实例以便在整个应用中使用
export const costTracker = new CostTracker();

// 导出一些便捷函数
export const recordCost = costTracker.recordCall.bind(costTracker);
export const getTotalCost = costTracker.getTotalCost.bind(costTracker);