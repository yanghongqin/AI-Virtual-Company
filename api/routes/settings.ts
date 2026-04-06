/**
 * 设置路由
 */

import { Router, Request, Response } from 'express';
import { settingsService } from '../services/settings-service';
import { diagnosticsService } from '../services/diagnostics-service';

const router = Router();

/**
 * GET /settings
 * 获取设置
 */
router.get('/', async (_req: Request, res: Response) => {
  try {
    const settings = await settingsService.getSettings();
    
    res.json({
      success: true,
      data: settings,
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
 * POST /settings
 * 更新设置
 */
router.post('/', async (req: Request, res: Response) => {
  try {
    const updates = req.body;
    const result = await settingsService.updateSettings(updates);
    
    res.json({
      success: true,
      data: result,
      message: 'Settings updated successfully',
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
 * POST /settings/test
 * 测试设置
 */
router.post('/test', async (req: Request, res: Response) => {
  try {
    const testSettings = req.body;
    const diagnostics = await diagnosticsService.runEnvironmentDiagnostics(testSettings);
    const result = {
      valid: diagnostics.valid,
      checks: diagnostics.checks,
      message: diagnostics.message,
    };
    
    res.json({
      success: true,
      data: result,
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
 * POST /settings/detect-paths
 * 检测常见路径（真实检测，不做前端猜测�? */
router.post('/detect-paths', async (_req: Request, res: Response) => {
  try {
    const result = await settingsService.detectCommonPaths();
    res.json({
      success: true,
      data: result,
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
