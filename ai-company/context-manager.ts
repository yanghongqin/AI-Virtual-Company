/**
 * AI Company V1 - 上下文管理器
 * 
 * 职责：
 * 1. 主动管理任务上下文，区分活跃/归档/摘要
 * 2. 压缩任务历史（保留最近 N 轮，更早内容摘要化）
 * 3. 归档详细过程到文件，不长期挂上下文
 * 4. 提供上下文查询接口
 */

import * as fs from 'fs';
import * as path from 'path';
import { eventLog, type TaskEvent } from './event-log';

export interface ContextState {
  /** 任务 ID */
  taskId: string;
  /** 活跃上下文轮数 */
  activeRounds: number;
  /** 摘要上下文 */
  summarized: string;
  /** 是否已归档 */
  archived: boolean;
  /** 归档路径 */
  archivePath?: string;
  /** 归档时间 */
  archivedAt?: Date;
}

export interface CompressOptions {
  /** 保留最近 N 轮原文，默认 10 */
  keepRecentRounds?: number;
  /** 是否归档详细内容，默认 true */
  archiveDetails?: boolean;
  /** 自定义摘要生成函数 */
  customSummary?: (events: TaskEvent[]) => string;
}

export interface ArchivedContext {
  taskId: string;
  summary: string;
  eventCount: number;
  archivePath: string;
  archivedAt: Date;
}

const DEFAULT_KEEP_ROUNDS = 10;
const ARCHIVE_DIR = path.join(process.cwd(), '.ai-company', 'context-archives');

export class ContextManager {
  private state = new Map<string, ContextState>();
  private archiveDir = ARCHIVE_DIR;

  constructor() {
    // 确保归档目录存在
    if (!fs.existsSync(this.archiveDir)) {
      fs.mkdirSync(this.archiveDir, { recursive: true });
    }
  }

  /**
   * 压缩任务上下文
   * 
   * @param taskId 任务 ID
   * @param options 压缩选项
   */
  async compressContext(taskId: string, options: CompressOptions = {}): Promise<void> {
    const keepRounds = options.keepRecentRounds ?? DEFAULT_KEEP_ROUNDS;
    
    // 获取任务相关事件
    const events = eventLog.getTaskEvents(taskId);
    
    if (events.length === 0) {
      return; // 无事件可压缩
    }

    // 分离活跃事件和归档事件
    const recentEvents = events.slice(-keepRounds);
    const oldEvents = events.slice(0, -keepRounds);

    // 生成摘要
    let summary: string;
    if (options.customSummary) {
      summary = options.customSummary(oldEvents);
    } else {
      summary = this.generateSummary(oldEvents, taskId);
    }

    // 归档详细内容（如果启用）
    let archivePath: string | undefined;
    if (options.archiveDetails && oldEvents.length > 0) {
      archivePath = this.archiveEvents(taskId, oldEvents);
    }

    // 更新状态
    const state: ContextState = {
      taskId,
      activeRounds: recentEvents.length,
      summarized: summary,
      archived: !!archivePath,
      archivePath,
      archivedAt: archivePath ? new Date() : undefined,
    };
    this.state.set(taskId, state);

    // 发出上下文压缩事件
    eventLog.emitContextCompressed(taskId, {
      originalCount: events.length,
      activeCount: recentEvents.length,
      archivedCount: oldEvents.length,
      archivePath,
    });
  }

  /**
   * 获取活跃上下文（最近 N 轮）
   * 
   * @param taskId 任务 ID
   * @param limit 限制轮数
   * @returns 活跃事件列表
   */
  getActiveContext(taskId: string, limit: number = DEFAULT_KEEP_ROUNDS): TaskEvent[] {
    const events = eventLog.getTaskEvents(taskId);
    return events.slice(-limit);
  }

  /**
   * 获取摘要上下文
   * 
   * @param taskId 任务 ID
   * @returns 摘要文本
   */
  getSummarizedContext(taskId: string): string {
    const state = this.state.get(taskId);
    return state?.summarized || '';
  }

