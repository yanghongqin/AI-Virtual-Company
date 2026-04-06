/**
 * 设置控制器
 * 处理系统设置相关的 HTTP 请求
 */

import { AppSettings, SettingsTestResult } from '../dto/settings.dto';
import { settingsService } from '../services/settings-service';

/**
 * GET /settings
 * 获取当前设置
 */
export async function getSettings(): Promise<AppSettings> {
  return settingsService.getSettings();
}

/**
 * POST /settings
 * 更新设置
 */
export async function updateSettings(settings: Partial<AppSettings>): Promise<AppSettings> {
  return settingsService.updateSettings(settings);
}

/**
 * POST /settings/test
 * 测试设置
 */
export async function testSettings(): Promise<SettingsTestResult> {
  return settingsService.testSettings();
}

/**
 * 设置控制器类（用于路由注册）
 */
export class SettingsController {
  /**
   * 获取设置
   */
  static async get(): Promise<{ data: AppSettings }> {
    const settings = await settingsService.getSettings();
    return { data: settings };
  }
  
  /**
   * 更新设置
   */
  static async update(body: Partial<AppSettings>): Promise<{ data: AppSettings }> {
    const settings = await settingsService.updateSettings(body);
    return { data: settings };
  }
  
  /**
   * 测试设置
   */
  static async test(): Promise<{ data: SettingsTestResult }> {
    const result = await settingsService.testSettings();
    return { data: result };
  }
}
