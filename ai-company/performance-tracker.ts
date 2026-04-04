/**
 * AI 虚拟公司 - 绩效追踪模块
 * 每次任务结束后自动更新绩效，形成 agent 维度和 role×task_type 维度统计
 */

import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'js-yaml';
import { PerformanceRecord, TaskType } from './types.js';
import { agentRegistry } from './agent-management.js';
import { emitPerformanceUpdated } from './event-log.js';

// 档案路径
const ARCHIVE_PATH = path.join(__dirname, '档案室', 'performance');

// 绩效缓存
const performanceCache: Map<string, PerformanceRecord[]> = new Map();

/**
 * 确保目录存在
 */
function ensureDir(): void {
  if (!fs.existsSync(ARCHIVE_PATH)) {
    fs.mkdirSync(ARCHIVE_PATH, { recursive: true });
  }
}

/**
 * 绩效追踪器
 */
export class PerformanceTracker {
  /**
   * 记录任务完成
   */
  recordTaskComplete(
    agentId: string,
    taskId: string,
    cost: number,
    qualityScore: number = 1
  ): void {
    const record: PerformanceRecord = {
      agent_id: agentId,
      role: this.getAgentRole(agentId),
      task_id: taskId,
      task_type: this.inferTaskType(taskId),
      success: true,
      duration_ms: 0,
      retry_count: 0,
      review_required: false,
      estimated_cost: cost,
      actual_cost: cost,
      quality_score: qualityScore,
      timestamp: new Date(),
    };

    this.addRecord(agentId, record);
    this.updateAgentStats(agentId, true, qualityScore);

    // 记录事件
    emitPerformanceUpdated(taskId, agentId, {
      success: true,
      cost,
      quality_score: qualityScore,
    });
  }

  /**
   * 记录任务失败
   */
  recordTaskFailure(
    agentId: string,
    taskId: string,
    errorType: 'timeout' | 'format_error' | 'content_error'
  ): void {
    const record: PerformanceRecord = {
      agent_id: agentId,
      role: this.getAgentRole(agentId),
      task_id: taskId,
      task_type: this.inferTaskType(taskId),
      success: false,
      duration_ms: 0,
      retry_count: 0,
      review_required: errorType !== 'timeout',
      estimated_cost: 0,
      actual_cost: 0,
      quality_score: 0,
      timestamp: new Date(),
    };

    this.addRecord(agentId, record);
    this.updateAgentStats(agentId, false, 0);

    // 记录事件
    emitPerformanceUpdated(taskId, agentId, {
      success: false,
      error_type: errorType,
    });
  }

  /**
   * 添加记录到缓存和文件
   */
  private addRecord(agentId: string, record: PerformanceRecord): void {
    // 添加到缓存
    if (!performanceCache.has(agentId)) {
      performanceCache.set(agentId, []);
    }
    performanceCache.get(agentId)!.push(record);

    // 写入文件
    this.writeRecord(agentId, record);
  }

  /**
   * 写入绩效记录文件
   */
  private writeRecord(agentId: string, record: PerformanceRecord): void {
    ensureDir();

    const filePath = path.join(ARCHIVE_PATH, `${agentId}.jsonl`);
    const line = JSON.stringify(record) + '\n';
    fs.appendFileSync(filePath, line, 'utf-8');
  }

  /**
   * 更新 Agent 统计
   */
  private updateAgentStats(agentId: string, success: boolean, qualityScore: number): void {
    const agent = agentRegistry.get(agentId);
    if (!agent) return;

    agent.total_tasks++;
    if (success) {
      agent.success_count++;
    } else {
      agent.failure_count++;
    }

    // 更新平均质量分
    const total = agent.success_count + agent.failure_count;
    agent.avg_quality_score = 
      (agent.avg_quality_score * (total - 1) + qualityScore) / total;

    agentRegistry.register(agent);
  }

  /**
   * 获取 Agent 角色
   */
  private getAgentRole(agentId: string): string {
    const agent = agentRegistry.get(agentId);
    return agent?.role || agentId;
  }

