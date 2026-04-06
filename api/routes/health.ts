/**
 * 健康检查路由
 */

import { Router, Request, Response } from 'express';

const router = Router();

/**
 * GET /health
 * 健康检查 - 快速判断引擎是否可用
 */
router.get('/', (_req: Request, res: Response) => {
  res.json({
    success: true,
    data: {
      status: 'ok',
      timestamp: Date.now(),
      uptime: process.uptime(),
    },
  });
});

export default router;