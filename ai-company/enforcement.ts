/**
 * AI 虚拟公司 - 执法部（治理模块）
 * 负责错误记录、限制应用、直报老板
 * 治理结果接回 selector / orchestrator
 */

import { callGateway } from '../src/gateway/call.js';
import { ViolationType, ViolationSeverity, Violation } from './types.js';
import { agentRegistry, agentPolicy } from './agent-management.js';
import { emitRestrictionApplied, emitReviewRequired, emitViolationRecorded } from './event-log.js';
import { performanceTracker } from './performance-tracker.js';

// 错误计数器
const errorCounts: Map<string, number> = new Map();
const timeoutCounts: Map<string, number> = new Map();

// 违规历史
const violationHistory: Map<string, Violation[]> = new Map();

// 追责阈值配置
const ENFORCEMENT_THRESHOLDS = {
  consecutive_errors: {
    warning: 2,
    restriction: 3,
    disable: 5,
  },
  timeout: {
    warning: 2,
    restriction: 3,
  },
};

/**
 * 执法部
 */
export class EnforcementDepartment {
  private sessionKey: string;

  constructor(sessionKey: string = 'main') {
    this.sessionKey = sessionKey;
  }

  /**
   * 记录 Agent 错误
   */
  recordError(
    agentId: string,
    agentName: string,
    details: string,
    taskId?: string
  ): void {
    const count = (errorCounts.get(agentId) || 0) + 1;
    errorCounts.set(agentId, count);

    console.log(`执法部记录: ${agentName} 出错 ${count} 次`);

    // 更新绩效
    try {
      performanceTracker.recordTaskFailure(agentId, taskId || 'unknown', 'content_error');
    } catch {}

    // 检查是否触发治理
    this.checkAndEnforce(agentId, agentName, 'consecutive_errors', count, details, taskId);
  }

  /**
   * 记录 Agent 超时
   */
  recordTimeout(agentId: string, agentName: string, taskId?: string): void {
    const count = (timeoutCounts.get(agentId) || 0) + 1;
    timeoutCounts.set(agentId, count);

    console.log(`执法部记录: ${agentName} 超时 ${count} 次`);

    // 更新绩效
    try {
      performanceTracker.recordTaskFailure(agentId, taskId || 'unknown', 'timeout');
    } catch {}

    // 检查是否触发治理
    this.checkAndEnforce(agentId, agentName, 'timeout', count, '任务超时', taskId);
  }

  /**
   * 检查并执行治理
   */
  private checkAndEnforce(
    agentId: string,
    agentName: string,
    type: 'consecutive_errors' | 'timeout',
    count: number,
    details: string,
    taskId?: string
  ): void {
    const thresholds = ENFORCEMENT_THRESHOLDS[type];

    // 达到警告阈值
    if (count >= thresholds.warning) {
      this.reportToSean(
        `⚠️ ${agentName} ${type === 'consecutive_errors' ? '连续出错' : '超时'} ${count} 次`,
        `${type}_warning`,
        {
          agentName,
          details,
          suggestion: '建议关注该 Agent 的表现',
        }
      );
    }

    // 达到限制阈值
    if (count >= thresholds.restriction) {
      // 应用限制
      const restriction = type === 'consecutive_errors' ? 'error_restriction' : 'timeout_restriction';
      agentPolicy.applyRestriction(agentId, restriction);

      // 记录事件
      if (taskId) {
        emitRestrictionApplied(taskId, agentId, restriction, details);
      }

      // 通知 Sean
      this.reportToSean(
        `🚨 ${agentName} 已触发限制策略`,
        `${type}_restriction`,
        {
          agentName,
          details,
          suggestion: '建议对该 Agent 进行训练或约束',
        }
      );

      // 重置计数器
      if (type === 'consecutive_errors') {
        errorCounts.set(agentId, 0);
      } else {
        timeoutCounts.set(agentId, 0);
      }
    }

    // 达到禁用阈值
    if (type === 'consecutive_errors') {
      const disableThreshold = ENFORCEMENT_THRESHOLDS.consecutive_errors.disable;
      if (count >= disableThreshold) {
        agentRegistry.updateStatus(agentId, 'disabled');

        // 标记需要审核
        if (taskId) {
          emitReviewRequired(taskId, `${agentName} 连续错误 ${count} 次，已禁用`, agentId);
        }

        // 直报 Sean
        this.reportToSean(
          `🔴 ${agentName} 已被禁用`,
          `${type}_disabled`,
          {
            agentName,
            details,
            suggestion: '该 Agent 已被禁用，需要人工审核是否恢复或替换',
          }
        );

        // 重置计数器
        errorCounts.set(agentId, 0);
      }
    }
  }

