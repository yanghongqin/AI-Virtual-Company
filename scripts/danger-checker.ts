/**
 * 危险命令检测器 - TypeScript 版本
 * 用于 Node.js 环境的命令安全检查
 */

// 极度危险模式 - 禁止执行
const CRITICAL_PATTERNS: RegExp[] = [
  /^rm\s+-rf\s+\//,
  /^rm\s+-rf\s+~/,
  /^rm\s+-rf\s+\.\./,
  /^rm\s+-rf\s+\*$/,
  /^rm\s+-rf\s+\/home/i,
  /^rm\s+-rf\s+\/users/i,
  /^mkfs/,
  /^dd\s+if=.*of=\/dev\//,
  /^>\s*\/dev\/sd/,
  /^chmod\s+-R\s+777\s+\//,
  /^chown\s+-R\s+.*\s+\//,
  /:\(\)\s*\{\s*:\|:\s*&\s*\}\s*;:/,
];

// 高度危险模式 - 需确认
const HIGH_DANGER_PATTERNS: RegExp[] = [
  /^rm\s+-rf\s+\S+/,
  /^git\s+clean\s+-fd/,
  /^git\s+reset\s+--hard/,
  /^git\s+push.*--force/,
  /^find\s+.*-delete/,
  /^xargs\s+rm/,
  /^truncate\s+-s\s+0/,
  /^DROP\s+DATABASE/i,
  /^DROP\s+TABLE/i,
  /^TRUNCATE\s+TABLE/i,
  /^DELETE\s+FROM/i,
  /^curl.*\|\s*(bash|sh)/,
  /^wget.*\|\s*(bash|sh)/,
  /^redis-cli\s+FLUSH/i,
  /^docker\s+(rm|rmi)\s+-f/,
  /^kubectl\s+delete\s+(namespace|--all)/,
  /^terraform\s+destroy/,
];

// 中度危险模式 - 记录警告
const MEDIUM_DANGER_PATTERNS: RegExp[] = [
  /^rm\s+\S+/,
  /^kill\s+-9/,
  /^apt(\-get)?\s+remove/,
  /^npm\s+uninstall/,
  /^pip\s+uninstall/,
  /^docker\s+system\s+prune/,
];

export type DangerLevel = 'critical' | 'high' | 'medium' | 'safe';

export interface DangerCheckResult {
  level: DangerLevel;
  blocked: boolean;
  message: string;
  pattern?: string;
}

export function checkDanger(command: string): DangerCheckResult {
  // 检查极度危险
  for (const pattern of CRITICAL_PATTERNS) {
    if (pattern.test(command)) {
      return {
        level: 'critical',
        blocked: true,
        message: `🚨 [CRITICAL] 检测到极度危险命令！禁止执行！`,
        pattern: pattern.source,
      };
    }
  }
  
  // 检查高度危险
  for (const pattern of HIGH_DANGER_PATTERNS) {
    if (pattern.test(command)) {
      return {
        level: 'high',
        blocked: true,
        message: `⚠️ [HIGH] 检测到高度危险命令！需要人工确认！`,
        pattern: pattern.source,
      };
    }
  }
  
  // 检查中度危险
  for (const pattern of MEDIUM_DANGER_PATTERNS) {
    if (pattern.test(command)) {
      return {
        level: 'medium',
        blocked: false,
        message: `⚡ [MEDIUM] 检测到中度危险命令，已记录`,
        pattern: pattern.source,
      };
    }
  }
  
  return {
    level: 'safe',
    blocked: false,
    message: '✅ [SAFE] 命令安全',
  };
}

export default {
  checkDanger,
  CRITICAL_PATTERNS,
  HIGH_DANGER_PATTERNS,
  MEDIUM_DANGER_PATTERNS,
};