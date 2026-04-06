/**
 * AI 虚拟公司 - 统一配置加载器
 * 只从 company.yaml 读取配置，消除多配置源冲突
 */

import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'js-yaml';
import { CompanyConfig, AgentConfig, ModelConfig, BudgetRules, GovernanceRules } from './types.js';

// 配置文件路径
const CONFIG_PATH = path.join(__dirname, 'company.yaml');

// 缓存配置
let cachedConfig: CompanyConfig | null = null;

/**
 * 加载 company.yaml 配置
 */
export function loadCompanyConfig(): CompanyConfig {
  if (cachedConfig) {
    return cachedConfig;
  }

  try {
    const content = fs.readFileSync(CONFIG_PATH, 'utf-8');
    const raw = yaml.load(content) as any;

    // 解析并验证配置
    cachedConfig = parseAndValidate(raw);
    return cachedConfig;
  } catch (error) {
    console.error('Failed to load company.yaml:', error);
    throw new Error(`配置加载失败: ${error}`);
  }
}

/**
 * 解析和验证配置
 */
function parseAndValidate(raw: any): CompanyConfig {
  // 解析 agents
  const agents: AgentConfig[] = [];
  if (raw.roles) {
    for (const [id, role] of Object.entries(raw.roles)) {
      const r = role as any;
      agents.push({
        id,
        name: r.name || id,
        role: r.title || id,
        model: r.model || '',
        capabilities: r.responsibilities || [],
        spawn_config: {
          mode: r.spawn_config?.mode || 'run',
          thinking: r.spawn_config?.thinking || 'medium',
          thread: r.spawn_config?.thread || false,
        },
      });
    }
  }

  // 解析 model_mapping
  const modelMapping: Record<string, ModelConfig> = {};
  if (raw.models) {
    for (const [id, model] of Object.entries(raw.models)) {
      const m = model as any;
      modelMapping[id] = {
        provider: m.provider || 'unknown',
        model_id: m.model_id || id,
        cost_per_1k_tokens: m.cost_per_1k_tokens || 0.01,
        quality_score: m.quality_score || 0.8,
        strengths: m.strengths || [],
        weaknesses: m.weaknesses || [],
        status: m.status === 'active' ? 'active' : 'disabled',
        weight: m.weight || 1.0,
        restrictions: m.restrictions || [],
      };
    }
  }

  // 解析 budget_rules
  const budgetRules: BudgetRules = {
    daily_limit_usd: raw.budget?.daily_limit_usd || 10,
    weekly_limit_usd: raw.budget?.weekly_limit_usd || 50,
    monthly_limit_usd: raw.budget?.monthly_limit_usd || 200,
    alert_thresholds: raw.budget?.alert_thresholds || [0.5, 0.8, 1.0],
    enforcement: {
      soft_limit: raw.budget?.enforcement?.soft_limit || 'warn',
      hard_limit: raw.budget?.enforcement?.hard_limit || 'block',
    },
  };

  // 解析 governance_rules
  const governanceRules: GovernanceRules = {
    error_types: raw.enforcement_rules?.error_types || {},
    consecutive_errors: {
      same_type_count: raw.enforcement_rules?.consecutive_errors?.same_type_count || 3,
      action: raw.enforcement_rules?.consecutive_errors?.action || 'training_flag',
    },
    appeal: {
      enabled: raw.enforcement_rules?.appeal?.enabled ?? true,
      channel: raw.enforcement_rules?.appeal?.channel || 'enforcement',
    },
  };

  // 解析 routing_rules
  const routingRules = [];
  if (raw.communication?.reporting_chain) {
    for (const chain of raw.communication.reporting_chain) {
      routingRules.push({
        condition: `from_${chain.from}`,
        target_roles: [chain.to],
        priority: 1,
      });
    }
  }

  // 构建完整配置
  return {
    company: {
      name: raw.company?.name || 'AI 虚拟公司',
    },
    boss: {
      name: raw.boss?.name || 'Sean',
    },
    secretary: {
      name: raw.roles?.huazhishu?.name || '花枝鼠',
      model: raw.roles?.huazhishu?.model || '',
    },
    agents,
    model_mapping: modelMapping,
    routing_rules: routingRules,
    budget_rules: budgetRules,
    governance_rules: governanceRules,
    archive_rules: {
      archive_path: raw.system?.archive_path || './档案室',
      retention_days: 30,
      event_log_enabled: true,
    },
  };
}

/**
 * 获取指定角色的配置
 */
export function getAgentConfig(agentId: string): AgentConfig | undefined {
  const config = loadCompanyConfig();
  return config.agents.find((a: AgentConfig) => a.id === agentId);
}

/**
 * 获取预算规则
 */
export function getBudgetRules(): BudgetRules {
  return loadCompanyConfig().budget_rules;
}

/**
 * 获取治理规则
 */
export function getGovernanceRules(): GovernanceRules {
  return loadCompanyConfig().governance_rules;
}

/**
 * 刷新配置（重新加载）
 */
export function refreshConfig(): void {
  cachedConfig = null;
  loadCompanyConfig();
}

/**
 * 验证配置完整性
 */
export function validateConfig(config: CompanyConfig): string[] {
  const errors: string[] = [];

  if (!config.company?.name) {
    errors.push('缺少 company.name');
  }

  if (!config.agents || config.agents.length === 0) {
    errors.push('缺少 agents 配置');
  }

  if (!config.secretary?.model || !config.secretary.model.trim()) {
    errors.push('缺少 secretary.model，请在 company.yaml 中显式配置');
  }

  for (const agent of config.agents || []) {
    if (!agent.model || !agent.model.trim()) {
      errors.push(`Agent ${agent.id} 缺少 model，请在 company.yaml 中显式配置`);
    }
  }

  if (config.budget_rules?.daily_limit_usd <= 0) {
    errors.push('budget_rules.daily_limit_usd 必须大于 0');
  }

  return errors;
}

export default {
  loadCompanyConfig,
  getAgentConfig,
  getBudgetRules,
  getGovernanceRules,
  refreshConfig,
  validateConfig,
};