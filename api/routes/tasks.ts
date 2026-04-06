/**
 * 任务路由
 */

import { Router, Request, Response } from 'express';
import { orchestratorService } from '../services/orchestrator-service';

const router = Router();

/**
 * POST /tasks
 * 创建任务
 */
router.post('/', async (req: Request, res: Response) => {
  try {
    const { title, input, taskType, priority, requireArchive, requireMultiAgent } = req.body;
    
    if (!input) {
      return res.status(400).json({
        success: false,
        error: 'input is required',
        timestamp: Date.now(),
      });
    }

    const task = await orchestratorService.createTask({
      title: title || input.slice(0, 50),
      input,
      type: taskType || 'general',
      priority: priority || 'medium',
      requireArchive: requireArchive ?? true,
      requireMultiAgent: requireMultiAgent ?? true,
    });

    res.json({
      success: true,
      data: task,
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

/**
 * GET /tasks
 * 任务列表
 */
router.get('/', async (_req: Request, res: Response) => {
  try {
    const tasks = await orchestratorService.listTasks();
    
    // 【任务 4：排序】按 updatedAt DESC, createdAt DESC 排序
    const sortedTasks = tasks.sort((a, b) => {
      // 先按 updatedAt 倒序
      if (b.updatedAt !== a.updatedAt) {
        return b.updatedAt - a.updatedAt;
      }
      // 再按 createdAt 倒序
      return b.createdAt - a.createdAt;
    });
    
    res.json({
      success: true,
      data: sortedTasks,
      count: sortedTasks.length,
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

/**
 * GET /tasks/:id/events
 * 任务事件流 - 统一路径
 */
router.get('/:id/events', async (req: Request, res: Response) => {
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

/**
 * GET /tasks/:id
 * 任务详情
 */
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const task = await orchestratorService.getTaskDetail(id);
    
    if (!task) {
      return res.status(404).json({
        success: false,
        error: 'Task not found',
        timestamp: Date.now(),
      });
    }
    
    res.json({
      success: true,
      data: task,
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