/**
 * 事件路由
 */

import { Router, Request, Response } from 'express';
import { orchestratorService } from '../services/orchestrator-service';

const router = Router();

/**
 * GET /tasks/:id/events
 * 任务事件流
 */
router.get('/tasks/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const events = await orchestratorService.getTaskEvents(id);
    
    res.json({
      success: true,
      data: events,
      count: events.length,
      timestamp: Date.now(),
    });
  } catch (error) {
    res.json({
      success: false,
      error: (error as Error).message,
      timestamp: Date.now(),
    });
  }
});

export default router;