/**
 * AI 虚拟公司 - 调度中枢（Orchestrator / Task Bus）
 * 负责任务全生命周期管理：创建 → 分类 → 派发 → 执行 → 汇总 → 归档
 * 
 * V1 收口版：只调度，不直接执行；调用 WorkerPool 执行，Validator 验证，ContextManager 压缩
 */

import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { Task, TaskStatus, RoutingDecision, Event } from './types';
import { loadCompanyConfig, getBudgetRules, type CompanyConfig } from './load-company-config';
import { taskRouter } from './task-router';
import { eventLog, emitTaskCreated, emitTaskClassified, emitTaskDispatched, emitTaskCompleted, emitTaskArchived, emitTaskFailed, emitReviewRequired, emitValidationCompleted } from './event-log';
import { workerPool, type TaskResultSummary } from './worker-pool';
import { validator } from './validator';
import { contextManager } from './context-manager';
import { enforcementDepartment } from './enforcement';
import { performanceTracker } from './performance-tracker';
import { broadcaster } from './broadcaster';

// 任务存储
const tasks: Map<string, Task> = new Map();

// 任务计数器
let taskCounter = 0;

// 会话上下文（由外部传入）
let sessionContext: { sessionKey?: string; channel?: string } = {};
let companyConfig: CompanyConfig | null = null;

/**
 * 设置会话上下文
 */
export function setSessionContext(context: { sessionKey?: string; channel?: string }): void {
  sessionContext = context;
}

/**
 * 初始化公司配置（由外部传入，避免循环依赖）
 */
export function initializeOrchestrator(config: CompanyConfig): void {
  companyConfig = config;
}

/**
 * 生成任务 ID
 */
function generateTaskId(): string {
  taskCounter++;
  const date = new Date().toISOString().split('T')[0].replace(/-/g, '');
  return `TASK-${date}-${String(taskCounter).padStart(3, '0')}`;
}

/**
 * 调度中枢
 */
export class Orchestrator {
  private config = loadCompanyConfig();

  /**
   * 创建任务
   */
  createTask(description: string, bossId: string = 'sean'): Task {
    const taskId = generateTaskId();
    const now = new Date();

    const task: Task = {
      id: taskId,
      description,
      type: 'mixed',
      complexity: 'medium',
      risk_level: 'low',
      status: 'created',
      required_roles: [],
      review_required: false,
      budget_level: 'medium',
      assignees: [],
      result: undefined,
      error: undefined,
      created_at: now,
      started_at: undefined,
      completed_at: undefined,
      estimated_cost: undefined,
      actual_cost: undefined,
      retry_count: 0,
      success: false,
    };

    tasks.set(taskId, task);
    emitTaskCreated(taskId, description, bossId);
    this.classifyTask(taskId);

    return task;
  }

  /**
   * 分类任务
   */
  classifyTask(taskId: string): RoutingDecision {
    const task = tasks.get(taskId);
    if (!task) {
      throw new Error(`Task not found: ${taskId}`);
    }

    const decision = taskRouter.route(taskId, task.description);

    task.type = decision.task_type;
    task.complexity = decision.complexity;
    task.risk_level = decision.risk_level;
    task.required_roles = decision.required_roles;
    task.review_required = decision.review_required;
    task.budget_level = decision.budget_level;
    task.estimated_cost = this.estimateCost(decision);
    task.status = 'classified';
    tasks.set(taskId, task);

    emitTaskClassified(taskId, task.type, task.complexity, task.risk_level);
    return decision;
  }

  /**
   * 派发任务
   */
  async dispatchTask(taskId: string): Promise<void> {
    const task = tasks.get(taskId);
    if (!task) {
      throw new Error(`Task not found: ${taskId}`);
    }

    if (!this.checkBudget()) {
      throw new Error('预算已达上限，无法派发新任务');
    }

    task.status = 'dispatched';
    task.started_at = new Date();
    tasks.set(taskId, task);

    emitTaskDispatched(taskId, task.required_roles);
    broadcaster.broadcastTaskStart(task);

    task.status = 'running';
    tasks.set(taskId, task);

    try {
      const result = await this.executeTask(task);

      task.result = result;
      task.status = 'completed';
      task.success = true;
      task.completed_at = new Date();
      task.actual_cost = this.calculateTaskCost(taskId);

      emitTaskCompleted(taskId, result, task.actual_cost);
      broadcaster.broadcastTaskComplete(task, result);

    } catch (error) {
      task.status = 'failed';
      task.error = String(error);
      task.completed_at = new Date();

      emitTaskFailed(taskId, 'orchestrator', String(error));
      enforcementDepartment.recordError('orchestrator', 'Orchestrator', String(error), taskId);
    }

    tasks.set(taskId, task);
    this.archiveTask(taskId);
  }

