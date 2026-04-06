/**
 * 引擎控制路由
 */

import { Router, Request, Response } from 'express';

const router = Router();

/**
 * GET /engine/info
 * 引擎信息
 */
router.get('/info', (_req: Request, res: Response) => {
  res.json({
    success: true,
    data: {
      name: 'AI Virtual Company Engine',
      version: '1.0.0',
      description: '本地 AI 任务编排引擎',
      capabilities: [
        'task-routing',
        'multi-agent-dispatch',
        'event-tracking',
        'archiving',
        'governance',
      ],
      status: 'running',
      timestamp: Date.now(),
    },
  });
});

/**
 * POST /engine/reload
 * 重载配置
 */
router.post('/reload', (_req: Request, res: Response) => {
  // TODO: 实现配置重载
  res.json({
    success: true,
    message: 'Configuration reload requested',
    note: '需要重启引擎才能完全生效',
    timestamp: Date.now(),
  });
});

export default router;