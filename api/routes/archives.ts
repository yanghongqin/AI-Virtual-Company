/**
 * 档案路由
 */

import { Router, Request, Response } from 'express';
import { archiveService } from '../services/archive-service';

const router = Router();

/**
 * GET /archives
 * 档案列表
 */
router.get('/', async (_req: Request, res: Response) => {
  try {
    const result = await archiveService.listArchives();
    
    res.json({
      success: true,
      data: result.archives,
      count: result.archives.length,
      total: result.total,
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
 * GET /archives/:id
 * 档案详情
 */
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
    const archive = await archiveService.getArchiveDetail(id);
    
    if (!archive) {
      return res.status(404).json({
        success: false,
        error: 'Archive not found',
        timestamp: Date.now(),
      });
    }
    
    res.json({
      success: true,
      data: archive,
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