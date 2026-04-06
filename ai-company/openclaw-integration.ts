/**
 * AI 虚拟公司 - OpenClaw 集成层
 * 封装 OpenClaw 现有能力，供公司系统调用
 * 
 * V1 收口版：所有输出经过 output-limiter 限制，不直接返回原始内容
 */

import { callGateway } from '../src/gateway/call';
import { spawnSubagentDirect, SpawnSubagentParams, SpawnSubagentResult } from '../src/agents/subagent-spawn';
import { AgentConfig } from './types';
import { limitOutput, type OutputLimit } from './output-limiter';

/**
 * 执行上下文
 */
export interface ExecutionContext {
  sessionKey?: string;
  channel?: string;
}

/**
 * 限制后的 Agent 执行结果
 */
export interface LimitedAgentResult {
  success: boolean;
  /** 摘要（进主上下文） */
  summary?: string;
  /** 关键行 */
  important_lines?: string[];
  /** 是否被截断 */
  truncated?: boolean;
  /** 原始输出归档路径 */
  archive_path?: string;
  /** 错误信息 */
  error?: string;
}

/**
 * OpenClaw 集成工具
 */
export const OpenClawIntegration = {
  /**
   * 派发子 Agent 执行任务（输出经过 limitOutput 限制）
   */
  async spawnAgent(
    taskId: string,
    agentConfig: AgentConfig,
    task: string,
    context?: ExecutionContext
  ): Promise<LimitedAgentResult> {
    try {
      const actualModel = (agentConfig.model || '').trim();
      if (!actualModel) {
        return {
          success: false,
          error: `Agent ${agentConfig.id} 未配置 model，请先在 company.yaml 中配置`,
          summary: `Spawn skipped: agent ${agentConfig.id} missing model config`,
          important_lines: [`[CONFIG] Agent ${agentConfig.id} missing model config`],
        };
      }

      const result = await spawnSubagentDirect(
        {
          task,
          agentId: agentConfig.id,
          model: actualModel,
          mode: agentConfig.spawn_config?.mode || 'run',
          thinking: agentConfig.spawn_config?.thinking || 'medium',
        } as SpawnSubagentParams,
        {
          agentSessionKey: context?.sessionKey || 'main',
          agentChannel: context?.channel || 'feishu',
        }
      );

      if (result.status === 'accepted') {
        // 【核心变化】输出经过 limitOutput 限制
        const limited = limitOutput(result.note || 'Task accepted', {
          maxChars: 2000,
          maxLines: 100,
          keepImportant: true,
          archiveDir: '.ai-company/output-archives',
        });

        return {
          success: true,
          summary: limited.summary,
          important_lines: limited.important_lines,
          truncated: limited.truncated,
          archive_path: limited.archive_path,
        };
      } else {
        return {
          success: false,
          error: result.error,
          summary: `Spawn failed: ${result.error}`,
          important_lines: [`[ERROR] ${result.error}`],
        };
      }
    } catch (error) {
      const errorMessage = String(error);
      return {
        success: false,
        error: errorMessage,
        summary: `Exception: ${errorMessage}`,
        important_lines: [`[EXCEPTION] ${errorMessage}`],
      };
    }
  },

  /**
   * 发送消息到会话
   */
  async sendMessage(sessionKey: string, message: string): Promise<void> {
    await callGateway({
      method: 'sessions.send',
      params: { sessionKey, message },
      timeoutMs: 5000,
    });
  },

  /**
   * 获取会话历史
   */
  async getSessionHistory(sessionKey: string, limit: number = 10): Promise<any[]> {
    const result = await callGateway({
      method: 'sessions.history',
      params: { sessionKey, limit },
      timeoutMs: 5000,
    });

    return result?.messages || [];
  },

  /**
   * 检查 Gateway 状态
   */
  async checkGatewayStatus(): Promise<{ running: boolean; version?: string }> {
    try {
      const result = await callGateway({
        method: 'status',
        params: {},
        timeoutMs: 3000,
      });

      return { running: true, version: result?.version };
    } catch {
      return { running: false };
    }
  },

  /**
   * 列出可用的 Agent
   */
  async listAgents(): Promise<string[]> {
    const result = await callGateway({
      method: 'agents.list',
      params: {},
      timeoutMs: 5000,
    });

    return result?.agents || [];
  },
};

export default OpenClawIntegration;
