/**
 * AI 虚拟公司 - 统一类型定义
 * 所有核心类型都在这里定义
 */

// ============ 任务类型 ============

export type TaskType = 'coding' | 'analysis' | 'research' | 'testing' | 'finance' | 'mixed';

export type TaskComplexity = 'low' | 'medium' | 'high' | 'very_high';

export type TaskRiskLevel = 'low' | 'medium' | 'high' | 'critical';

export type TaskStatus = 
  | 'created'
  | 'classified'
  | 'dispatched'
  | 'running'
  | 'completed'
  | 'failed'
  | 'archived'
  | 'review_required';

export interface Task {
  id: string;
  description: string;
  type: TaskType;
  complexity: TaskComplexity;
  risk_level: TaskRiskLevel;
  status: TaskStatus;
  required_roles: string[];
  review_required: boolean;
  budget_level: 'low' | 'medium' | 'high';
  
  // 执行相关
  assignees: Agent[];
  parent_task_id?: string;
  subtask_ids?: string[];
  result?: string;
  error?: string;
  
  // 时间相关
  created_at: Date;
  started_at?: Date;
  completed_at?: Date;
  
  // 成本相关
  estimated_cost?: number;
  actual_cost?: number;
  
  // 绩效相关
  retry_count: number;
  success: boolean;
}

// ============ Agent 类型 ============

export type AgentStatus = 'idle' | 'busy' | 'disabled' | 'review_required';

export interface Agent {
  id: string;
  name: string;
  role: string;
  model: string;
  capabilities: string[];
  status: AgentStatus;
  weight: number;
  restrictions: string[];
  
  // 绩效
  total_tasks: number;
  success_count: number;
  failure_count: number;
  avg_quality_score: number;
}

// ============ 事件类型 ============

export type EventType =
  | 'task_created'
  | 'task_classified'
  | 'task_dispatched'
  | 'task_started'
  | 'subtask_started'
  | 'subtask_completed'
  | 'task_failed'
  | 'task_completed'
  | 'task_review_required'
  | 'restriction_applied'
  | 'performance_updated'
  | 'task_archived'
  | 'budget_warning'
  | 'budget_exceeded'
  | 'violation_recorded'
  | 'agent_assigned'
  // V1 工程化新增
  | 'worker_started'
  | 'worker_completed'
  | 'worker_failed'
  | 'validation_completed'
  | 'context_compressed'
  | 'output_limited';

export interface Event {
  event_id: string;
  task_id: string;
  event_type: EventType;
  timestamp: Date;
  actor: string;
  payload: Record<string, any>;
}

// ============ 治理类型 ============

export type ViolationType = 'timeout' | 'format_error' | 'content_error' | 'budget_breach';

export type ViolationSeverity = 'minor' | 'moderate' | 'severe';

export interface Violation {
  id: string;
  agent_id: string;
  type: ViolationType;
  severity: ViolationSeverity;
  timestamp: Date;
  task_id?: string;
  details: string;
  penalty_applied: string;
}

export interface Restriction {
  type: string;
  reason: string;
  applied_at: Date;
  expires_at?: Date;
}

// ============ 配置类型 ============

export interface CompanyConfig {
  company: {
    name: string;
  };
  boss: {
    name: string;
  };
  secretary: {
    name: string;
    model: string;
  };
  agents: AgentConfig[];
  model_mapping: Record<string, ModelConfig>;
  routing_rules: RoutingRule[];
  budget_rules: BudgetRules;
  governance_rules: GovernanceRules;
  archive_rules: ArchiveRules;
}

export interface AgentConfig {
  id: string;
  name: string;
  role: string;
  model: string;
  capabilities: string[];
  spawn_config: {
    mode: 'run' | 'session';
    thinking?: 'low' | 'medium' | 'high';
    thread?: boolean;
  };
}

export interface ModelConfig {
  provider: string;
  model_id: string;
  cost_per_1k_tokens: number;
  quality_score: number;
  strengths: string[];
  weaknesses: string[];
  status: 'active' | 'disabled';
  weight: number;
  restrictions: string[];
}

export interface RoutingRule {
  condition: string;
  target_roles: string[];
  priority: number;
}

export interface BudgetRules {
  daily_limit_usd: number;
  weekly_limit_usd: number;
  monthly_limit_usd: number;
  alert_thresholds: number[];
  enforcement: {
    soft_limit: 'warn' | 'block';
    hard_limit: 'warn' | 'block';
  };
}

export interface GovernanceRules {
  error_types: Record<string, any>;
  consecutive_errors: {
    same_type_count: number;
    action: string;
  };
  appeal: {
    enabled: boolean;
    channel: string;
  };
}

export interface ArchiveRules {
  archive_path: string;
  retention_days: number;
  event_log_enabled: boolean;
}

// ============ 路由决策类型 ============

export interface RoutingDecision {
  task_type: TaskType;
  complexity: TaskComplexity;
  risk_level: TaskRiskLevel;
  required_roles: string[];
  review_required: boolean;
  budget_level: 'low' | 'medium' | 'high';
  recommended_agents: string[];
  estimated_duration_minutes: number;
}

// ============ 绩效类型 ============

export interface PerformanceRecord {
  agent_id: string;
  role: string;
  task_id: string;
  task_type: TaskType;
  success: boolean;
  duration_ms: number;
  retry_count: number;
  review_required: boolean;
  estimated_cost: number;
  actual_cost: number;
  quality_score: number;
  timestamp: Date;
}