  /**
   * 执行任务（V1 收口：调用 WorkerPool，不直接执行）
   * 
   * 流程：
   * 1. 为每个 required_role 创建 Worker 任务
   * 2. 调用 workerPool.executeTask() 执行
   * 3. 收集 TaskResultSummary（只含摘要，不含原始输出）
   * 4. 执行完成后调用 validator 验证
   * 5. 任务结束后调用 contextManager 压缩上下文
   */
  private async executeTask(task: Task): Promise<string> {
    if (!companyConfig) {
      throw new Error('Orchestrator not initialized. Call initializeOrchestrator() first.');
    }

    const workerResults: TaskResultSummary[] = [];

    // 为每个 required_role 创建并执行 Worker 任务
    for (const roleId of task.required_roles) {
      const agentConfig = this.config.agents.find(a => a.id === roleId);
      if (!agentConfig) continue;

      // 检查 Agent 是否可派发
      if (!enforcementDepartment.canAssign(roleId)) {
        throw new Error(`Agent ${roleId} is disabled`);
      }

      // 【核心变化】调用 WorkerPool 执行，不直接 spawnSubagentDirect
      const workerResult = await workerPool.executeTask({
        taskId: task.id,
        roleId,
        description: task.description,
        config: companyConfig,
      });

      workerResults.push(workerResult);

      // 记录绩效（从 Worker 结果获取）
      if (workerResult.status === 'completed') {
        performanceTracker.recordTaskComplete(
          roleId,
          task.id,
          {
            success: true,
            duration_ms: workerResult.duration_ms,
          }
        );
      }
    }

    // 【核心变化】执行完成后调用 Validator 验证
    const validationResult = await validator.runValidation('verify', {
      taskId: task.id,
      results: workerResults,
    });

    emitValidationCompleted(task.id, validationResult);

    // 【核心变化】任务结束后调用 ContextManager 压缩上下文
    await contextManager.compressContext(task.id, {
      keepRecentRounds: 10,
      archiveDetails: true,
    });

    // 返回汇总结果（只含摘要，不含原始输出）
    const summary = this.buildTaskSummary(task, workerResults, validationResult);
    return summary;
  }

  /**
   * 构建任务摘要（进 Orchestrator 上下文）
   */
  private buildTaskSummary(
    task: Task,
    workerResults: TaskResultSummary[],
    validationResult: any
  ): string {
    const lines = [
      `## Task ${task.id} - Execution Summary`,
      ``,
      `**Status:** ${validationResult.success ? '✅ Completed' : '⚠️ Completed with issues'}`,
      `**Workers:** ${workerResults.length} role(s) executed`,
      ``,
      `### Worker Results`,
    ];

    for (const result of workerResults) {
      const statusIcon = result.status === 'completed' ? '✅' : '❌';
      lines.push(
        `- ${statusIcon} [${result.roleId}] ${result.summary}`,
        `  - Duration: ${result.duration_ms}ms`,
        `  - Cost: $${result.cost.toFixed(4)}`,
      );
      if (result.archive_path) {
        lines.push(`  - Archive: ${result.archive_path}`);
      }
    }

    lines.push(
      ``,
      `### Validation`,
      `- Type: ${validationResult.check_type}`,
      `- Success: ${validationResult.success}`,
      `- Summary: ${validationResult.summary}`,
    );

    if (validationResult.key_failures && validationResult.key_failures.length > 0) {
      lines.push(
        ``,
        `### Key Failures`,
        ...validationResult.key_failures.map(f => `- ${f}`),
      );
    }

    return lines.join('\n');
  }

  /**
   * 估算成本
   */
  private estimateCost(decision: RoutingDecision): number {
    const baseCosts: Record<string, number> = {
      low: 0.01,
      medium: 0.05,
      high: 0.15,
    };
    return baseCosts[decision.budget_level] * decision.required_roles.length;
  }

  /**
   * 计算任务实际成本
   */
  private calculateTaskCost(taskId: string): number {
    // 从 performance tracker 获取实际成本
    // V1 简化：从事件日志中累加
    const events = eventLog.getTaskEvents(taskId);
    let totalCost = 0;
    
    for (const event of events) {
      if (event.event_type === 'subtask_completed' && event.payload.cost) {
        totalCost += event.payload.cost;
      }
    }
    
    return totalCost;
  }

  /**
   * 计算 Agent 成本（简化版）
   */
  private calculateAgentCost(agentId: string, result: string): number {
    // V1 简化：根据结果长度估算
    const tokenEstimate = result.length / 4; // 粗略估算
    const config = loadCompanyConfig();
    const agentConfig = config.agents.find((a: AgentConfig) => a.id === agentId);
    const modelKey = (agentConfig?.model || '').trim();
    const modelConfig = modelKey ? config.model_mapping[modelKey] : undefined;
    if (!modelConfig) {
      return 0;
    }
    return tokenEstimate * (modelConfig.cost_per_1k_tokens / 1000);
  }

  /**
   * 检查预算
   */
  private checkBudget(): boolean {
    const rules = getBudgetRules();
    const spent = this.calculateTaskCost('all'); // 简化：应使用全局成本追踪
    return spent < rules.monthly_limit_usd;
  }

  /**
   * 归档任务
   */
  private archiveTask(taskId: string): void {
    const task = tasks.get(taskId);
    if (!task) return;

    const archivePath = this.writeTaskArchive(task);
    emitTaskArchived(taskId, archivePath);
  }

  /**
   * 写入任务档案
   */
  private writeTaskArchive(task: Task): string {
    const archiveDir = path.join(__dirname, '档案室', 'tasks');
    if (!fs.existsSync(archiveDir)) {
      fs.mkdirSync(archiveDir, { recursive: true });
    }

    const archivePath = path.join(archiveDir, `${task.id}.json`);
    fs.writeFileSync(archivePath, JSON.stringify(task, null, 2), 'utf-8');
    return archivePath;
  }

  /**
   * 获取任务
   */
  getTask(taskId: string): Task | undefined {
    return tasks.get(taskId);
  }

  /**
   * 获取所有任务
   */
  getAllTasks(): Task[] {
    return Array.from(tasks.values());
  }
}

// 导出单例
export const orchestrator = new Orchestrator();
