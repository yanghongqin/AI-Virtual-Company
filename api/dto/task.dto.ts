/**
 * 任务 DTO 类型
 */

// 任务创建请求
export interface TaskCreateRequest {
  title?: string;
  input: string;
  taskType?: string;
  priority?: 'low' | 'medium' | 'high' | 'very_high';
  requireArchive?: boolean;
  requireMultiAgent?: boolean;
}

// 任务摘要（列表项）
export interface TaskSummaryDto {
  id: string;
  title: string;
  taskType: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  currentStage?: string;
  currentAgent?: string;
  createdAt: number;
  updatedAt: number;
  durationMs?: number;
  archived: boolean;
}

// 任务详情
export interface TaskDetailDto extends TaskSummaryDto {
  input: string;
  executionSummary?: string;
  finalResult?: string;
  participatingAgents: string[];
  archiveInfo?: {
    archivedAt: number;
    archivePath: string;
  };
  failureInfo?: {
    reason: string;
    timestamp: number;
  };
}

// 任务事件
export interface TaskEventDto {
  eventId: string;
  taskId: string;
  eventType: TaskEventType;
  timestamp: number;
  actor?: string;
  summary: string;
  payload?: any;
}

// 事件类型枚举
export type TaskEventType =
  | 'task_created'
  | 'task_routed'
  | 'agent_assigned'
  | 'subtask_started'
  | 'subtask_completed'
  | 'validation_started'
  | 'validation_completed'
  | 'review_required'
  | 'task_failed'
  | 'task_completed'
  | 'task_archived';