/**
 * AI 虚拟公司 - 任务分类器与路由器
 * 负责任务分类、路由决策、复杂度评估
 */

import { 
  Task, 
  TaskType, 
  TaskComplexity, 
  TaskRiskLevel, 
  RoutingDecision 
} from './types';
import { loadCompanyConfig } from './load-company-config';

// 关键词映射
const TASK_TYPE_KEYWORDS: Record<TaskType, string[]> = {
  coding: ['代码', 'code', '实现', 'implement', '编程', '程序', 'bug', '修复', '功能', 'feature', 'api', '模块', 'module'],
  analysis: ['分析', 'analysis', '报告', 'report', '数据', 'data', '统计', 'statistics', '洞察', 'insight'],
  research: ['调研', 'research', '搜集', 'gather', '信息', 'information', '文献', 'literature', '趋势', 'trend'],
  testing: ['测试', 'test', '验证', 'verify', '质量', 'quality', '回归', 'regression', '用例', 'case'],
  finance: ['成本', 'cost', '预算', 'budget', '财务', 'finance', '费用', 'expense'],
  mixed: ['综合', 'multiple', '多个', '协作', 'collaboration'],
};

// 复杂度关键词
const COMPLEXITY_KEYWORDS = {
  high: ['复杂', 'complex', '架构', 'architecture', '设计', 'design', '算法', 'algorithm', '优化', 'optimization', '集成', 'integration'],
  medium: ['实现', 'implement', '功能', 'feature', '模块', 'module', '接口', 'interface'],
  low: ['简单', 'simple', '修复', 'fix', '调整', 'adjust', '更新', 'update', 'minor', '小'],
};

// 风险关键词
const RISK_KEYWORDS = {
  critical: ['关键', 'critical', '核心', 'core', '安全', 'security', '隐私', 'privacy'],
  high: ['重要', 'important', '影响', 'impact', '生产', 'production', '线上', 'online'],
  medium: ['中等', 'medium', '一般', 'normal', '普通', 'regular'],
  low: ['低风险', 'low risk', '测试', 'test', '实验', 'experiment'],
};

/**
 * 任务分类器
 */
export class TaskClassifier {
  /**
   * 分类任务类型
   */
  classifyType(description: string): TaskType {
    const lower = description.toLowerCase();
    const scores: Record<TaskType, number> = {
      coding: 0,
      analysis: 0,
      research: 0,
      testing: 0,
      finance: 0,
      mixed: 0,
    };

    for (const [type, keywords] of Object.entries(TASK_TYPE_KEYWORDS)) {
      for (const keyword of keywords) {
        if (lower.includes(keyword.toLowerCase())) {
          scores[type as TaskType]++;
        }
      }
    }

    // 找最高分
    let maxType: TaskType = 'mixed';
    let maxScore = 0;
    let tieCount = 0;

    for (const [type, score] of Object.entries(scores)) {
      if (score > maxScore) {
        maxScore = score;
        maxType = type as TaskType;
        tieCount = 1;
      } else if (score === maxScore && score > 0) {
        tieCount++;
      }
    }

    // 如果多个类型得分相同，返回 mixed
    if (tieCount > 1 || maxScore === 0) {
      return 'mixed';
    }

    return maxType;
  }

  /**
   * 评估复杂度
   */
  assessComplexity(description: string): TaskComplexity {
    const lower = description.toLowerCase();
    let score = 0;

    // 关键词评分
    for (const keyword of COMPLEXITY_KEYWORDS.high) {
      if (lower.includes(keyword.toLowerCase())) score += 3;
    }
    for (const keyword of COMPLEXITY_KEYWORDS.medium) {
      if (lower.includes(keyword.toLowerCase())) score += 2;
    }
    for (const keyword of COMPLEXITY_KEYWORDS.low) {
      if (lower.includes(keyword.toLowerCase())) score -= 1;
    }

    // 长度因素
    if (description.length > 500) score += 3;
    else if (description.length > 200) score += 2;
    else if (description.length > 100) score += 1;

    // 确定级别
    if (score >= 8) return 'very_high';
    if (score >= 5) return 'high';
    if (score >= 2) return 'medium';
    return 'low';
  }

