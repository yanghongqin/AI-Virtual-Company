import { ErrorInfo, TaskResult, ScoreResult, ErrorSeverity } from './types.js';

export class ScoreCalculator {
  // 错误惩罚系数
  private static readonly PENALTY_COEFFICIENTS: Record<ErrorSeverity, number> = {
    high: 1.5,
    medium: 1.0,
    low: 0.5,
  };
  
  // 计算错误惩罚
  static calculatePenalty(errors: ErrorInfo[]): number {
    let penalty = 0;
    
    for (const error of errors) {
      penalty += this.PENALTY_COEFFICIENTS[error.severity];
    }
    
    return penalty;
  }
  
  // 计算自动修复奖励
  static calculateAutoFixBonus(autoFixed: number): number {
    // 自动修复奖励：每修复一个错误得5分，上限20分
    return Math.min(autoFixed * 5, 20);
  }
  
  // 计算最终得分
  static calculate(result: TaskResult): ScoreResult {
    const baseScore = 100;
    const errorPenalty = this.calculatePenalty(result.errors);
    const autoFixBonus = this.calculateAutoFixBonus(result.autoFixed);
    
    // 计算最终得分
    const finalScore = Math.max(0, Math.min(100, baseScore - errorPenalty + autoFixBonus));
    
    // 确定等级
    const level = this.determineLevel(finalScore);
    
    // 获取错误分布
    const errorDistribution = this.getErrorDistribution(result.errors);
    
    // 生成建议
    const suggestions = this.generateSuggestions(result.errors, errorDistribution);
    
    return {
      agentId: result.agentId,
      taskId: result.taskId,
      baseScore,
      errorPenalty,
      autoFixBonus,
      finalScore,
      level,
      errorCause: 'code_quality', // 这个会在实际使用时被替换
      details: {
        errorDistribution,
        suggestions
      }
    };
  }
  
  // 判定等级
  static determineLevel(score: number): 'S' | 'A' | 'B' | 'C' {
    if (score >= 90) {
      return 'S';
    } else if (score >= 75) {
      return 'A';
    } else if (score >= 60) {
      return 'B';
    } else {
      return 'C';
    }
  }
  
  // 获取错误分布（辅助方法）
  private static getErrorDistribution(errors: ErrorInfo[]): Record<string, number> {
    const distribution: Record<string, number> = {};
    
    for (const error of errors) {
      distribution[error.type] = (distribution[error.type] || 0) + 1;
    }
    
    return distribution;
  }
  
  // 生成建议（辅助方法）
  private static generateSuggestions(errors: ErrorInfo[], distribution: Record<string, number>): string[] {
    const suggestions: string[] = [];
    
    // 根据错误类型提供不同的建议
    if (distribution.syntax_error > 0) {
      suggestions.push(`${distribution.syntax_error} 个语法错误需要修复，请检查代码语法`);
    }
    
    if (distribution.type_error > 0) {
      suggestions.push(`${distribution.type_error} 个类型错误需要修复，请检查变量类型定义`);
    }
    
    if (distribution.dependency_error > 0) {
      suggestions.push(`${distribution.dependency_error} 个依赖错误需要修复，请检查包管理配置`);
    }
    
    if (distribution.test_failure > 0) {
      suggestions.push(`${distribution.test_failure} 个测试失败，请检查功能实现`);
    }
    
    if (distribution.runtime_error > 0) {
      suggestions.push(`${distribution.runtime_error} 个运行时错误需要修复，请检查代码逻辑`);
    }
    
    // 如果没有错误，给出积极反馈
    if (errors.length === 0) {
      suggestions.push('代码质量优秀，无明显错误');
    }
    
    return suggestions;
  }
}