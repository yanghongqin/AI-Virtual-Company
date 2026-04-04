/**
 * AI 虚拟公司 - 群聊广播器
 * 用于广播多 Agent 协作消息到实际会话
 * 
 * V1 收口版：真实调用 sessions_send
 */

import { callGateway } from '../src/gateway/call';
import { Task } from './types';

export interface BroadcastMessage {
  type: 'task_start' | 'task_complete' | 'agent_update' | 'cost_update' | 'error';
  timestamp: Date;
  from: string;
  content: string;
  taskId?: string;
  metadata?: Record<string, any>;
}

export class Broadcaster {
  private sessionKey: string = 'main';
  private channel: string = 'feishu';
  private messageQueue: BroadcastMessage[] = [];
  private enabled: boolean = true;
  private static instance: Broadcaster;

  private constructor() {}

  static getInstance(): Broadcaster {
    if (!Broadcaster.instance) {
      Broadcaster.instance = new Broadcaster();
    }
    return Broadcaster.instance;
  }

  /**
   * 配置广播器
   */
  configure(options: { sessionKey?: string; channel?: string; enabled?: boolean }): void {
    if (options.sessionKey) this.sessionKey = options.sessionKey;
    if (options.channel) this.channel = options.channel;
    if (options.enabled !== undefined) this.enabled = options.enabled;
  }

  /**
   * 广播消息到会话
   */
  async broadcast(message: string, fromAgent: string): Promise<void> {
    if (!this.enabled) return;

    const broadcastMsg: BroadcastMessage = {
      type: 'agent_update',
      timestamp: new Date(),
      from: fromAgent,
      content: message,
    };

    this.messageQueue.push(broadcastMsg);
    await this.flushQueue();
  }

  /**
   * 广播任务开始
   */
  async broadcastTaskStart(task: Task): Promise<void> {
    if (!this.enabled) return;

    const message: BroadcastMessage = {
      type: 'task_start',
      timestamp: new Date(),
      from: '调度器',
      content: `📋 任务开始\n\n**任务 ID**: ${task.id}\n**描述**: ${task.description}\n**复杂度**: ${task.complexity}\n**执行角色**: ${task.required_roles.join(', ')}`,
      taskId: task.id,
      metadata: {
        complexity: task.complexity,
        assignees: task.required_roles,
      },
    };

    this.messageQueue.push(message);
    await this.flushQueue();
  }

  /**
   * 广播任务完成
   */
  async broadcastTaskComplete(task: Task, result: string): Promise<void> {
    if (!this.enabled) return;

    const preview = result.length > 300 ? result.substring(0, 300) + '...' : result;

    const message: BroadcastMessage = {
      type: 'task_complete',
      timestamp: new Date(),
      from: '调度器',
      content: `✅ 任务完成\n\n**任务 ID**: ${task.id}\n**描述**: ${task.description}\n**结果**:\n${preview}\n\n**成本**: $${task.actual_cost?.toFixed(4) || 0}`,
      taskId: task.id,
      metadata: {
        status: task.status,
        actual_cost: task.actual_cost,
      },
    };

    this.messageQueue.push(message);
    await this.flushQueue();
  }

  /**
   * 广播成本更新
   */
  async broadcastCostUpdate(cost: number, agent: string): Promise<void> {
    if (!this.enabled) return;

    const message: BroadcastMessage = {
      type: 'cost_update',
      timestamp: new Date(),
      from: '财务部',
      content: `💰 成本更新\n\n**Agent**: ${agent}\n**金额**: $${cost.toFixed(4)}`,
      metadata: { cost, agent },
    };

    this.messageQueue.push(message);
    await this.flushQueue();
  }

  /**
   * 广播错误
   */
  async broadcastError(error: string, context?: string): Promise<void> {
    if (!this.enabled) return;

    const message: BroadcastMessage = {
      type: 'error',
      timestamp: new Date(),
      from: '系统',
      content: `❌ 错误\n\n${error}${context ? `\n\n**上下文**: ${context}` : ''}`,
    };

    this.messageQueue.push(message);
    await this.flushQueue();
  }

  /**
   * 格式化消息
   */
  private formatMessage(msg: BroadcastMessage): string {
    const time = msg.timestamp.toLocaleTimeString('zh-CN', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const emoji = this.getEmoji(msg.type);
    const header = `${emoji} **${msg.from}** [${time}]`;

    return `${header}\n${msg.content}`;
  }

  /**
   * 获取消息类型对应的 emoji
   */
  private getEmoji(type: BroadcastMessage['type']): string {
    switch (type) {
      case 'task_start': return '🚀';
      case 'task_complete': return '✅';
      case 'agent_update': return '💬';
      case 'cost_update': return '💰';
      case 'error': return '❌';
      default: return '📢';
    }
  }

  /**
   * 刷新队列，发送消息到会话
   */
  private async flushQueue(): Promise<void> {
    if (this.messageQueue.length === 0 || !this.enabled) return;

    // 聚合消息
    const messages = this.messageQueue.map(m => this.formatMessage(m));
    const fullMessage = messages.join('\n\n---\n\n');

    // 清空队列
    this.messageQueue = [];

    // 发送到会话（真实调用）
    try {
      await callGateway({
        method: 'sessions.send',
        params: {
          sessionKey: this.sessionKey,
          message: fullMessage,
        },
        timeoutMs: 5000,
      });
      console.log(`📢 广播已发送 (${this.sessionKey})`);
    } catch (error) {
      console.error('📢 广播发送失败:', error);
      // 降级：输出到控制台
      console.log('📢 广播消息 (console fallback):\n', fullMessage);
    }
  }

  /**
   * 获取消息队列
   */
  getQueue(): BroadcastMessage[] {
    return [...this.messageQueue];
  }

  /**
   * 清空消息队列
   */
  clearQueue(): void {
    this.messageQueue = [];
  }

  /**
   * 启用广播
   */
  enable(): void {
    this.enabled = true;
  }

  /**
   * 禁用广播
   */
  disable(): void {
    this.enabled = false;
  }
}

// 导出单例
export const broadcaster = Broadcaster.getInstance();
