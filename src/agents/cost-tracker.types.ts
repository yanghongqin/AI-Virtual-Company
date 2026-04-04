/**
 * 成本追踪模块的类型定义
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
  inputCostPerToken: number;
  outputCostPerToken: number;
}

export interface CostReport {
  totalCost: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  recordsCount: number;
  summaryByTask: Map<string, number>;
  summaryByAgent: Map<string, number>;
  summaryByModel: Map<string, number>;
}

// 模型定价配置
export const MODEL_PRICING_CONFIG = {
  'qwen3-coder-plus': { 
    inputCostPerToken: 0.000007, 
    outputCostPerToken: 0.000014 
  },
  'qwen3.5-plus': { 
    inputCostPerToken: 0.000007, 
    outputCostPerToken: 0.000014 
  },
  'MiniMax-M2.5': { 
    inputCostPerToken: 0.000015, 
    outputCostPerToken: 0.000030 
  },
  'kimi-k2.5': { 
    inputCostPerToken: 0.000012, 
    outputCostPerToken: 0.000025 
  },
  'glm-5': { 
    inputCostPerToken: 0.000008, 
    outputCostPerToken: 0.000016 
  },
  'default': { 
    inputCostPerToken: 0.000010, 
    outputCostPerToken: 0.000020 
  }
} as const;

export type SupportedModel = keyof typeof MODEL_PRICING_CONFIG;