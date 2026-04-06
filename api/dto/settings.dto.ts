/**
 * 设置数据传输对象
 */

export interface AppSettings {
  executionPermissionMode: 'approval_required' | 'full_access';
  openclawPath: string;
  workspacePath: string;
  archivePath: string;
  logPath: string;
  apiBaseUrl: string;
  defaultModel: string;
  multiAgentEnabled: boolean;
  archiveEnabled: boolean;
  governanceEnabled: boolean;
  companyConfigPath: string;
  openclawConfigPath: string;
}

export interface SettingsTestResult {
  valid: boolean;
  checks: {
    openclawPath?: { valid: boolean; error?: string };
    workspacePath?: { valid: boolean; error?: string };
    archivePath?: { valid: boolean; error?: string };
    logPath?: { valid: boolean; error?: string };
    apiConnection?: { valid: boolean; error?: string };
    companyConfig?: { valid: boolean; error?: string };
    openclawConfig?: { valid: boolean; error?: string };
  };
  message?: string;
}