  /**
   * 评估风险等级
   */
  assessRisk(description: string): TaskRiskLevel {
    const lower = description.toLowerCase();

    for (const keyword of RISK_KEYWORDS.critical) {
      if (lower.includes(keyword.toLowerCase())) return 'critical';
    }
    for (const keyword of RISK_KEYWORDS.high) {
      if (lower.includes(keyword.toLowerCase())) return 'high';
    }
    for (const keyword of RISK_KEYWORDS.medium) {
      if (lower.includes(keyword.toLowerCase())) return 'medium';
    }
    return 'low';
  }

  /**
   * 确定所需角色
   */
  determineRequiredRoles(type: TaskType, complexity: TaskComplexity): string[] {
    const baseRoles: Record<TaskType, string[]> = {
      coding: ['coder'],
      analysis: ['analyst'],
      research: ['researcher'],
      testing: ['tester'],
      finance: ['finance'],
      mixed: ['coder', 'analyst'],
    };

    let roles = [...baseRoles[type]];

    // 复杂任务加测试员
    if (complexity === 'high' || complexity === 'very_high') {
      if (!roles.includes('tester')) {
        roles.push('tester');
      }
    }

    // 非常复杂任务加分析师
    if (complexity === 'very_high') {
      if (!roles.includes('analyst')) {
        roles.push('analyst');
      }
    }

    return roles;
  }

  /**
   * 判断是否需要审核
   */
  determineReviewRequired(complexity: TaskComplexity, riskLevel: TaskRiskLevel): boolean {
    return complexity === 'very_high' || 
           complexity === 'high' ||
           riskLevel === 'critical' ||
           riskLevel === 'high';
  }

  /**
   * 确定预算级别
   */
  determineBudgetLevel(complexity: TaskComplexity): 'low' | 'medium' | 'high' {
    if (complexity === 'very_high' || complexity === 'high') return 'high';
    if (complexity === 'medium') return 'medium';
    return 'low';
  }

  /**
   * 估算执行时间（分钟）
   */
  estimateDuration(type: TaskType, complexity: TaskComplexity): number {
    const baseMinutes: Record<TaskType, number> = {
      coding: 30,
      analysis: 20,
      research: 25,
      testing: 15,
      finance: 10,
      mixed: 40,
    };

    const multipliers: Record<TaskComplexity, number> = {
      low: 0.5,
      medium: 1,
      high: 1.5,
      very_high: 2.5,
    };

    return Math.round(baseMinutes[type] * multipliers[complexity]);
  }
}

/**
 * 任务路由器
 */
export class TaskRouter {
  private classifier: TaskClassifier;

  constructor() {
    this.classifier = new TaskClassifier();
  }

  /**
   * 生成路由决策
   */
  route(taskId: string, description: string): RoutingDecision {
    const type = this.classifier.classifyType(description);
    const complexity = this.classifier.assessComplexity(description);
    const riskLevel = this.classifier.assessRisk(description);
    const requiredRoles = this.classifier.determineRequiredRoles(type, complexity);
    const reviewRequired = this.classifier.determineReviewRequired(complexity, riskLevel);
    const budgetLevel = this.classifier.determineBudgetLevel(complexity);
    const estimatedDuration = this.classifier.estimateDuration(type, complexity);

    // 从配置获取推荐 agent
    const config = loadCompanyConfig();
    const recommendedAgents = this.selectAgents(requiredRoles, config.agents.map(a => a.id));

    return {
      task_type: type,
      complexity,
      risk_level: riskLevel,
      required_roles: requiredRoles,
      review_required: reviewRequired,
      budget_level: budgetLevel,
      recommended_agents: recommendedAgents,
      estimated_duration_minutes: estimatedDuration,
    };
  }

  /**
   * 选择执行 agents
   */
  private selectAgents(requiredRoles: string[], availableAgents: string[]): string[] {
    // 简单实现：按角色匹配
    const roleToAgent: Record<string, string> = {
      coder: 'coder',
      analyst: 'analyst',
      researcher: 'researcher',
      tester: 'tester',
      finance: 'finance',
    };

    const selected: string[] = [];
    for (const role of requiredRoles) {
      const agentId = roleToAgent[role];
      if (agentId && availableAgents.includes(agentId)) {
        selected.push(agentId);
      }
    }

    return selected;
  }

  /**
   * 获取分类器实例
   */
  getClassifier(): TaskClassifier {
    return this.classifier;
  }
}

// 导出单例
export const taskRouter = new TaskRouter();
export const taskClassifier = new TaskClassifier();