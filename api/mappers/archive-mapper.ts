/**
 * 档案数据映射器
 * 将档案室存储格式转换为 DTO 格式
 */

import { ArchiveSummary, ArchiveDetail, Event } from '../dto/archive.dto';

/**
 * 档案室存储格式（原始 JSON 结构）
 */
interface RawArchive {
  task_id: string;
  from: string;
  dispatcher: string;
  description: string;
  assignees: Array<{
    role: string;
    model: string;
    subtask?: string;
  }>;
  status: string;
  created_at: string;
  completed_at: string;
  result: string;
  performance?: Record<string, any>;
  issues?: Array<{
    model: string;
    type: string;
    severity: string;
    description: string;
    impact: string;
  }>;
  cost_usd?: number;
  notes?: string;
}

/**
 * 将原始档案数据转换为摘要 DTO
 */
export function toArchiveSummary(raw: RawArchive): ArchiveSummary {
  const archivedAt = new Date(raw.completed_at).getTime();
  
  // 提取参与者列表
  const participants = raw.assignees.map(a => `${a.role}(${a.model})`);
  if (raw.from && !participants.includes(raw.from)) {
    participants.unshift(raw.from);
  }

  // 生成结果预览（截取前 100 字符）
  const resultPreview = raw.result?.substring(0, 100) || '';

  return {
    id: raw.task_id,
    taskId: raw.task_id,
    title: raw.description?.substring(0, 50) || '未命名任务',
    taskType: inferTaskType(raw),
    archivedAt,
    summary: generateSummary(raw),
    resultPreview,
    participants,
    status: raw.status,
  };
}

/**
 * 将原始档案数据转换为详情 DTO
 */
export function toArchiveDetail(raw: RawArchive): ArchiveDetail {
  const summary = toArchiveSummary(raw);

  // 构建关键事件列表
  const keyEvents: Event[] = buildKeyEvents(raw);

  return {
    ...summary,
    originalTask: raw.description || '',
    executionSummary: generateExecutionSummary(raw),
    finalResult: raw.result || '',
    keyEvents,
    archiveFilePath: '',
  };
}

/**
 * 推断任务类型
 */
function inferTaskType(raw: RawArchive): string {
  if (raw.assignees.some(a => a.role === '程序员')) {
    return 'development';
  }
  if (raw.assignees.some(a => a.role === '测试员')) {
    return 'testing';
  }
  if (raw.assignees.some(a => a.role === '分析师')) {
    return 'analysis';
  }
  if (raw.assignees.some(a => a.role === '研究员')) {
    return 'research';
  }
  return 'general';
}

/**
 * 生成任务摘要
 */
function generateSummary(raw: RawArchive): string {
  const parts: string[] = [];
  
  if (raw.dispatcher) {
    parts.push(`调度：${raw.dispatcher}`);
  }
  
  const roleCount = raw.assignees.length;
  parts.push(`参与：${roleCount} 个角色`);
  
  if (raw.issues && raw.issues.length > 0) {
    parts.push(`问题：${raw.issues.length} 个`);
  }
  
  if (raw.cost_usd) {
    parts.push(`成本：$${raw.cost_usd.toFixed(2)}`);
  }
  
  return parts.join(' | ');
}

/**
 * 生成执行摘要
 */
function generateExecutionSummary(raw: RawArchive): string {
  const perfEntries = raw.performance ? Object.entries(raw.performance) : [];
  const summaries: string[] = [];
  
  for (const [model, perf] of perfEntries) {
    const status = (perf as any).status || 'unknown';
    const latency = (perf as any).latency_seconds || (perf as any).latency || 0;
    summaries.push(`${model}: ${status} (${formatDuration(latency)})`);
  }
  
  return summaries.join('; ') || '无性能数据';
}

/**
 * 构建关键事件列表
 */
function buildKeyEvents(raw: RawArchive): Event[] {
  const events: Event[] = [];
  
  // 任务创建事件
  events.push({
    timestamp: new Date(raw.created_at).getTime(),
    type: 'task_created',
    description: `任务创建，调度器：${raw.dispatcher || '未知'}`,
    data: { from: raw.from },
  });
  
  // 分配事件
  for (const assignee of raw.assignees) {
    events.push({
      timestamp: new Date(raw.created_at).getTime(),
      type: 'task_assigned',
      description: `分配给 ${assignee.role} (${assignee.model})`,
      data: { role: assignee.role, model: assignee.model },
    });
  }
  
  // 问题事件
  if (raw.issues) {
    for (const issue of raw.issues) {
      events.push({
        timestamp: new Date(raw.completed_at).getTime(),
        type: 'issue_detected',
        description: issue.description,
        data: { model: issue.model, type: issue.type, severity: issue.severity },
      });
    }
  }
  
  // 任务完成事件
  events.push({
    timestamp: new Date(raw.completed_at).getTime(),
    type: 'task_completed',
    description: `任务完成，状态：${raw.status}`,
    data: { result: raw.result },
  });
  
  // 按时间排序
  return events.sort((a, b) => a.timestamp - b.timestamp);
}

/**
 * 格式化时长（秒转为可读格式）
 */
function formatDuration(seconds: number): string {
  if (seconds < 60) {
    return `${Math.round(seconds)}秒`;
  }
  if (seconds < 3600) {
    return `${Math.round(seconds / 60)}分钟`;
  }
  return `${(seconds / 3600).toFixed(1)}小时`;
}
