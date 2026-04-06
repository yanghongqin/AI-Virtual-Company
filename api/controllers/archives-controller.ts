/**
 * 档案控制器
 * 处理档案相关的 HTTP 请求
 */

import { ArchiveSummary, ArchiveDetail } from '../dto/archive.dto';
import { archiveService } from '../services/archive-service';

/**
 * GET /archives
 * 获取档案列表
 */
export async function listArchives(options?: {
  taskId?: string;
  status?: string;
  limit?: number;
  offset?: number;
}): Promise<{ archives: ArchiveSummary[]; total: number }> {
  return archiveService.listArchives(options);
}

/**
 * GET /archives/:id
 * 获取档案详情
 */
export async function getArchiveById(id: string): Promise<ArchiveDetail> {
  return archiveService.getArchiveById(id);
}

/**
 * 档案控制器类（用于路由注册）
 */
export class ArchivesController {
  /**
   * 获取档案列表
   */
  static async list(query?: {
    task_id?: string;
    status?: string;
    limit?: number;
    offset?: number;
  }): Promise<{ data: ArchiveSummary[]; total: number }> {
    const result = await archiveService.listArchives({
      taskId: query?.task_id,
      status: query?.status,
      limit: query?.limit,
      offset: query?.offset,
    });
    return { data: result.archives, total: result.total };
  }
  
  /**
   * 获取档案详情
   */
  static async get(params: { id: string }): Promise<{ data: ArchiveDetail }> {
    const archive = await archiveService.getArchiveById(params.id);
    return { data: archive };
  }
}