  /**
   * 直报给 Sean
   */
  private async reportToSean(
    message: string,
    type: string,
    details?: {
      agentName?: string;
      taskIds?: string[];
      details?: string;
      suggestion?: string;
    }
  ): Promise<void> {
    console.log(`执法部直报: [${type}] ${message}`);

    let fullMessage = `⚖️ 执法部直报:\n${message}`;

    if (details) {
      if (details.agentName) {
        fullMessage += `\n\n📊 Agent: ${details.agentName}`;
      }
      if (details.details) {
        fullMessage += `\n详情: ${details.details}`;
      }
      if (details.suggestion) {
        fullMessage += `\n\n💡 建议: ${details.suggestion}`;
      }
    }

    // 发送消息到 Sean 的会话
    try {
      await callGateway({
        method: 'sessions.send',
        params: {
          sessionKey: this.sessionKey,
          message: fullMessage,
        },
        timeoutMs: 5000,
      });
    } catch (error) {
      console.error('执法部直报失败:', error);
    }
  }

  /**
   * 获取 Agent 错误统计
   */
  getAgentStats(agentId: string): { errors: number; timeouts: number } {
    return {
      errors: errorCounts.get(agentId) || 0,
      timeouts: timeoutCounts.get(agentId) || 0,
    };
  }

  /**
   * 重置 Agent 记录
   */
  resetAgent(agentId: string): void {
    errorCounts.delete(agentId);
    timeoutCounts.delete(agentId);
    agentPolicy.clearRestriction(agentId);
  }

  /**
   * 检查预算使用
   */
  checkBudget(usedPercent: number): void {
    if (usedPercent >= 80) {
      this.reportToSean(
        `💰 预算使用已达 ${usedPercent}%`,
        'budget_warning',
        { suggestion: '请注意控制成本' }
      );
    }
    if (usedPercent >= 100) {
      this.reportToSean(
        `🚨 预算已用完！停止派发新任务`,
        'budget_exceeded',
        { suggestion: '请增加预算或停止新任务' }
      );
    }
  }

  /**
   * Agent 是否可派发
   */
  canAssign(agentId: string): boolean {
    return agentPolicy.canAssign(agentId);
  }

  /**
   * Agent 是否需要审核
   */
  needsReview(agentId: string): boolean {
    return agentPolicy.needsReview(agentId);
  }

  /**
   * 记录违规行为
   */
  recordViolation(
    agentId: string, 
    type: ViolationType, 
    details: string,
    taskId?: string
  ): void {
    const violation: Violation = {
      id: `violation_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      agent_id: agentId,
      type,
      severity: this.getViolationSeverity(type),
      timestamp: new Date(),
      task_id: taskId,
      details,
      penalty_applied: '', // 实际处罚将在后续逻辑中确定
    };

    // 添加到违规历史
    if (!violationHistory.has(agentId)) {
      violationHistory.set(agentId, []);
    }
    const agentViolations = violationHistory.get(agentId)!;
    agentViolations.push(violation);

    console.log(`执法部记录违规: ${agentId} - ${type}`);

    // 如果有任务ID，也记录事件
    if (taskId) {
      emitViolationRecorded(taskId, agentId, type);
    }

    // 检查是否需要采取进一步行动
    this.checkViolationThresholds(agentId, type);
  }

  /**
   * 获取违规历史
   */
  getViolationHistory(agentId: string): Violation[] {
    return violationHistory.get(agentId) || [];
  }

  /**
   * 获取违规严重程度
   */
  private getViolationSeverity(type: ViolationType): ViolationSeverity {
    switch (type) {
      case 'timeout':
        return 'minor';
      case 'format_error':
        return 'moderate';
      case 'content_error':
        return 'moderate';
      case 'budget_breach':
        return 'severe';
      default:
        return 'moderate';
    }
  }

  /**
   * 检查违规阈值
   */
  private checkViolationThresholds(agentId: string, type: ViolationType): void {
    const violations = this.getViolationHistory(agentId);
    const recentViolations = violations.filter(v => 
      v.type === type && 
      this.isWithinTimeframe(v.timestamp, 24 * 60 * 60 * 1000) // 24小时内
    );

    // 根据不同类型设置不同的阈值
    let threshold = 0;
    let penalty: string = '';

    switch (type) {
      case 'timeout':
        threshold = 3;
        penalty = 'timeout_restriction';
        break;
      case 'format_error':
        threshold = 2;
        penalty = 'format_restriction';
        break;
      case 'content_error':
        threshold = 2;
        penalty = 'content_review_required';
        break;
      case 'budget_breach':
        threshold = 1;
        penalty = 'budget_disabled';
        break;
      default:
        threshold = 3;
        penalty = 'general_restriction';
    }

    if (recentViolations.length >= threshold) {
      // 应用限制
      agentPolicy.applyRestriction(agentId, penalty);

      // 通知 Sean
      this.reportToSean(
        `🚨 ${agentId} 违规次数过多 (${type})`,
        'violation_threshold_exceeded',
        {
          agentName: agentId,
          details: `${type} 类型违规在24小时内达到 ${recentViolations.length} 次`,
          suggestion: `已对 ${agentId} 应用 ${penalty} 限制`
        }
      );
    }
  }

  /**
   * 检查时间范围
   */
  private isWithinTimeframe(date: Date, timeframeMs: number): boolean {
    const now = new Date();
    const diff = now.getTime() - new Date(date).getTime();
    return diff <= timeframeMs;
  }
}

// 导出单例
export const enforcementDepartment = new EnforcementDepartment('main');