/**
 * 档案服务层
 * 处理档案相关的业务逻辑
 */

import * as fs from 'fs/promises';
import * as path from 'path';
import { ArchiveSummary, ArchiveDetail } from '../dto/archive.dto';
import { toArchiveSummary, toArchiveDetail } from '../mappers/archive-mapper';

/**
 * 档案室路径（默认相对路径）- 归档文件目录
 */
const DEFAULT_ARCHIVE_PATH = path.join(process.cwd(), 'ai-company', '档案室', 'archives');

/**
 * 获取档案室路径
 */
function getArchivePath(): string {
  return process.env.ARCHIVE_PATH || DEFAULT_ARCHIVE_PATH;
}

export class ArchiveService {
  private archivePath: string;

  constructor(archivePath?: string) {
    this.archivePath = archivePath || getArchivePath();
  }

  /**
   * 获取档案列表
   */
  async listArchives(options?: {
    taskId?: string;
    status?: string;
    limit?: number;
    offset?: number;
  }): Promise<{ archives: ArchiveSummary[]; total: number }> {
    try {
      // 检查目录是否存在
      await fs.access(this.archivePath, fs.constants.R_OK);
      
      // 读取目录内容
      const files = await fs.readdir(this.archivePath);
      
      // 过滤 JSON 文件（排除 .schema.json 等系统文件）
      let taskFiles = files.filter(file => 
        file.startsWith('TASK-') && file.endsWith('.json')
      );
      
      // 读取所有档案并转换为摘要
      const allArchives: ArchiveSummary[] = [];
      
      for (const file of taskFiles) {
        try {
          const filePath = path.join(this.archivePath, file);
          const content = await fs.readFile(filePath, 'utf-8');
          const rawArchive = JSON.parse(content);
          
          const summary = toArchiveSummary(rawArchive);
          
          // 应用过滤
          if (options?.taskId && summary.taskId !== options.taskId) {
            continue;
          }
          if (options?.status && summary.status !== options.status) {
            continue;
          }
          
          allArchives.push(summary);
        } catch (error) {
          console.error(`Failed to read archive ${file}:`, error);
          // 跳过有问题的文件，继续处理其他文件
        }
      }
      
      // 按归档时间倒序排列（最新的在前）
      allArchives.sort((a, b) => b.archivedAt - a.archivedAt);
      
      const total = allArchives.length;
      
      // 分页处理
      const limit = options?.limit || total;
      const offset = options?.offset || 0;
      const archives = allArchives.slice(offset, offset + limit);
      
      return { archives, total };
      
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        // 目录不存在，返回空列表
        return { archives: [], total: 0 };
      }
      throw new Error(`Failed to list archives: ${(error as Error).message}`);
    }
  }

  /**
   * 获取档案详情
   */
  async getArchiveById(id: string): Promise<ArchiveDetail> {
    // 构建文件路径（支持带或不带 .json 后缀）
    let fileName = id;
    if (!fileName.endsWith('.json')) {
      fileName = `${id}.json`;
    }
    
    const filePath = path.join(this.archivePath, fileName);
    
    try {
      // 检查文件是否存在
      await fs.access(filePath, fs.constants.R_OK);
      
      // 读取文件内容
      const content = await fs.readFile(filePath, 'utf-8');
      const rawArchive = JSON.parse(content);
      
      // 转换为详情 DTO
      const detail = toArchiveDetail(rawArchive);
      // 添加文件路径
      (detail as any).archiveFilePath = filePath;
      return detail;
      
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        throw new Error(`Archive not found: ${id}`);
      }
      if (error instanceof SyntaxError) {
        throw new Error(`Invalid archive format: ${id}`);
      }
      throw new Error(`Failed to get archive ${id}: ${(error as Error).message}`);
    }
  }

  /**
   * 获取档案详情（别名，用于兼容现有路由）
   */
  async getArchiveDetail(id: string): Promise<ArchiveDetail | null> {
    try {
      return await this.getArchiveById(id);
    } catch (error) {
      if ((error as Error).message.includes('not found')) {
        return null;
      }
      throw error;
    }
  }
}

// 导出单例实例
export const archiveService = new ArchiveService();
