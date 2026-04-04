/**
 * AI 虚拟公司 - 会话上下文
 * 用于在多层调用中传递会话信息
 */

export interface CompanyContext {
  sessionKey: string;
  channel: string;
  userId?: string;
  bossId?: string;
}

let currentContext: CompanyContext | null = null;

/**
 * 设置当前会话上下文
 */
export function setContext(context: CompanyContext): void {
  currentContext = context;
}

/**
 * 获取当前会话上下文
 */
export function getContext(): CompanyContext | null {
  return currentContext;
}

/**
 * 在上下文中执行
 */
export function withContext<T>(context: CompanyContext, fn: () => T): T {
  const previous = currentContext;
  currentContext = context;
  try {
    return fn();
  } finally {
    currentContext = previous;
  }
}

/**
 * 清除上下文
 */
export function clearContext(): void {
  currentContext = null;
}

export default {
  setContext,
  getContext,
  withContext,
  clearContext,
};
