/**
 * AI 虚拟公司 - Agent 注册表、选择器、策略管理
 * 三层分离：registry（登记）、selector（选择）、policy（限制）
 */

import { Agent, AgentStatus } from './types.js';
import { loadCompanyConfig, getAgentConfig } from './load-company-config.js';

// Agent 注册表
class AgentRegistry {
  private agents: Map<string, Agent> = new Map();

  constructor() {
    this.initialize();
  }

  /**
   * 从配置初始化
   */
  private initialize(): void {
    const config = loadCompanyConfig();

    for (const agentConfig of config.agents) {
      const agent: Agent = {
        id: agentConfig.id,
        name: agentConfig.name,
        role: agentConfig.role,
        model: agentConfig.model,
        capabilities: agentConfig.capabilities,
        status: 'idle',
        weight: 1.0,
        restrictions: [],
        total_tasks: 0,
        success_count: 0,
        failure_count: 0,
        avg_quality_score: 0,
      };

      this.agents.set(agent.id, agent);
    }
  }

  /**
   * 注册 Agent
   */
  register(agent: Agent): void {
    this.agents.set(agent.id, agent);
  }

  /**
   * 获取 Agent
   */
  get(agentId: string): Agent | undefined {
    return this.agents.get(agentId);
  }

  /**
   * 获取所有 Agent
   */
  getAll(): Agent[] {
    return Array.from(this.agents.values());
  }

  /**
   * 按角色获取
   */
  getByRole(role: string): Agent[] {
    return this.getAll().filter(a => a.role === role || a.id === role);
  }

  /**
   * 按能力获取
   */
  getByCapability(capability: string): Agent[] {
    return this.getAll().filter(a => a.capabilities.includes(capability));
  }

  /**
   * 更新 Agent 状态
   */
  updateStatus(agentId: string, status: AgentStatus): void {
    const agent = this.agents.get(agentId);
    if (agent) {
      agent.status = status;
      this.agents.set(agentId, agent);
    }
  }

  /**
   * 更新权重
   */
  updateWeight(agentId: string, delta: number): void {
    const agent = this.agents.get(agentId);
    if (agent) {
      agent.weight = Math.max(0.1, Math.min(1.0, agent.weight + delta));
      this.agents.set(agentId, agent);
    }
  }

  /**
   * 添加限制
   */
  addRestriction(agentId: string, restriction: string): void {
    const agent = this.agents.get(agentId);
    if (agent && !agent.restrictions.includes(restriction)) {
      agent.restrictions.push(restriction);
      this.agents.set(agentId, agent);
    }
  }

  /**
   * 移除限制
   */
  removeRestriction(agentId: string, restriction: string): void {
    const agent = this.agents.get(agentId);
    if (agent) {
      agent.restrictions = agent.restrictions.filter((r: string) => r !== restriction);
      this.agents.set(agentId, agent);
    }
  }

  /**
   * 重置 Agent（恢复默认）
   */
  reset(agentId: string): void {
    const config = getAgentConfig(agentId);
    if (config) {
      const agent = this.agents.get(agentId);
      if (agent) {
        agent.status = 'idle';
        agent.weight = 1.0;
        agent.restrictions = [];
        this.agents.set(agentId, agent);
      }
    }
  }
}

/**
 * Agent 选择器
 */
class AgentSelector {
  private registry: AgentRegistry;
  private policy: AgentPolicy;

  constructor(registry: AgentRegistry, policy: AgentPolicy) {
    this.registry = registry;
    this.policy = policy;
  }

  /**
   * 选择 Agent
   */
  select(role: string, options?: {
    taskType?: string;
    complexity?: string;
    excludeDisabled?: boolean;
  }): Agent | null {
    const candidates = this.registry.getByRole(role);

    if (!candidates.length) {
      return null;
    }

    // 过滤禁用的
    let filtered = options?.excludeDisabled !== false
      ? candidates.filter(a => this.policy.canAssign(a.id))
      : candidates;

    if (!filtered.length) {
      return null;
    }

    // 按权重排序
    filtered.sort((a, b) => b.weight - a.weight);

    // 选择权重最高的
    return filtered[0];
  }

