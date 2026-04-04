/**
 * AI Company V1 - 统一验证入口
 * 
 * 职责：
 * 1. 提供统一的验证接口（syntax/lint/test/verify）
 * 2. 结构化返回验证结果
 * 3. 自动截断/归档大量验证日志
 * 4. 与 event-log/performance/enforcement 集成
 */

import * as fs from 'fs';
import * as path from 'path';
import { execWithLimit, limitOutput, type OutputLimit } from './output-limiter';
import type { TaskResultSummary } from './worker-pool';

export interface ValidationResult {
  /** 验证类型 */
  check_type: string;
  /** 是否成功 */
  success: boolean;
  /** 摘要（进上下文） */
  summary: string;
  /** 关键失败原因 */
  key_failures: string[];
  /** 原始输出归档路径 */
  raw_output_path?: string;
  /** 截断后的输出（可选） */
  truncated_output?: string;
  /** 执行耗时（毫秒） */
  duration_ms?: number;
  /** 验证的目标路径 */
  target_path?: string;
}

export interface ValidationOptions {
  /** 任务 ID（用于归档和日志） */
  taskId?: string;
  /** Worker 返回结果（用于综合验证） */
  results?: TaskResultSummary[];
  /** 验证目标路径 */
  targetPath?: string;
  /** 自定义验证命令 */
  customCommand?: string;
  /** 验证超时（毫秒），默认 30000 */
  timeoutMs?: number;
}

export class Validator {
  private archiveDir = path.join(process.cwd(), '.ai-company', 'validation-logs');

  constructor() {
    // 确保归档目录存在
    if (!fs.existsSync(this.archiveDir)) {
      fs.mkdirSync(this.archiveDir, { recursive: true });
    }
  }

  /**
   * 统一验证入口
   * 
   * @param type 验证类型
   * @param options 验证选项
   * @returns 结构化验证结果
   */
  async runValidation(
    type: 'syntax' | 'lint' | 'test' | 'verify' | 'custom',
    options: ValidationOptions
  ): Promise<ValidationResult> {
    const startTime = Date.now();
    let command = '';
    let targetPath = options.targetPath;

    // 根据类型构建验证命令
    switch (type) {
      case 'syntax':
        command = options.customCommand || this.buildSyntaxCheck(options.targetPath);
        break;
      case 'lint':
        command = options.customCommand || 'npm run lint 2>&1';
        break;
      case 'test':
        command = options.customCommand || 'npm test 2>&1';
        break;
      case 'verify':
        command = options.customCommand || this.buildVerifyCommand(options);
        break;
      case 'custom':
        if (!options.customCommand) {
          return {
            check_type: 'custom',
            success: false,
            summary: 'Custom validation requires customCommand option',
            key_failures: ['Missing customCommand'],
            duration_ms: 0,
          };
        }
        command = options.customCommand;
        break;
    }

    try {
      // 执行验证命令（自动限长）
      const output: OutputLimit = await execWithLimit(command, {
        maxChars: 5000,
        maxLines: 200,
        keepImportant: true,
        archiveDir: this.archiveDir,
      });

      const duration = Date.now() - startTime;

      // 判断成功/失败
      const success = this.determineSuccess(type, output);
      
      // 提取关键失败原因
      const keyFailures = this.extractKeyFailures(output);

      // 归档原始输出
      let rawOutputPath: string | undefined;
      if (output.archive_path) {
        rawOutputPath = output.archive_path;
      } else if (output.truncated) {
        // 如果没有自动归档但被截断，手动归档
        rawOutputPath = this.archiveRawOutput(output.raw_output, options.taskId, type);
      }

      return {
        check_type: type,
        success,
        summary: output.summary,
        key_failures: keyFailures,
        raw_output_path: rawOutputPath,
        truncated_output: output.truncated ? output.summary : undefined,
        duration_ms: duration,
        target_path: targetPath,
      };
    } catch (error) {
      const duration = Date.now() - startTime;
      const errorMessage = error instanceof Error ? error.message : String(error);
      
      return {
        check_type: type,
        success: false,
        summary: `Validation failed: ${errorMessage}`,
        key_failures: [errorMessage],
        duration_ms: duration,
        target_path: targetPath,
      };
    }
  }

