/**
 * AI 虚拟公司 - 事件日志系统
 * 记录所有任务生命周期事件，支持绩效和治理模块复用
 */

import * as fs from 'fs';
import * as path from 'path';
import { Event, EventType } from './types.js';

// 事件日志路径
const EVENT_LOG_DIR = path.join(__dirname, '档案室', 'events');
const EVENT_LOG_FILE = path.join(EVENT_LOG_DIR, 'events.jsonl');

// 确保目录存在
function ensureDir(): void {
  if (!fs.existsSync(EVENT_LOG_DIR)) {
    fs.mkdirSync(EVENT_LOG_DIR, { recursive: true });
  }
}

// 生成事件ID
function generateEventId(): string {
  return `evt_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

/**
 * 记录事件
 */
export function logEvent(event: Omit<Event, 'event_id' | 'timestamp'>): Event {
  ensureDir();

  const fullEvent: Event = {
    event_id: generateEventId(),
    task_id: event.task_id,
    event_type: event.event_type,
    timestamp: new Date(),
    actor: event.actor,
    payload: event.payload || {},
  };

  // 写入 JSONL (每行一个 JSON)
  const line = JSON.stringify(fullEvent) + '\n';
  fs.appendFileSync(EVENT_LOG_FILE, line, 'utf-8');

  return fullEvent;
}

/**
 * 创建任务事件
 */
export function emitTaskCreated(taskId: string, description: string, boss: string): Event {
  return logEvent({
    task_id: taskId,
    event_type: 'task_created',
    actor: boss,
    payload: { description },
  });
}

/**
 * 任务分类事件
 */
export function emitTaskClassified(
  taskId: string,
  taskType: string,
  complexity: string,
  riskLevel: string
): Event {
  return logEvent({
    task_id: taskId,
    event_type: 'task_classified',
    actor: 'orchestrator',
    payload: { task_type: taskType, complexity, risk_level: riskLevel },
  });
}

/**
 * 任务派发事件
 */
export function emitTaskDispatched(taskId: string, agents: string[]): Event {
  return logEvent({
    task_id: taskId,
    event_type: 'task_dispatched',
    actor: 'orchestrator',
    payload: { agents },
  });
}

/**
 * 子任务开始事件
 */
export function emitSubtaskStarted(taskId: string, agentId: string, subtaskId: string): Event {
  return logEvent({
    task_id: taskId,
    event_type: 'subtask_started',
    actor: agentId,
    payload: { subtask_id: subtaskId },
  });
}

/**
 * 子任务完成事件
 */
export function emitSubtaskCompleted(
  taskId: string,
  agentId: string,
  subtaskId: string,
  success: boolean,
  cost: number
): Event {
  return logEvent({
    task_id: taskId,
    event_type: 'subtask_completed',
    actor: agentId,
    payload: { subtask_id: subtaskId, success, cost },
  });
}

/**
 * 任务失败事件
 */
export function emitTaskFailed(taskId: string, agentId: string, error: string): Event {
  return logEvent({
    task_id: taskId,
    event_type: 'task_failed',
    actor: agentId,
    payload: { error },
  });
}

/**
 * 任务完成事件
 */
export function emitTaskCompleted(taskId: string, result: string, totalCost: number): Event {
  return logEvent({
    task_id: taskId,
    event_type: 'task_completed',
    actor: 'orchestrator',
    payload: { result, total_cost: totalCost },
  });
}

/**
 * 需要审核事件
 */
export function emitReviewRequired(taskId: string, reason: string, agentId?: string): Event {
  return logEvent({
    task_id: taskId,
    event_type: 'task_review_required',
    actor: agentId || 'governance',
    payload: { reason },
  });
}

/**
 * 限制应用事件
 */
export function emitRestrictionApplied(
  taskId: string,
  agentId: string,
  restrictionType: string,
  reason: string
): Event {
  return logEvent({
    task_id: taskId,
    event_type: 'restriction_applied',
    actor: 'governance',
    payload: { agent_id: agentId, restriction_type: restrictionType, reason },
  });
}

/**
 * 绩效更新事件
 */
export function emitPerformanceUpdated(
  taskId: string,
  agentId: string,
  performanceData: Record<string, any>
): Event {
  return logEvent({
    task_id: taskId,
    event_type: 'performance_updated',
    actor: 'performance_tracker',
    payload: { agent_id: agentId, ...performanceData },
  });
}

/**
 * 任务归档事件
 */
export function emitTaskArchived(taskId: string, archivePath: string): Event {
  return logEvent({
    task_id: taskId,
    event_type: 'task_archived',
    actor: 'orchestrator',
    payload: { archive_path: archivePath },
  });
}

/**
 * 任务开始事件
 */
export function emitTaskStarted(taskId: string, agentId: string): Event {
  return logEvent({
    task_id: taskId,
    event_type: 'task_started',
    actor: agentId,
    payload: { agent_id: agentId },
  });
}

/**
 * 预算警告事件
 */
export function emitBudgetWarning(taskId: string, usedPercent: number): Event {
  return logEvent({
    task_id: taskId,
    event_type: 'budget_warning',
    actor: 'governance',
    payload: { used_percent: usedPercent },
  });
}

/**
 * 预算超出事件
 */
export function emitBudgetExceeded(taskId: string): Event {
  return logEvent({
    task_id: taskId,
    event_type: 'budget_exceeded',
    actor: 'governance',
    payload: {},
  });
}

/**
 * 违规记录事件
 */
export function emitViolationRecorded(
  taskId: string, 
  agentId: string, 
  violationType: string
): Event {
  return logEvent({
    task_id: taskId,
    event_type: 'violation_recorded',
    actor: 'governance',
    payload: { agent_id: agentId, violation_type: violationType },
  });
}

/**
 * Agent 分配事件
 */
export function emitAgentAssigned(taskId: string, agentId: string): Event {
  return logEvent({
    task_id: taskId,
    event_type: 'agent_assigned',
    actor: 'orchestrator',
    payload: { agent_id: agentId },
  });
}

/**
 * 读取任务的所有事件
 */
export function getTaskEvents(taskId: string): Event[] {
  ensureDir();

  if (!fs.existsSync(EVENT_LOG_FILE)) {
    return [];
  }

  const events: Event[] = [];
  const content = fs.readFileSync(EVENT_LOG_FILE, 'utf-8');
  const lines = content.split('\n').filter(line => line.trim());

  for (const line of lines) {
    try {
      const event = JSON.parse(line) as Event;
      if (event.task_id === taskId) {
        events.push(event);
      }
    } catch {
      // 跳过解析错误的行
    }
  }

  return events.sort((a, b) => 
    new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );
}

/**
 * 获取最近的 N 个事件
 */
export function getRecentEvents(limit: number = 100): Event[] {
  ensureDir();

  if (!fs.existsSync(EVENT_LOG_FILE)) {
    return [];
  }

  const events: Event[] = [];
  const content = fs.readFileSync(EVENT_LOG_FILE, 'utf-8');
  const lines = content.split('\n').filter(line => line.trim());

  for (const line of lines.slice(-limit)) {
    try {
      events.push(JSON.parse(line) as Event);
    } catch {
      // 跳过解析错误的行
    }
  }

  return events;
}

/**
 * 按类型获取事件
 */
export function getEventsByType(eventType: EventType, limit: number = 50): Event[] {
  ensureDir();

  if (!fs.existsSync(EVENT_LOG_FILE)) {
    return [];
  }

  const events: Event[] = [];
  const content = fs.readFileSync(EVENT_LOG_FILE, 'utf-8');
  const lines = content.split('\n').filter(line => line.trim());

  for (const line of lines) {
    try {
      const event = JSON.parse(line) as Event;
      if (event.event_type === eventType) {
        events.push(event);
        if (events.length >= limit) break;
      }
    } catch {
      // 跳过解析错误的行
    }
  }

  return events;
}

// ==================== V1 工程化新增事件 ====================

/**
 * Worker 执行开始事件
 */
export function emitWorkerStarted(taskId: string, roleId: string): Event {
  return logEvent({
    task_id: taskId,
    event_type: 'worker_started',
    actor: roleId,
    payload: { role_id: roleId },
  });
}

/**
 * Worker 执行完成事件
 */
export function emitWorkerCompleted(
  taskId: string,
  roleId: string,
  result: {
    status: string;
    summary: string;
    duration_ms: number;
    cost: number;
  }
): Event {
  return logEvent({
    task_id: taskId,
    event_type: 'worker_completed',
    actor: roleId,
    payload: { role_id: roleId, ...result },
  });
}

/**
 * Worker 执行失败事件
 */
export function emitWorkerFailed(taskId: string, roleId: string, error: string): Event {
  return logEvent({
    task_id: taskId,
    event_type: 'worker_failed',
    actor: roleId,
    payload: { role_id: roleId, error },
  });
}

/**
 * 验证完成事件
 */
export function emitValidationCompleted(
  taskId: string,
  result: {
    check_type: string;
    success: boolean;
    summary: string;
    key_failures: string[];
    duration_ms?: number;
  }
): Event {
  return logEvent({
    task_id: taskId,
    event_type: 'validation_completed',
    actor: 'validator',
    payload: result,
  });
}

/**
 * 上下文压缩事件
 */
export function emitContextCompressed(
  taskId: string,
  result: {
    originalCount: number;
    activeCount: number;
    archivedCount: number;
    archivePath?: string;
  }
): Event {
  return logEvent({
    task_id: taskId,
    event_type: 'context_compressed',
    actor: 'context_manager',
    payload: result,
  });
}

/**
 * 输出限制事件
 */
export function emitOutputLimited(
  taskId: string,
  result: {
    source: string;
    truncated: boolean;
    char_count: number;
    line_count: number;
    archive_path?: string;
  }
): Event {
  return logEvent({
    task_id: taskId,
    event_type: 'output_limited',
    actor: 'output_limiter',
    payload: result,
  });
}

export default {
  logEvent,
  emitTaskCreated,
  emitTaskClassified,
  emitTaskDispatched,
  emitTaskStarted,
  emitSubtaskStarted,
  emitSubtaskCompleted,
  emitTaskFailed,
  emitTaskCompleted,
  emitReviewRequired,
  emitRestrictionApplied,
  emitPerformanceUpdated,
  emitTaskArchived,
  emitBudgetWarning,
  emitBudgetExceeded,
  emitViolationRecorded,
  emitAgentAssigned,
  // V1 新增
  emitWorkerStarted,
  emitWorkerCompleted,
  emitWorkerFailed,
  emitValidationCompleted,
  emitContextCompressed,
  emitOutputLimited,
  getTaskEvents,
  getRecentEvents,
  getEventsByType,
};