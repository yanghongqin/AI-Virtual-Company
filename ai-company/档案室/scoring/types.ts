// 错误类型
export type ErrorType = 'syntax_error' | 'type_error' | 'dependency_error' | 'test_failure' | 'runtime_error';

// 错误严重度
export type ErrorSeverity = 'high' | 'medium' | 'low';

// 错误信息
export interface ErrorInfo {
  type: ErrorType;
  message: string;
  file?: string;
  line?: number;
  severity: ErrorSeverity;
  autoFixable: boolean;
}

// 任务执行结果
export interface TaskResult {
  agentId: string;
  agentName: string;
  taskId: string;
  commands: number;
  errors: ErrorInfo[];
  autoFixed: number;
  duration: number;
}

// 评分结果
export interface ScoreResult {
  agentId: string;
  taskId: string;
  baseScore: number;        // 基础分 100
  errorPenalty: number;     // 错误惩罚
  autoFixBonus: number;     // 自动修复奖励
  finalScore: number;       // 最终得分
  level: 'S' | 'A' | 'B' | 'C';
  errorCause: 'environment' | 'code_quality' | 'external';
  details: {
    errorDistribution: Record<ErrorType, number>;
    suggestions: string[];
  };
}

// Agent 绩效档案
export interface AgentPerformance {
  agentId: string;
  agentName: string;
  model: string;
  totalTasks: number;
  totalErrors: number;
  avgScore: number;
  currentLevel: string;
  trend: 'improving' | 'declining' | 'stable';
  lastScores: number[];
}