  /**
   * 构建语法检查命令
   */
  private buildSyntaxCheck(targetPath?: string): string {
    if (!targetPath) {
      // 默认检查 TypeScript 项目
      return 'npx tsc --noEmit 2>&1';
    }

    const ext = path.extname(targetPath);
    switch (ext) {
      case '.ts':
      case '.tsx':
        return `npx tsc --noEmit ${targetPath} 2>&1`;
      case '.js':
      case '.jsx':
        return `node --check ${targetPath} 2>&1`;
      case '.json':
        return `node -e "JSON.parse(require('fs').readFileSync('${targetPath}', 'utf-8'))" 2>&1`;
      case '.yaml':
      case '.yml':
        return `npx yaml-lint ${targetPath} 2>&1`;
      default:
        return `echo "Unknown file type: ${ext}"`;
    }
  }

  /**
   * 构建综合验证命令
   */
  private buildVerifyCommand(options: ValidationOptions): string {
    const parts: string[] = [];

    // 如果有目标路径，检查文件是否存在
    if (options.targetPath) {
      parts.push(`test -f ${options.targetPath} && echo "File exists" || echo "File missing"`);
    }

    // 如果有 Worker 结果，检查是否都有输出
    if (options.results && options.results.length > 0) {
      const allCompleted = options.results.every(r => r.status === 'completed');
      parts.push(`echo "All workers completed: ${allCompleted}"`);
    }

    return parts.join(' && ');
  }

  /**
   * 判断验证是否成功
   */
  private determineSuccess(type: string, output: OutputLimit): boolean {
    // 检查是否有错误标记
    const hasError = output.important_lines.some(line =>
      line.match(/error|fail|exception|❌|fatal/i)
    );

    // 检查退出码（如果有）
    const hasExitCode = output.summary.match(/exit code [1-9]/);

    // 特定类型的成功判断
    switch (type) {
      case 'test':
        // 测试通过通常包含 "passing" 或 "✓"
        return output.summary.match(/passing|✓|all tests passed/i) !== null && !hasError;
      case 'lint':
        // lint 无错误即成功
        return !hasError;
      default:
        // 默认：无错误且无退出码错误即成功
        return !hasError && !hasExitCode;
    }
  }

  /**
   * 提取关键失败原因
   */
  private extractKeyFailures(output: OutputLimit): string[] {
    const failures: string[] = [];

    for (const line of output.important_lines) {
      if (line.match(/error|fail|exception|❌|fatal/i)) {
        // 清理格式，只保留关键信息
        const cleaned = line.replace(/^\s*[\-•*]\s*/, '').trim();
        if (cleaned && !failures.includes(cleaned)) {
          failures.push(cleaned);
        }
      }
    }

    // 如果没有找到明确的失败原因，使用摘要的前几行
    if (failures.length === 0 && output.truncated) {
      const firstLines = output.summary.split('\n').slice(0, 3);
      failures.push(...firstLines.filter(l => l.trim()));
    }

    return failures.slice(0, 10); // 最多 10 条
  }

  /**
   * 归档原始输出
   */
  private archiveRawOutput(content: string, taskId?: string, type?: string): string {
    try {
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const taskPart = taskId ? `-${taskId}` : '';
      const typePart = type ? `-${type}` : '';
      const filename = `validation${taskPart}${typePart}-${timestamp}.log`;
      const filePath = path.join(this.archiveDir, filename);
      
      fs.writeFileSync(filePath, content, 'utf-8');
      return filePath;
    } catch (err) {
      console.error('[validator] Archive failed:', err);
      return '';
    }
  }

  /**
   * 快速验证（不执行命令，只检查 Worker 结果）
   */
  quickValidate(results: TaskResultSummary[]): ValidationResult {
    const allCompleted = results.every(r => r.status === 'completed');
    const hasErrors = results.some(r => r.status === 'failed' || r.error);

    return {
      check_type: 'quick',
      success: allCompleted && !hasErrors,
      summary: allCompleted
        ? `All ${results.length} workers completed successfully`
        : `${results.filter(r => r.status === 'failed').length} workers failed`,
      key_failures: results
        .filter(r => r.error)
        .map(r => r.error || 'Unknown error')
        .slice(0, 5),
      duration_ms: 0,
    };
  }
}

// 单例导出
export const validator = new Validator();
