/**
 * AI 虚拟公司 - 运行时入口
 * 提供统一的任务执行接口
 * 
 * V1 收口版：简化 runtime，仅做组装，不做业务判断
 */

import { Task, RoutingDecision } from './types';
import { orchestrator, setSessionContext } from './orchestrator';
import { agentRegistry, agentSelector, agentPolicy } from './agent-management';
import { enforcementDepartment } from './enforcement';
import { performanceTracker } from './performance-tracker';
import { eventLog, getTaskEvents, getRecentEvents } from './event-log';
import { loadCompanyConfig, refreshConfig } from './load-company-config';
import { broadcaster } from './broadcaster';
import { costTracker } from './cost-tracker';

/**
 * 初始化 AI 虚拟公司运行时
 */
export function initializeCompanyRuntime(options?: {
  sessionKey?: string;
  channel?: string;
  broadcastEnabled?: boolean;
}): void {
  // 设置会话上下文
  if (options?.sessionKey || options?.channel) {
    setSessionContext({
      sessionKey: options.sessionKey || 'main',
      channel: options.channel || 'feishu',
    });
  }

  // 配置广播器
  broadcaster.configure({
    sessionKey: options?.sessionKey || 'main',
    channel: options?.channel || 'feishu',
    enabled: options?.broadcastEnabled ?? true,
  });

  // 加载历史数据
  performanceTracker.loadHistory();
}

/**
 * AI 虚拟公司运行时
 */
export const CompanyRuntime = {
  /**
   * 创建并执行任务（主入口）
   */
  async executeTask(description: string, bossId: string = 'sean'): Promise<Task> {
    const task = orchestrator.createTask(description, bossId);
    await orchestrator.dispatchTask(task.id);
    return task;
  },

  /**
   * 创建任务（不执行）
   */
  createTask(description: string, bossId: string = 'sean'): Task {
    return orchestrator.createTask(description, bossId);
  },

  /**
   * 派发任务
   */
  async dispatchTask(taskId: string): Promise<void> {
    return orchestrator.dispatchTask(taskId);
  },

  /**
   * 获取任务状态
   */
  getTask(taskId: string): Task | undefined {
    return orchestrator.getTask(taskId);
  },

  /**
   * 获取所有任务
   */
  getAllTasks(): Task[] {
    return orchestrator.getAllTasks();
  },

  /**
   * 获取路由决策（预览）
   */
  getRoutingDecision(description: string): RoutingDecision {
    const { taskRouter } = require('./task-router');
    return taskRouter.route('preview', description);
  },

  /**
   * 获取 Agent 信息
   */
  getAgent(agentId: string) {
    return agentRegistry.get(agentId);
  },

  /**
   * 获取所有 Agent
   */
  getAllAgents() {
    return agentRegistry.getAll();
  },

  /**
   * 获取 Agent 绩效
   */
  getAgentPerformance(agentId: string) {
    return performanceTracker.getAgentSummary(agentId);
  },

  /**
   * 获取任务事件日志
   */
  getTaskEvents(taskId: string) {
    return getTaskEvents(taskId);
  },

  /**
   * 获取最近事件
   */
  getRecentEvents(limit: number = 100) {
    return getRecentEvents(limit);
  },

  /**
   * 刷新配置
   */
  refreshConfig() {
    refreshConfig();
  },

  /**
   * 获取配置
   */
  getConfig() {
    return loadCompanyConfig();
  },

  /**
   * 获取成本统计
   */
  getCostStats() {
    return {
      total: costTracker.getTotalCost(),
      byAgent: costTracker.getAgentSummary(),
    };
  },

  /**
   * 导出成本报告
   */
  exportCostReport() {
    return costTracker.exportReport();
  },

  /**
   * 导出绩效报告
   */
  exportPerformanceReport() {
    return performanceTracker.exportReport();
  },

  /**
   * 加载历史数据
   */
  loadHistory() {
    performanceTracker.loadHistory();
  },
};

// 便捷导出
export {
  Task,
  RoutingDecision,
  orchestrator,
  agentRegistry,
  agentSelector,
  agentPolicy,
  enforcementDepartment,
  performanceTracker,
  eventLog,
  loadCompanyConfig,
  broadcaster,
  costTracker,
};

// 默认导出
export default CompanyRuntime;
