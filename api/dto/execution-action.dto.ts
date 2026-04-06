export type ExecutionPermissionMode = 'approval_required' | 'full_access';

export type ActionStatus =
  | 'pending_approval'
  | 'running'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type ActionType =
  | 'shell_command'
  | 'file_write'
  | 'file_delete'
  | 'service_restart';

export type RiskLevel = 'high' | 'critical';

export interface ExecutionActionRequest {
  actionType: ActionType;
  content: string;
  workingDirectory?: string;
  riskLevel?: RiskLevel;
  command?: string;
  filePath?: string;
  fileContent?: string;
  restartCommand?: string;
}

export interface ExecutionActionRecord {
  actionId: string;
  actionType: ActionType;
  content: string;
  workingDirectory: string;
  riskLevel: RiskLevel;
  createdAt: number;
  updatedAt: number;
  status: ActionStatus;
  mode: ExecutionPermissionMode;
  command?: string;
  filePath?: string;
  fileContent?: string;
  restartCommand?: string;
  result?: string;
  error?: string;
}

export interface SubmitActionResult {
  requiresApproval: boolean;
  action: ExecutionActionRecord;
}

