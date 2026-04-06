/**
 * Chat SSE 路由
 * 提供聊天流式事件推送和秘书调度逻辑
 */

import { Router, Request, Response } from 'express'
import { orchestratorService } from '../services/orchestrator-service'

const router = Router()

// 存储活跃会话的事件发送器
const activeSessions: Map<
  string,
  {
    res: Response
    sendEvent: (type: string, data: any) => void
  }
> = new Map()

// 定义事件类型
interface ChatEvent {
  type: string
  message?: string
  content?: string
  agentId?: string
  agentName?: string
  timestamp?: number
  [key: string]: any
}

// ============================================
// 路由类型定义
// ============================================

type RouteType = 'DEFAULT' | 'SECRETARY' | 'DIRECT_AGENT'

interface RouteResult {
  routeType: RouteType
  outputMode: 'secretary' | 'direct'
  error?: string
  targetAgentId?: string
}

// ============================================
// Agent ID 映射
// ============================================

const SECRETARY_AGENT_IDS = new Set(['secretary', 'main', 'agent-main', 'huazhishu'])

function isSecretaryAgentId(agentId: string): boolean {
  return SECRETARY_AGENT_IDS.has(agentId)
}

// ============================================
// 任务 1：路由规则判定函数
// ============================================

/**
 * 根据 mentions 确定路由类型
 * @param mentions - 提及的 agent 列表 [{agentId, agentName}]
 * @returns 路由结果
 */
function determineRouteType(mentions?: Array<{ agentId: string; agentName: string }>): RouteResult {
  // 无 mentions 或空数组 → DEFAULT
  if (!mentions || mentions.length === 0) {
    return {
      routeType: 'DEFAULT',
      outputMode: 'secretary',
    }
  }

  // 提取所有 agentId
  const agentIds = mentions.map(m => m.agentId).filter(Boolean)
  
  // 检查是否包含秘书
  const hasSecretary = agentIds.some(isSecretaryAgentId)

  // 检查是否包含非秘书的 agent（不再硬编码白名单）
  const directAgents = agentIds.filter(id => !isSecretaryAgentId(id))
  const hasDirectAgent = directAgents.length > 0

  // 规则 1：同时 @秘书 和 @直连 agent → 报错
  if (hasSecretary && hasDirectAgent) {
    return {
      routeType: 'DEFAULT',
      outputMode: 'secretary',
      error: '只能指定一个执行 agent',
    }
  }

  // 规则 2：同时 @多个直连 agent → 报错
  if (directAgents.length > 1) {
    return {
      routeType: 'DEFAULT',
      outputMode: 'secretary',
      error: '只能指定一个执行 agent',
    }
  }

  // 规则 3：mentions 包含单个非 secretary agent → DIRECT_AGENT
  if (hasDirectAgent) {
    return {
      routeType: 'DIRECT_AGENT',
      outputMode: 'direct',
      targetAgentId: directAgents[0],
    }
  }

  // 规则 3：mentions 只包含 secretary → SECRETARY
  if (hasSecretary) {
    return {
      routeType: 'SECRETARY',
      outputMode: 'secretary',
    }
  }

  // 默认情况（只有未知 agent）→ DEFAULT
  return {
    routeType: 'DEFAULT',
    outputMode: 'secretary',
  }
}

// POST /chat/message - 接收用户消息并调度
router.post('/message', async (req: Request, res: Response) => {
  try {
    const { content, mentions, sessionId } = req.body

    // 验证必要参数
    if (!content || !sessionId) {
      return res.status(400).json({
        success: false,
        message: '缺少必要参数：content 或 sessionId',
      })
    }

    // 【任务 2：调试日志】打印原始请求 body
    console.log('[DEBUG] 原始请求 body:', JSON.stringify(req.body, null, 2))
    console.log('[DEBUG] mentions:', JSON.stringify(mentions, null, 2))

    // 任务 1：使用路由规则判定
    const routeResult = determineRouteType(mentions)

    // 【任务 2：调试日志】打印路由类型
    console.log('[DEBUG] routeType:', routeResult.routeType)
    console.log('[DEBUG] targetAgentId:', routeResult.targetAgentId)

    // 检查是否有路由错误
    if (routeResult.error) {
      return res.status(400).json({
        success: false,
        message: routeResult.error,
      })
    }

    console.log(`[Chat] 路由类型：${routeResult.routeType}, 输出模式：${routeResult.outputMode}`)

    // 创建会话事件发送器（用于后续 SSE 推送）
    // 注意：实际的 sendEvent 会在 SSE 连接建立时设置
    // 这里只是占位，实际集成 orchestrator 时需要回调

    // 返回调度结果
    res.json({
      success: true,
      data: {
        sessionId,
        routeType: routeResult.routeType,
        outputMode: routeResult.outputMode,
        targetAgentId: routeResult.targetAgentId,
        message: '消息已接收，正在处理',
      },
    })

    // 触发后续处理：调用 orchestrator 调度
    // 注意：如果 SSE 连接未建立，事件会被暂存在 orchestrator 的 pendingEvents 队列中
    // 当 SSE 连接建立时（registerSessionCallback），会先发送暂存的事件
    orchestratorService.dispatchChatMessage(
      content,
      mentions,
      sessionId,
      routeResult.routeType,
      routeResult.targetAgentId
    );
  } catch (error) {
    console.error('[Chat] 处理消息失败:', error)
    res.status(500).json({
      success: false,
      message: error instanceof Error ? error.message : '服务器内部错误',
    })
  }
})

// GET /chat/stream/:sessionId - SSE 事件流
router.get('/stream/:sessionId', async (req: Request, res: Response) => {
  const sessionId = Array.isArray(req.params.sessionId)
    ? req.params.sessionId[0]
    : req.params.sessionId

  console.log(`[Chat] SSE 连接建立，sessionId: ${sessionId}`)

  // 设置 SSE 响应头
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
    'Access-Control-Allow-Origin': '*',
    'X-Accel-Buffering': 'no', // Nginx: 禁用缓冲
  })

  // 发送事件辅助函数
  const sendEvent = (type: string, data: any) => {
    const event: ChatEvent = {
      type,
      timestamp: Date.now(),
      ...data,
    }
    res.write(`data: ${JSON.stringify(event)}\n\n`)
  }

  // 注册会话
  activeSessions.set(sessionId, { res, sendEvent })

  // 发送初始连接成功事件
  sendEvent('connected', { message: 'SSE 连接已建立' })

  // 注册 orchestrator 回调
  orchestratorService.registerSessionCallback(sessionId, (type, data) => {
    sendEvent(type, data);
  });

  // 心跳保持连接
  const keepAlive = setInterval(() => {
    res.write(': heartbeat\n\n')
  }, 30000)

  // 连接关闭时清理
  req.on('close', () => {
    console.log(`[Chat] SSE 连接关闭，sessionId: ${sessionId}`)
    clearInterval(keepAlive)
    activeSessions.delete(sessionId)
    orchestratorService.unregisterSessionCallback(sessionId)
  })

  req.on('error', (error) => {
    console.error('[Chat] SSE 连接错误:', error)
    clearInterval(keepAlive)
    activeSessions.delete(sessionId)
    orchestratorService.unregisterSessionCallback(sessionId)
  })
})

// 导出向指定会话发送事件的函数（供 orchestrator 使用）
export function sendEventToSession(sessionId: string, type: string, data: any) {
  const session = activeSessions.get(sessionId)
  if (session) {
    session.sendEvent(type, data)
    return true
  }
  return false
}

// 导出路由判定函数（供 orchestrator 使用）
export { determineRouteType }

export default router
