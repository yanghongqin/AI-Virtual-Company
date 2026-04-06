/**
 * 设置服务层
 * 处理系统设置相关的业务逻辑
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import * as os from 'os';
import { AppSettings, SettingsTestResult } from '../dto/settings.dto';
import { resolveMainConfigPath } from './config-source';

/**
 * 默认配置文件路径
 */
const DEFAULT_COMPANY_CONFIG = path.join(process.cwd(), 'ai-company', 'company.yaml');
const DEFAULT_EXECUTION_PERMISSION_MODE = 'approval_required' as const;

function normalizeExecutionPermissionMode(
  value: unknown
): 'approval_required' | 'full_access' {
  return value === 'full_access' ? 'full_access' : DEFAULT_EXECUTION_PERMISSION_MODE;
}

export class SettingsService {
  /**
   * 获取当前设置
   */
  async getSettings(): Promise<AppSettings> {
    const openclawConfigPath = await this.resolveOpenclawConfigPath(process.env.OPENCLAW_CONFIG_PATH);
    const companyConfigPath = process.env.COMPANY_CONFIG_PATH || DEFAULT_COMPANY_CONFIG;

    const openclawConfig = await this.readOpenclawConfig(openclawConfigPath);
    const openclawPath = process.env.OPENCLAW_PATH || openclawConfig.openclawPath || path.join(os.homedir(), '.openclaw');
    const workspacePath = process.env.WORKSPACE_PATH || openclawConfig.workspacePath || path.join(openclawPath, 'workspace');
    const archivePath = process.env.ARCHIVE_PATH || openclawConfig.archivePath || path.join(workspacePath, 'ai-company', '档案室', 'archives');
    const logPath = process.env.LOG_PATH || openclawConfig.logPath || path.join(workspacePath, 'ai-company', '档案室', 'logs');

    // 让设置页默认路径可用，避免首次检测直接失败
    await this.ensureDirectory(archivePath);
    await this.ensureDirectory(logPath);

    // 从环境变量或配置中提取设置
    return {
      executionPermissionMode: normalizeExecutionPermissionMode(openclawConfig.executionPermissionMode),
      openclawPath,
      workspacePath,
      archivePath,
      logPath,
      apiBaseUrl: process.env.API_BASE_URL || openclawConfig.apiBaseUrl || 'http://localhost:3100',
      defaultModel: process.env.DEFAULT_MODEL || openclawConfig.defaultModel || 'qwen3.5-plus',
      multiAgentEnabled: openclawConfig.multiAgentEnabled ?? true,
      archiveEnabled: openclawConfig.archiveEnabled ?? true,
      governanceEnabled: openclawConfig.governanceEnabled ?? true,
      companyConfigPath: companyConfigPath,
      openclawConfigPath: openclawConfigPath,
    };
  }

  /**
   * 更新设置
   */
  async updateSettings(settings: Partial<AppSettings>): Promise<AppSettings> {
    const openclawConfigPath = await this.resolveOpenclawConfigPath(
      settings.openclawConfigPath || process.env.OPENCLAW_CONFIG_PATH
    );

    // 读取现有配置
    const openclawConfig: any = await this.readOpenclawConfig(openclawConfigPath);

    // 更新可写入的配置项
    const writableFields = [
      'executionPermissionMode',
      'openclawPath',
      'workspacePath',
      'archivePath',
      'logPath',
      'apiBaseUrl',
      'defaultModel',
      'multiAgentEnabled',
      'archiveEnabled',
      'governanceEnabled',
    ];

    for (const field of writableFields) {
      if (settings[field as keyof AppSettings] !== undefined) {
        openclawConfig[field] = settings[field as keyof AppSettings];
      }
    }
    openclawConfig.executionPermissionMode = normalizeExecutionPermissionMode(
      openclawConfig.executionPermissionMode
    );

    // 写入配置文件
    try {
      await fs.mkdir(path.dirname(openclawConfigPath), { recursive: true });
      const content = JSON.stringify(openclawConfig, null, 2);
      await fs.writeFile(openclawConfigPath, content, 'utf-8');
    } catch (error) {
      throw new Error(`Failed to write config: ${(error as Error).message}`);
    }

    // 触发重载（通过环境变量或事件）
    // 注意：实际应用中可能需要重启服务或发送重载信号
    console.log('Settings updated, reload may be required');

    // 返回更新后的设置
    return this.getSettings();
  }