  /**
   * 获取完整上下文（活跃 + 摘要）
   * 
   * @param taskId 任务 ID
   * @returns 合并后的上下文
   */
  getFullContext(taskId: string): string {
    const state = this.state.get(taskId);
    const activeEvents = this.getActiveContext(taskId);
    
    const activeText = activeEvents
      .map(e => `[${e.type}] ${e.summary || e.details}`)
      .join('\n');

    if (state?.summarized) {
      return `=== Summary ===\n${state.summarized}\n\n=== Recent Activity ===\n${activeText}`;
    }
    
    return activeText;
  }

  /**
   * 归档任务上下文到文件
   * 
   * @param taskId 任务 ID
   * @returns 归档路径
   */
  archiveContext(taskId: string): string {
    const events = eventLog.getTaskEvents(taskId);
    const archivePath = this.archiveEvents(taskId, events);
    
    // 更新状态
    const state = this.state.get(taskId) || {
      taskId,
      activeRounds: 0,
      summarized: '',
      archived: true,
    };
    state.archived = true;
    state.archivePath = archivePath;
    state.archivedAt = new Date();
    this.state.set(taskId, state);

    return archivePath;
  }

  /**
   * 获取归档上下文
   * 
   * @param taskId 任务 ID
   * @returns 归档信息
   */
  getArchivedContext(taskId: string): ArchivedContext | null {
    const state = this.state.get(taskId);
    if (!state?.archived || !state.archivePath) {
      return null;
    }

    return {
      taskId,
      summary: state.summarized,
      eventCount: eventLog.getTaskEvents(taskId).length,
      archivePath: state.archivePath,
      archivedAt: state.archivedAt!,
    };
  }

  /**
   * 清理任务上下文（从内存中移除）
   * 
   * @param taskId 任务 ID
   */
  cleanup(taskId: string): void {
    this.state.delete(taskId);
  }

  /**
   * 生成摘要
   */
  private generateSummary(events: TaskEvent[], taskId: string): string {
    if (events.length === 0) {
      return '';
    }

    const lines: string[] = [
      `Task: ${taskId}`,
      `Total Events: ${events.length}`,
      '',
      '--- Timeline ---',
    ];

    // 按类型分组统计
    const byType = new Map<string, number>();
    for (const event of events) {
      byType.set(event.type, (byType.get(event.type) || 0) + 1);
    }

    for (const [type, count] of byType) {
      lines.push(`  ${type}: ${count}`);
    }

    lines.push('');
    lines.push('--- Key Events ---');

    // 提取关键事件（创建、分发、完成、失败、验证）
    const keyTypes = ['task_created', 'task_dispatched', 'task_completed', 'task_failed', 'validation_completed'];
    const keyEvents = events.filter(e => keyTypes.includes(e.type));

    for (const event of keyEvents.slice(0, 20)) {
      const timestamp = event.timestamp?.toISOString().slice(11, 19) || '??';
      lines.push(`  [${timestamp}] ${event.type}: ${event.summary || 'no details'}`);
    }

    if (keyEvents.length > 20) {
      lines.push(`  ... and ${keyEvents.length - 20} more events`);
    }

    return lines.join('\n');
  }

  /**
   * 归档事件到文件
   */
  private archiveEvents(taskId: string, events: TaskEvent[]): string {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `context-${taskId}-${timestamp}.json`;
    const filePath = path.join(this.archiveDir, filename);

    const content = JSON.stringify({
      taskId,
      archivedAt: new Date().toISOString(),
      eventCount: events.length,
      events: events.map(e => ({
        ...e,
        // 移除可能过大的字段
        raw_output: undefined,
        full_details: undefined,
      })),
    }, null, 2);

    fs.writeFileSync(filePath, content, 'utf-8');
    return filePath;
  }

  /**
   * 获取所有归档上下文
   */
  listArchivedContexts(): ArchivedContext[] {
    const archived: ArchivedContext[] = [];
    
    for (const [taskId, state] of this.state) {
      if (state.archived && state.archivePath) {
        archived.push({
          taskId,
          summary: state.summarized,
          eventCount: eventLog.getTaskEvents(taskId).length,
          archivePath: state.archivePath,
          archivedAt: state.archivedAt!,
        });
      }
    }

    return archived;
  }
}

// 单例导出
export const contextManager = new ContextManager();
