/**
 * AI 虚拟公司 - 任务派发器（已废弃）
 * 
 * ⚠️ DEPRECATED: 此文件已废弃，仅保留用于向后兼容
 * 
 * 请使用 orchestrator.ts 作为唯一调度中枢：
 * - import { orchestrator } from './orchestrator';
 * - orchestrator.createTask(...)
 * - orchestrator.dispatchTask(...)
 * 
 * 此文件将在 V2 版本中删除
 */

import { Task } from './types';
import { orchestrator } from './orchestrator';

/**
 * @deprecated 使用 orchestrator 代替
 */
export class DeprecatedDispatcher {
  /**
   * @deprecated 使用 orchestrator.createTask()
   */
  createTask(description: string, bossId: string = 'sean'): Task {
    console.warn('⚠️ DEPRECATED: Dispatcher.createTask 已废弃，请使用 orchestrator.createTask');
    return orchestrator.createTask(description, bossId);
  }

  /**
   * @deprecated 使用 orchestrator.dispatchTask()
   */
  async dispatchTask(taskId: string): Promise<void> {
    console.warn('⚠️ DEPRECATED: Dispatcher.dispatchTask 已废弃，请使用 orchestrator.dispatchTask');
    return orchestrator.dispatchTask(taskId);
  }
}

// 导出废弃实例（仅用于兼容）
export const deprecatedDispatcher = new DeprecatedDispatcher();

// 默认导出警告
console.warn('⚠️ dispatcher.ts 已废弃，请迁移到 orchestrator.ts');
