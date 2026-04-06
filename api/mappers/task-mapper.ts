/**
 * Mapper - 任务格式转换
 */

import { TaskSummaryDto, TaskDetailDto, TaskEventDto } from '../dto/task.dto';

// 内部任务格式转 DTO
export function toTaskSummary(internal: any): TaskSummaryDto {
  return {
    id: internal.id || '',
    title: internal.title || '',
    taskType: internal.type || 'general',
    status: mapStatus(internal.status),
    currentStage: internal.currentStage,
    currentAgent: internal.currentAgent,
    createdAt: internal.createdAt || Date.now(),
    updatedAt: internal.updatedAt || Date.now(),
    durationMs: internal.duration,
    archived: internal.archived || false,
  };
}

export function toTaskDetail(internal: any): TaskDetailDto {
  const summary = toTaskSummary(internal);
  return {
    ...summary,
    input: internal.input || '',
    executionSummary: internal.summary,
    finalResult: internal.result,
    participatingAgents: internal.participatingAgents || [],
    archiveInfo: internal.archiveInfo ? {
      archivedAt: internal.archiveInfo.archivedAt,
      archivePath: internal.archiveInfo.path,
    } : undefined,
    failureInfo: internal.error ? {
      reason: internal.error,
      timestamp: internal.updatedAt,
    } : undefined,
  };
}

export function toTaskEvent(internal: any): TaskEventDto {
  return {
    eventId: internal.id || `evt-${Date.now()}`,
    taskId: internal.taskId || '',
    eventType: mapEventType(internal.type),
    timestamp: internal.timestamp || Date.now(),
    actor: internal.agent,
    summary: internal.message || '',
    payload: internal.data,
  };
}

// 状态映射
function mapStatus(status: string): TaskSummaryDto['status'] {
  const statusMap: Record<string, TaskSummaryDto['status']> = {
    'pending': 'pending',
    'in_progress': 'running',
    'running': 'running',
    'completed': 'completed',
    'failed': 'failed',
    'success': 'completed',
    'error': 'failed',
  };
  return statusMap[status] || 'pending';
}

// 事件类型映射
function mapEventType(type: string): TaskEventDto['eventType'] {
  const typeMap: Record<string, TaskEventDto['eventType']> = {
    'created': 'task_created',
    'task_created': 'task_created',
    'routed': 'task_routed',
    'task_routed': 'task_routed',
    'assigned': 'agent_assigned',
    'agent_assigned': 'agent_assigned',
    'started': 'subtask_started',
    'subtask_started': 'subtask_started',
    'completed': 'subtask_completed',
    'subtask_completed': 'subtask_completed',
    'validation_started': 'validation_started',
    'validation_completed': 'validation_completed',
    'review': 'review_required',
    'failed': 'task_failed',
    'task_failed': 'task_failed',
    'task_completed': 'task_completed',
    'archived': 'task_archived',
    'task_archived': 'task_archived',
  };
  return typeMap[type] || 'task_created';
}