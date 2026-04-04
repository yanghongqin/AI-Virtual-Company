/**
 * AI Company V1 - Worker 执行池
 * 
 * 职责：
 * 1. 隔离 Orchestrator 与执行细节
 * 2. 负责任务的实际执行（调用 spawnSubagentDirect）
 * 3. 处理输出限制和摘要
 * 4. 记录绩效和成本
 * 
 * 设计原则：
 * - Orchestrator 只调用 Worker，不直接执行
 * - Worker 返回结构化摘要，不含原始输出
 * - 绩效/成本由 Worker 记录，Orchestrator 只读最终状态
 */

import { sessions_spawn } from '../index';
import { limitOutput, summarizeSubagentOutput } from './output-limiter';
import { performanceTracker } from './performance-tracker';
import { costTracker } from './cost-tracker';
import { eventLog } from './event-log';
import type { CompanyConfig } from './load-company-config';

export interface WorkerTask {
  /** 任务 ID */
  taskId: string;
  /** 角色 ID */
  roleId: string;
  /** 任务描述 */
  description: string;
  /** 公司配置 */
  config: CompanyConfig;
  /** 额外上下文（可选） */
  context?: string;
}

export interface TaskResultSummary {
  /** 任务 ID */
  taskId: string;
  /** 角色 ID */
  roleId: string;
  /** 执行状态 */
  status: 'completed' | 'failed' | 'timeout';
  /** 摘要（进 Orchestrator 上下文） */
  summary: string;
  /** 关键输出行 */
  important_lines: string[];
  /** 成本（如有） */
  cost: number;
  /** 耗时（毫秒） */
  duration_ms: number;
  /** 错误信息（如有） */
  error?: string;
  /** 归档路径（原始输出） */
  archive_path?: string;
  /** 子 agent session key */
  session_key?: string;
}

export interface WorkerPoolStats {
  totalTasks: number;
  completedTasks: number;
  failedTasks: number;
  avgDurationMs: number;
  totalCost: number;
}

class WorkerPool {
  private stats: WorkerPoolStats = {
    totalTasks: 0,
    completedTasks: 0,
    failedTasks: 0,
    avgDurationMs: 0,
    totalCost: 0,
  };

  /**
   * 执行任务
   * 
   * @param task Worker 任务
   * @returns 任务结果摘要
   */
  async executeTask(task: WorkerTask): Promise<TaskResultSummary> {
    const startTime = Date.now();
    this.stats.totalTasks++;

    // 发出 Worker 执行开始事件
    eventLog.emitWorkerStarted(task.taskId, task.roleId);

    try {
      // 构建子 agent 任务描述
      const taskDescription = this.buildTaskDescription(task);

      // 生成子 agent session key
      const sessionKey = `worker-${task.taskId}-${task.roleId}-${Date.now()}`;

      // 【核心】调用 spawnSubagentDirect 执行
      const result = await sessions_spawn({
        task: taskDescription,
        mode: 'run',
        runtime: 'subagent',
        cleanup: 'delete',
        timeoutSeconds: 300, // 5 分钟超时
      });

      // 提取输出并限制
      const output = typeof result === 'string' ? result : JSON.stringify(result);
      const limited = summarizeSubagentOutput(output);

      const duration = Date.now() - startTime;

      // 判断执行状态
      const status: TaskResultSummary['status'] = 
        output.match(/error|fail|exception|❌/i) && !output.match(/success|✅/i)
          ? 'failed'
          : 'completed';

      // 记录绩效
      performanceTracker.recordTaskComplete(task.taskId, task.roleId, {
        success: status === 'completed',
        duration_ms: duration,
      });

      // 记录成本（如果有 token 信息）
      let cost = 0;
      if (typeof result === 'object' && result && 'usage' in result) {
        const usage = result.usage as { totalTokens?: number };
        if (usage.totalTokens) {
          cost = costTracker.calculateCost(usage.totalTokens, task.config);
          costTracker.recordCost(task.taskId, task.roleId, cost);
        }
      }

      // 更新统计
      this.updateStats(status, duration, cost);

      // 发出 Worker 执行完成事件
      eventLog.emitWorkerCompleted(task.taskId, task.roleId, {
        status,
        summary: limited.summary,
        duration_ms: duration,
        cost,
      });

      return {
        taskId: task.taskId,
        roleId: task.roleId,
        status,
        summary: limited.summary,
        important_lines: limited.important_lines,
        cost,
        duration_ms: duration,
        archive_path: limited.archive_path,
        session_key: sessionKey,
      };
    } catch (error) {
      const duration = Date.now() - startTime;
      const errorMessage = error instanceof Error ? error.message : String(error);
      
      this.stats.failedTasks++;

      // 记录错误
      eventLog.emitWorkerFailed(task.taskId, task.roleId, errorMessage);

      return {
        taskId: task.taskId,
        roleId: task.roleId,
        status: 'failed',
        summary: `Worker failed: ${errorMessage}`,
        important_lines: [`[ERROR] ${errorMessage}`],
        cost: 0,
        duration_ms: duration,
        error: errorMessage,
      };
    }
  }

  /**
   * 构建任务描述
   */
  private buildTaskDescription(task: WorkerTask): string {
    const lines = [
      `# Task Assignment`,
      ``,
      `**Role:** ${task.roleId}`,
      `**Task ID:** ${task.taskId}`,
      ``,
      `## Objective`,
      task.description,
      ``,
    ];

    if (task.context) {
      lines.push(
        `## Context`,
        task.context,
        ``,
      );
    }

    lines.push(
      `## Instructions`,
      `- Complete the assigned task`,
      `- Return a concise summary of what you accomplished`,
      `- Include any errors or blockers encountered`,
      `- Do not attempt to contact users or send external messages`,
      ``,
      `## Output Format`,
      `Provide your final answer in this format:`,
      ``,
      `**Status:** [completed/failed]`,
      `**Summary:** [brief description]`,
      `**Details:** [key points]`,
      `**Errors:** [if any]`,
    );

    return lines.join('\n');
  }

  /**
   * 更新统计
   */
  private updateStats(status: string, duration: number, cost: number): void {
    if (status === 'completed') {
      this.stats.completedTasks++;
    }
    this.stats.totalCost += cost;
    
    // 更新平均耗时
    const total = this.stats.completedTasks + this.stats.failedTasks;
    this.stats.avgDurationMs = Math.round(
      (this.stats.avgDurationMs * (total - 1) + duration) / total
    );
  }

  /**
   * 获取统计信息
   */
  getStats(): WorkerPoolStats {
    return { ...this.stats };
  }

  /**
   * 重置统计
   */
  resetStats(): void {
    this.stats = {
      totalTasks: 0,
      completedTasks: 0,
      failedTasks: 0,
      avgDurationMs: 0,
      totalCost: 0,
    };
  }
}

// 单例导出
export const workerPool = new WorkerPool();
