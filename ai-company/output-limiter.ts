/**
 * AI Company V1 - 工具输出限制层
 * 
 * 职责：
 * 1. 统一截断文件读取、命令执行、子 agent 返回结果
 * 2. 自动提取关键行（错误/警告/成功标记）
 * 3. 生成摘要（前 N 行 + 关键点 + 后 N 行）
 * 4. 归档原始输出到文件，避免撑爆上下文
 */

import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

export interface OutputLimit {
  /** 原始输出（完整内容，不直接进上下文） */
  raw_output: string;
  /** 是否被截断 */
  truncated: boolean;
  /** 摘要版本（进上下文的内容） */
  summary: string;
  /** 关键行（错误/警告/成功等） */
  important_lines: string[];
  /** 字符数 */
  char_count: number;
  /** 行数 */
  line_count: number;
  /** 归档路径（如有） */
  archive_path?: string;
}

export interface LimitOptions {
  /** 最大字符数，默认 2000 */
  maxChars?: number;
  /** 最大行数，默认 100 */
  maxLines?: number;
  /** 是否提取关键行，默认 true */
  keepImportant?: boolean;
  /** 归档目录，设置后截断内容会自动归档 */
  archiveDir?: string;
  /** 自定义摘要生成函数 */
  customSummary?: (lines: string[]) => string;
}

const DEFAULT_MAX_CHARS = 2000;
const DEFAULT_MAX_LINES = 100;
const DEFAULT_ARCHIVE_DIR = path.join(process.cwd(), '.ai-company', 'output-archives');

/**
 * 限制输出长度，自动摘要
 * 
 * @param raw 原始输出
 * @param options 限制选项
 * @returns 结构化输出（summary 进上下文，raw_output 归档）
 */
export function limitOutput(raw: string, options: LimitOptions = {}): OutputLimit {
  const maxChars = options.maxChars ?? DEFAULT_MAX_CHARS;
  const maxLines = options.maxLines ?? DEFAULT_MAX_LINES;
  const archiveDir = options.archiveDir ?? DEFAULT_ARCHIVE_DIR;
  
  const lines = raw.split('\n');
  const lineCount = lines.length;
  const charCount = raw.length;
  
  let truncated = false;
  let processedLines = lines;
  
  // 行数截断：保留前 40% + 后 60%
  if (lines.length > maxLines) {
    truncated = true;
    const keepStart = Math.floor(maxLines * 0.4);
    const keepEnd = Math.floor(maxLines * 0.6);
    processedLines = [
      ...lines.slice(0, keepStart),
      `\n... [truncated: ${lines.length - maxLines} lines removed] ...`,
      ...lines.slice(-keepEnd),
    ];
  }
  
  let processedText = processedLines.join('\n');
  
  // 字符数截断
  if (processedText.length > maxChars) {
    truncated = true;
    processedText = processedText.slice(0, maxChars) + '\n\n... [truncated due to char limit]';
  }
  
  // 提取关键行（错误、警告、成功、命令提示符）
  const importantLines: string[] = [];
  if (options.keepImportant !== false) {
    for (const line of lines) {
      if (
        // 错误/失败
        line.match(/error|fail|exception|❌|fatal|critical/i) ||
        // 警告
        line.match(/warning|warn|⚠️|caution/i) ||
        // 成功
        line.match(/success|pass|✅|ok|done|completed/i) ||
        // 命令提示符/执行标记
        line.match(/^[▶➜\$#]/) ||
        // 文件路径（可能重要）
        line.match(/^[\/~]/) && line.length < 200
      ) {
        // 去重
        if (!importantLines.includes(line)) {
          importantLines.push(line);
        }
      }
    }
  }
  
  // 生成摘要
  let summary: string;
  if (options.customSummary) {
    summary = options.customSummary(lines);
  } else {
    const summaryLines = [
      // 前 5 行
      ...lines.slice(0, 5),
      // 关键行
      ...(importantLines.length > 0 ? ['\n--- Key Points ---', ...importantLines.slice(0, 20)] : []),
      // 后 3 行（如果有足够内容）
      ...(lines.length > 8 ? ['\n--- End ---', ...lines.slice(-3)] : []),
    ];
    summary = summaryLines.join('\n');
  }
  
  // 归档原始输出（如果截断且配置了归档目录）
  let archivePath: string | undefined;
  if (truncated && archiveDir) {
    try {
      if (!fs.existsSync(archiveDir)) {
        fs.mkdirSync(archiveDir, { recursive: true });
      }
      const hash = crypto.createHash('sha256').update(raw).digest('hex').slice(0, 8);
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      archivePath = path.join(archiveDir, `output-${timestamp}-${hash}.txt`);
      fs.writeFileSync(archivePath, raw, 'utf-8');
    } catch (err) {
      // 归档失败不影响主流程，记录日志即可
      console.error('[output-limiter] Archive failed:', err);
    }
  }
  
  return {
    raw_output: raw,
    truncated,
    summary,
    important_lines: importantLines,
    char_count: charCount,
    line_count: lineCount,
    archive_path: archivePath,
  };
}

/**
 * 包装文件读取，自动限制输出
 * 
 * @param filePath 文件路径
 * @param options 限制选项
 * @returns 结构化输出
 */
export function readWithLimit(
  filePath: string,
  options: LimitOptions & { offset?: number; limit?: number } = {}
): OutputLimit {
  const content = fs.readFileSync(filePath, 'utf-8');
  
  // 如果指定了 offset/limit，先截取
  if (typeof options.offset === 'number' || typeof options.limit === 'number') {
    const lines = content.split('\n');
    const start = options.offset ?? 0;
    const end = options.limit ? start + options.limit : undefined;
    const sliced = lines.slice(start, end).join('\n');
    return limitOutput(sliced, options);
  }
  
  return limitOutput(content, options);
}

/**
 * 包装命令执行，自动限制输出
 * 
 * @param command 命令
 * @param options 限制选项
 * @returns 结构化输出
 */
export async function execWithLimit(
  command: string,
  options: LimitOptions = {}
): Promise<OutputLimit> {
  const { exec } = await import('child_process');
  
  return new Promise((resolve, reject) => {
    exec(command, { maxBuffer: 10 * 1024 * 1024, encoding: 'utf-8' }, (error, stdout, stderr) => {
      // 合并 stdout 和 stderr
      let output = stdout || '';
      if (stderr && stderr.trim()) {
        output = output ? `${output}\n\n[STDERR]\n${stderr}` : stderr;
      }
      
      const result = limitOutput(output, options);
      
      if (error) {
        // 执行失败时，在摘要中突出错误信息
        const errorResult: OutputLimit = {
          ...result,
          summary: `[EXEC ERROR] ${error.message}\n\n${result.summary}`,
          important_lines: [`[ERROR] ${error.message}`, ...result.important_lines],
        };
        reject(new Error(errorResult.summary));
      } else {
        resolve(result);
      }
    });
  });
}

/**
 * 从子 agent 输出中提取摘要
 * 
 * @param output 子 agent 完整输出
 * @returns 结构化输出
 */
export function summarizeSubagentOutput(output: string): OutputLimit {
  return limitOutput(output, {
    maxChars: 1500,
    maxLines: 80,
    keepImportant: true,
  });
}
