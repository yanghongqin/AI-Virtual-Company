import { ScoreResult, AgentPerformance } from './types.js';
import { ErrorAnalyzer } from './error-analyzer.js';
import fs from 'node:fs/promises';
import path from 'node:path';

export class PerformanceTracker {
  private static readonly PERFORMANCE_DIR = '/home/yanghq/workspace/AI-Virtual-Company_v2/ai-company/档案室/agent_performance';
  
  // 初始化性能跟踪器
  static async initialize() {
    try {
      await fs.mkdir(this.PERFORMANCE_DIR, { recursive: true });
    } catch (error) {
      console.error('Failed to create performance directory:', error);
    }
  }
  
  // 更新 Agent 绩效
  static async updatePerformance(scoreResult: ScoreResult): Promise<void> {
    // 确保目录存在
    await this.initialize();
    
    const filePath = path.join(this.PERFORMANCE_DIR, `${scoreResult.agentId}.json`);
    
    try {
      let performanceData: AgentPerformance | null = null;
      
      // 尝试读取现有的绩效数据
      try {
        const fileContent = await fs.readFile(filePath, 'utf-8');
        performanceData = JSON.parse(fileContent) as AgentPerformance;
      } catch (error) {
        // 文件不存在或解析失败，创建新的绩效数据
        performanceData = {
          agentId: scoreResult.agentId,
          agentName: scoreResult.agentId, // 如果没有名字，则使用ID作为默认名称
          model: '', // 模型信息可能需要单独设置
          totalTasks: 0,
          totalErrors: 0,
          avgScore: 0,
          currentLevel: 'C',
          trend: 'stable',
          lastScores: []
        };
      }
      
      // 更新绩效数据
      performanceData.totalTasks += 1;
      performanceData.currentLevel = scoreResult.level;
      
      // 更新错误统计
      const newTotalErrors = performanceData.totalErrors + scoreResult.details.errorDistribution['syntax_error'] +
        scoreResult.details.errorDistribution['type_error'] +
        scoreResult.details.errorDistribution['dependency_error'] +
        scoreResult.details.errorDistribution['test_failure'] +
        scoreResult.details.errorDistribution['runtime_error'];
      
      performanceData.totalErrors = newTotalErrors;
      
      // 更新分数历史（保留最近10次）
      performanceData.lastScores = [...performanceData.lastScores, scoreResult.finalScore].slice(-10);
      
      // 计算平均分
      const totalScore = performanceData.lastScores.reduce((sum: number, score: number) => sum + score, 0);
      performanceData.avgScore = totalScore / performanceData.lastScores.length;
      
      // 计算趋势
      performanceData.trend = this.calculateTrend(performanceData.lastScores);
      
      // 分析错误原因并更新
      const errorCause = ErrorAnalyzer.analyzeCause(
        Object.entries(scoreResult.details.errorDistribution)
          .filter(([_, count]) => (count as number) > 0)
          .map(([type, count]) => ({
            type: type as any,
            message: `Error of type ${type}`,
            severity: 'medium' as const,
            autoFixable: true
          }))
      );
      
      // 保存更新后的数据
      await fs.writeFile(filePath, JSON.stringify(performanceData, null, 2));
    } catch (error) {
      console.error(`Failed to update performance for agent ${scoreResult.agentId}:`, error);
      throw error;
    }
  }
  
  // 获取 Agent 绩效
  static async getPerformance(agentId: string): Promise<AgentPerformance | null> {
    const filePath = path.join(this.PERFORMANCE_DIR, `${agentId}.json`);
    
    try {
      const fileContent = await fs.readFile(filePath, 'utf-8');
      return JSON.parse(fileContent) as AgentPerformance;
    } catch (error) {
      // 文件不存在或其他错误，返回null
      return null;
    }
  }
  
  // 获取所有 Agent 排名
  static async getRanking(): Promise<AgentPerformance[]> {
    try {
      const files = await fs.readdir(this.PERFORMANCE_DIR);
      const ranking: AgentPerformance[] = [];
      
      for (const file of files) {
        if (file.endsWith('.json')) {
          const filePath = path.join(this.PERFORMANCE_DIR, file);
          try {
            const fileContent = await fs.readFile(filePath, 'utf-8');
            const performance = JSON.parse(fileContent) as AgentPerformance;
            
            // 只有当有至少一次任务记录时才加入排名
            if (performance.totalTasks > 0) {
              ranking.push(performance);
            }
          } catch (error) {
            console.error(`Failed to parse performance file ${file}:`, error);
          }
        }
      }
      
      // 按平均分降序排序
      ranking.sort((a, b) => b.avgScore - a.avgScore);
      
      return ranking;
    } catch (error) {
      console.error('Failed to get ranking:', error);
      return [];
    }
  }
  
  // 检查是否需要执法部介入
  static checkEnforcementNeeded(performance: AgentPerformance): {
    needed: boolean;
    reason: string;
    action: string;
  } {
    // 检查多种需要干预的情况
    if (performance.currentLevel === 'C' && performance.totalTasks >= 3) {
      return {
        needed: true,
        reason: `Agent ${performance.agentId} has consistently low performance (level C)`,
        action: 'Review agent implementation and consider replacement'
      };
    }
    
    if (performance.avgScore < 50) {
      return {
        needed: true,
        reason: `Agent ${performance.agentId} has very low average score (${performance.avgScore.toFixed(2)})`,
        action: 'Investigate agent performance issues'
      };
    }
    
    if (performance.trend === 'declining' && performance.lastScores.length >= 5) {
      return {
        needed: true,
        reason: `Agent ${performance.agentId} shows consistent declining performance`,
        action: 'Analyze recent failures and adjust strategy'
      };
    }
    
    if (performance.totalErrors / performance.totalTasks > 0.5) {
      return {
        needed: true,
        reason: `Agent ${performance.agentId} has high error rate (${(performance.totalErrors / performance.totalTasks * 100).toFixed(2)}%)`,
        action: 'Review agent error handling and improve robustness'
      };
    }
    
    // 如果没有发现需要干预的问题，返回false
    return {
      needed: false,
      reason: '',
      action: ''
    };
  }
  
  // 计算趋势
  private static calculateTrend(scores: number[]): 'improving' | 'declining' | 'stable' {
    if (scores.length < 2) {
      return 'stable';
    }
    
    // 使用最后几个分数来判断趋势
    const recentScores = scores.slice(-5);
    if (recentScores.length < 2) {
      return 'stable';
    }
    
    // 计算斜率
    const n = recentScores.length;
    let sumX = 0, sumY = 0, sumXY = 0, sumXX = 0;
    
    for (let i = 0; i < n; i++) {
      sumX += i;
      sumY += recentScores[i];
      sumXY += i * recentScores[i];
      sumXX += i * i;
    }
    
    const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
    
    if (slope > 0.5) {
      return 'improving';
    } else if (slope < -0.5) {
      return 'declining';
    } else {
      return 'stable';
    }
  }
}