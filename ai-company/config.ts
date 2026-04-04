import { CompanyConfig } from './types';

// 默认配置
const defaultConfig: CompanyConfig = {
  budgetLimit: {
    daily: 10,
    weekly: 50,
    monthly: 200
  },
  agents: [
    {
      id: 'programmer',
      name: '程序员',
      role: '程序员',
      model: 'qwen3.5-plus',
      capabilities: ['coding', 'debugging', 'testing']
    },
    {
      id: 'analyst',
      name: '分析师',
      role: '分析师',
      model: 'MiniMax-M2.5',
      capabilities: ['analysis', 'planning', 'research']
    },
    {
      id: 'researcher',
      name: '研究员',
      role: '研究员',
      model: 'kimi-k2.5',
      capabilities: ['research', 'information retrieval', 'data gathering']
    },
    {
      id: 'tester',
      name: '测试员',
      role: '测试员',
      model: 'qwen3.5-plus',
      capabilities: ['testing', 'validation', 'verification']
    },
    {
      id: 'finance',
      name: '财务',
      role: '财务',
      model: 'glm-5',
      capabilities: ['cost calculation', 'budget tracking', 'financial analysis']
    }
  ]
};

let config: CompanyConfig = { ...defaultConfig };

/**
 * 获取当前配置
 */
export const getConfig = (): CompanyConfig => {
  return config;
};

/**
 * 更新配置
 */
export const setConfig = (newConfig: Partial<CompanyConfig>): void => {
  config = {
    ...config,
    ...newConfig
  };
};

export default config;