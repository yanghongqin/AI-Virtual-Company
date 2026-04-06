import { Router, type Request, type Response } from 'express';
import type { ActionStatus, ExecutionActionRequest } from '../dto/execution-action.dto';
import { executionActionService } from '../services/execution-action-service';

const router = Router();

function ok(res: Response, data: unknown, status = 200): Response {
  return res.status(status).json({
    success: true,
    data,
    timestamp: Date.now(),
  });
}

function fail(res: Response, error: unknown, status = 400): Response {
  const message = error instanceof Error ? error.message : String(error);
  return res.status(status).json({
    success: false,
    error: message,
    timestamp: Date.now(),
  });
}

function normalizeStatus(input: unknown): ActionStatus | undefined {
  if (
    input === 'pending_approval' ||
    input === 'running' ||
    input === 'completed' ||
    input === 'failed' ||
    input === 'cancelled'
  ) {
    return input;
  }
  return undefined;
}

router.post('/submit', async (req: Request, res: Response) => {
  try {
    const body = req.body as Partial<ExecutionActionRequest>;
    if (!body?.actionType || !body?.content) {
      return fail(res, 'Missing required fields: actionType, content', 400);
    }
    const result = await executionActionService.submitAction(body as ExecutionActionRequest);
    return ok(res, result, 201);
  } catch (error) {
    return fail(res, error, 400);
  }
});

router.post('/:actionId/approve', async (req: Request, res: Response) => {
  try {
    const actionId = req.params.actionId;
    if (!actionId) {
      return fail(res, 'Missing actionId', 400);
    }
    const action = await executionActionService.approveAction(actionId);
    return ok(res, action);
  } catch (error) {
    const status = error instanceof Error && /not found/i.test(error.message) ? 404 : 400;
    return fail(res, error, status);
  }
});

router.post('/:actionId/cancel', async (req: Request, res: Response) => {
  try {
    const actionId = req.params.actionId;
    if (!actionId) {
      return fail(res, 'Missing actionId', 400);
    }
    const action = await executionActionService.cancelAction(actionId);
    return ok(res, action);
  } catch (error) {
    const status = error instanceof Error && /not found/i.test(error.message) ? 404 : 400;
    return fail(res, error, status);
  }
});

router.get('/:actionId', async (req: Request, res: Response) => {
  try {
    const actionId = req.params.actionId;
    if (!actionId) {
      return fail(res, 'Missing actionId', 400);
    }
    const action = await executionActionService.getAction(actionId);
    if (!action) {
      return fail(res, `Action not found: ${actionId}`, 404);
    }
    return ok(res, action);
  } catch (error) {
    return fail(res, error, 400);
  }
});

router.get('/', async (req: Request, res: Response) => {
  try {
    const status = normalizeStatus(req.query.status);
    const actions = await executionActionService.listActions(status);
    return ok(res, actions);
  } catch (error) {
    return fail(res, error, 400);
  }
});

export default router;