  /**
   * 从任务 ID 推断任务类型
   */
  private inferTaskType(taskId: string): TaskType {
    // 简单推断
    if (taskId.includes('CODE') || taskId.includes('code')) return 'coding';
    if (taskId.includes('ANALYSIS') || taskId.includes('analysis')) return 'analysis';
    if (taskId.includes('RESEARCH') || taskId.includes('research')) return 'research';
    if (taskId.includes('TEST') || taskId.includes('test')) return 'testing';
    if (taskId.includes('FINANCE') || taskId.includes('finance')) return 'finance';
    return 'mixed';
  }

  /**
   * 获取 Agent 绩效汇总
   */
  getAgentSummary(agentId: string): {
    totalTasks: number;
    successCount: number;
    failureCount: number;
    successRate: number;
    avgQualityScore: number;
    totalCost: number;
  } {
    const records = performanceCache.get(agentId) || [];

    const totalTasks = records.length;
    const successCount = records.filter(r => r.success).length;
    const failureCount = records.filter(r => !r.success).length;
    const successRate = totalTasks > 0 ? successCount / totalTasks : 0;
    const avgQualityScore = records.length > 0
      ? records.reduce((sum, r) => sum + r.quality_score, 0) / records.length
      : 0;
    const totalCost = records.reduce((sum, r) => sum + r.actual_cost, 0);

    return {
      totalTasks,
      successCount,
      failureCount,
      successRate,
      avgQualityScore,
      totalCost,
    };
  }

  /**
   * 获取按 role × task_type 的聚合统计
   */
  getAggregatedStats(): Map<string, Map<TaskType, { count: number; successRate: number }>> {
    const result = new Map<string, Map<TaskType, { count: number; successRate: number }>>();

    for (const [agentId, records] of performanceCache.entries()) {
      const role = this.getAgentRole(agentId);

      if (!result.has(role)) {
        result.set(role, new Map());
      }

      const roleMap = result.get(role)!;

      for (const record of records) {
        const taskType = record.task_type;

        if (!roleMap.has(taskType)) {
          roleMap.set(taskType, { count: 0, successRate: 0 });
        }

        const stats = roleMap.get(taskType)!;
        stats.count++;

        // 重新计算成功率
        const typeRecords = records.filter(r => r.task_type === taskType);
        stats.successRate = typeRecords.filter(r => r.success).length / typeRecords.length;
      }
    }

    return result;
  }

  /**
   * 导出绩效报告
   */
  exportReport(): string {
    const report: any = {
      generated_at: new Date().toISOString(),
      agents: {},
      aggregated: {},
    };

    for (const agentId of performanceCache.keys()) {
      report.agents[agentId] = this.getAgentSummary(agentId);
    }

    const aggregated = this.getAggregatedStats();
    for (const [role, taskTypes] of aggregated.entries()) {
      report.aggregated[role] = {};
      for (const [taskType, stats] of taskTypes.entries()) {
        report.aggregated[role][taskType] = stats;
      }
    }

    return JSON.stringify(report, null, 2);
  }

  /**
   * 加载历史记录
   */
  loadHistory(agentId?: string): void {
    ensureDir();

    const files = agentId
      ? [`${agentId}.jsonl`]
      : fs.readdirSync(ARCHIVE_PATH).filter(f => f.endsWith('.jsonl'));

    for (const file of files) {
      const id = file.replace('.jsonl', '');
      const filePath = path.join(ARCHIVE_PATH, file);

      if (!fs.existsSync(filePath)) continue;

      const content = fs.readFileSync(filePath, 'utf-8');
      const lines = content.split('\n').filter(l => l.trim());

      const records: PerformanceRecord[] = [];
      for (const line of lines) {
        try {
          records.push(JSON.parse(line));
        } catch {}
      }

      performanceCache.set(id, records);
    }
  }
}

// 导出单例
export const performanceTracker = new PerformanceTracker();