  /**
   * 测试设置
   */
  async testSettings(testConfig?: Partial<AppSettings>): Promise<SettingsTestResult> {
    const settings = {
      ...(await this.getSettings()),
      ...(testConfig || {}),
    } as AppSettings;

    if (!settings.openclawConfigPath) {
      settings.openclawConfigPath = await this.resolveOpenclawConfigPath(process.env.OPENCLAW_CONFIG_PATH);
    }

    const checks: SettingsTestResult['checks'] = {};
    let allValid = true;

    // 测试 openclawPath
    try {
      const exists = await this.pathExists(settings.openclawPath);
      checks.openclawPath = { valid: exists };
      if (!exists) {
        allValid = false;
        checks.openclawPath.error = 'Path does not exist';
      }
    } catch (error) {
      checks.openclawPath = { valid: false, error: (error as Error).message };
      allValid = false;
    }

    // 测试 workspacePath
    try {
      const exists = await this.pathExists(settings.workspacePath);
      checks.workspacePath = { valid: exists };
      if (!exists) {
        allValid = false;
        checks.workspacePath.error = 'Path does not exist';
      }
    } catch (error) {
      checks.workspacePath = { valid: false, error: (error as Error).message };
      allValid = false;
    }

    // 测试 archivePath
    try {
      await this.ensureDirectory(settings.archivePath);
      const exists = await this.pathExists(settings.archivePath);
      checks.archivePath = { valid: exists };
      if (!exists) {
        allValid = false;
        checks.archivePath.error = 'Path does not exist and cannot be created';
      }
    } catch (error) {
      checks.archivePath = { valid: false, error: (error as Error).message };
      allValid = false;
    }

    // 测试 logPath
    try {
      await this.ensureDirectory(settings.logPath);
      checks.logPath = { valid: true };
    } catch (error) {
      checks.logPath = { valid: false, error: (error as Error).message };
      allValid = false;
    }

    // 测试 API 连接
    try {
      const apiHealthUrl = this.buildApiHealthUrl(settings.apiBaseUrl);
      const response = await fetch(apiHealthUrl, {
        method: 'GET',
        signal: AbortSignal.timeout(5000),
      });
      const payload: any = response.ok ? await response.json().catch(() => null) : null;
      const valid = response.ok && !!payload?.success;
      checks.apiConnection = { valid };
      if (!valid) {
        allValid = false;
        checks.apiConnection.error = response.ok ? 'Health payload invalid' : `HTTP ${response.status}`;
      }
    } catch (error) {
      checks.apiConnection = {
        valid: false,
        error: (error as Error).message.includes('timeout')
          ? 'Connection timeout'
          : (error as Error).message,
      };
      allValid = false;
    }

    // 测试 companyConfig（兼容项，不作为主失败项）
    try {
      if (!settings.companyConfigPath) {
        checks.companyConfig = { valid: true };
      } else {
        const exists = await this.pathExists(settings.companyConfigPath);
        checks.companyConfig = { valid: true };
        if (!exists) {
          // optional compatibility source
        }
      }
    } catch {
      checks.companyConfig = { valid: true };
    }

    // 测试 openclawConfig（主配置源）
    try {
      const openclawConfigPath = await this.resolveOpenclawConfigPath(settings.openclawConfigPath);
      if (!(await this.pathExists(openclawConfigPath))) {
        await this.ensureOpenclawConfig(openclawConfigPath, settings);
      }
      const exists = await this.pathExists(openclawConfigPath);
      checks.openclawConfig = { valid: exists };
      if (!exists) {
        allValid = false;
        checks.openclawConfig.error = 'Config file not found';
      }
    } catch (error) {
      checks.openclawConfig = { valid: false, error: (error as Error).message };
      allValid = false;
    }

    return {
      valid: allValid,
      checks,
      message: allValid ? 'All critical checks passed' : 'Some checks failed',
    };
  }

  /**
   * 检查路径是否存在
   */
  private async pathExists(filePath: string): Promise<boolean> {
    try {
      await fs.access(filePath, fs.constants.F_OK);
      return true;
    } catch {
      return false;
    }
  }

  private async ensureDirectory(dirPath: string): Promise<void> {
    await fs.mkdir(dirPath, { recursive: true });
  }

  private async readOpenclawConfig(configPath: string): Promise<any> {
    try {
      if (await this.pathExists(configPath)) {
        const content = await fs.readFile(configPath, 'utf-8');
        return JSON.parse(content);
      }
    } catch (error) {
      console.warn(`Failed to read openclaw config: ${(error as Error).message}`);
    }
    return {};
  }

  private async resolveOpenclawConfigPath(preferredPath?: string): Promise<string> {
    const main = resolveMainConfigPath().path;
    const candidates = [preferredPath, process.env.OPENCLAW_CONFIG_PATH, main].filter(
      (p): p is string => !!p
    );

    for (const candidate of candidates) {
      if (await this.pathExists(candidate)) {
        return candidate;
      }
    }

    return candidates[0] || main;
  }

  private buildApiHealthUrl(baseUrl: string): string {
    const normalized = baseUrl.replace(/\/+$/, '');
    return `${normalized}/health`;
  }

  private async ensureOpenclawConfig(configPath: string, settings: Partial<AppSettings>): Promise<void> {
    const seed = {
      executionPermissionMode: normalizeExecutionPermissionMode(settings.executionPermissionMode),
      openclawPath: settings.openclawPath,
      workspacePath: settings.workspacePath,
      archivePath: settings.archivePath,
      logPath: settings.logPath,
      apiBaseUrl: settings.apiBaseUrl,
      defaultModel: settings.defaultModel,
      multiAgentEnabled: settings.multiAgentEnabled,
      archiveEnabled: settings.archiveEnabled,
      governanceEnabled: settings.governanceEnabled,
    };

    await fs.mkdir(path.dirname(configPath), { recursive: true });
    await fs.writeFile(configPath, JSON.stringify(seed, null, 2), 'utf-8');
  }

  async detectCommonPaths(): Promise<Partial<AppSettings>> {
    const home = os.homedir();
    const mainConfigPath = resolveMainConfigPath().path;
    const openclawPathCandidates = [
      path.join(home, '.openclaw'),
      path.join(process.cwd(), '.openclaw-home'),
      path.dirname(mainConfigPath),
    ];

    const pickExisting = async (candidates: string[]) => {
      for (const candidate of candidates) {
        if (await this.pathExists(candidate)) return candidate;
      }
      return candidates[0];
    };

    const openclawPath = await pickExisting(openclawPathCandidates);
    const workspacePathCandidates = [
      path.join(home, 'workspace'),
      path.resolve(process.cwd(), '..'),
      process.cwd(),
    ];
    const workspacePath = await pickExisting(workspacePathCandidates);
    const archivePath = path.join(workspacePath, 'ai-company', '档案室', 'archives');
    const logPath = path.join(workspacePath, 'ai-company', '档案室', 'logs');

    return {
      openclawPath,
      workspacePath,
      archivePath,
      logPath,
      openclawConfigPath: mainConfigPath,
    };
  }
}

// 导出单例实例
export const settingsService = new SettingsService();