  /**
   * 选择多个 Agent
   */
  selectMultiple(roles: string[]): Agent[] {
    const selected: Agent[] = [];
    const selectedIds = new Set<string>();

    for (const role of roles) {
      const agent = this.select(role, { excludeDisabled: true });
      if (agent && !selectedIds.has(agent.id)) {
        selected.push(agent);
        selectedIds.add(agent.id);
      }
    }

    return selected;
  }

  /**
   * 按能力选择
   */
  selectByCapability(capability: string): Agent | null {
    const candidates = this.registry.getByCapability(capability);
    const filtered = candidates.filter(a => this.policy.canAssign(a.id));

    if (!filtered.length) {
      return null;
    }

    filtered.sort((a, b) => b.weight - a.weight);
    return filtered[0];
  }

  /**
   * 获取推荐的 Agent 列表
   */
  getRecommended(role: string, limit: number = 3): Agent[] {
    const candidates = this.registry.getByRole(role);
    const filtered = candidates.filter(a => this.policy.canAssign(a.id));
    filtered.sort((a, b) => b.weight - a.weight);
    return filtered.slice(0, limit);
  }
}

/**
 * Agent 策略管理
 */
class AgentPolicy {
  private registry: AgentRegistry;

  constructor(registry: AgentRegistry) {
    this.registry = registry;
  }

  /**
   * 检查 Agent 是否可派发
   */
  canAssign(agentId: string): boolean {
    const agent = this.registry.get(agentId);
    if (!agent) return false;

    // 禁用状态不可派发
    if (agent.status === 'disabled') return false;

    // 需要审核的受限
    if (agent.restrictions.includes('review_required')) {
      // 可以派发但需要额外审核
      return true;
    }

    return true;
  }

  /**
   * 检查是否需要审核
   */
  needsReview(agentId: string): boolean {
    const agent = this.registry.get(agentId);
    if (!agent) return false;

    return (
      agent.restrictions.includes('review_required') ||
      agent.weight < 0.8
    );
  }

  /**
   * 检查是否可执行特定复杂度任务
   */
  canExecuteComplexity(agentId: string, complexity: 'low' | 'medium' | 'high' | 'very_high'): boolean {
    const agent = this.registry.get(agentId);
    if (!agent) return false;

    if (!this.canAssign(agentId)) return false;

    // 权重低只能做简单任务
    if (agent.weight < 0.5 && complexity !== 'low') {
      return false;
    }

    // 禁用的不能执行
    if (agent.status === 'disabled') {
      return false;
    }

    return true;
  }

  /**
   * 应用限制策略
   */
  applyRestriction(agentId: string, reason: string, duration?: number): void {
    const agent = this.registry.get(agentId);
    if (!agent) return;

    this.registry.addRestriction(agentId, reason);

    // 降权
    if (reason.includes('error') || reason.includes('timeout')) {
      this.registry.updateWeight(agentId, -0.1);
    }

    // 更新状态
    if (agent.weight < 0.3) {
      this.registry.updateStatus(agentId, 'disabled');
    } else if (agent.restrictions.length > 2) {
      this.registry.updateStatus(agentId, 'review_required');
    }
  }

  /**
   * 清除限制
   */
  clearRestriction(agentId: string, restriction?: string): void {
    const agent = this.registry.get(agentId);
    if (!agent) return;

    if (restriction) {
      this.registry.removeRestriction(agentId, restriction);
    } else {
      // 清除所有限制
      agent.restrictions = [];
      agent.status = 'idle';
      this.registry.register(agent);
    }
  }

  /**
   * 获取 Agent 状态摘要
   */
  getAgentSummary(agentId: string): {
    canAssign: boolean;
    needsReview: boolean;
    weight: number;
    restrictions: string[];
    status: AgentStatus;
  } {
    const agent = this.registry.get(agentId);

    return {
      canAssign: this.canAssign(agentId),
      needsReview: this.needsReview(agentId),
      weight: agent?.weight || 0,
      restrictions: agent?.restrictions || [],
      status: agent?.status || 'disabled',
    };
  }
}

// 创建实例
export const agentRegistry = new AgentRegistry();
export const agentPolicy = new AgentPolicy(agentRegistry);
export const agentSelector = new AgentSelector(agentRegistry, agentPolicy);

// 导出类
export { AgentRegistry, AgentSelector, AgentPolicy };