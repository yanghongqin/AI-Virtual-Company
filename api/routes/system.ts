/**
 * System status route
 */

import { Router, Request, Response } from 'express';
import * as fs from 'fs';
import * as path from 'path';
import { diagnosticsService } from '../services/diagnostics-service';
import { orchestratorService } from '../services/orchestrator-service';
import { settingsService } from '../services/settings-service';

const router = Router();

function readVersion(): string {
  try {
    const pkgPath = path.resolve(process.cwd(), 'package.json');
    if (!fs.existsSync(pkgPath)) return 'unknown';
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8')) as { version?: string };
    return pkg.version || 'unknown';
  } catch {
    return 'unknown';
  }
}

router.get('/status', async (_req: Request, res: Response) => {
  try {
    const [diagnostics, settings] = await Promise.all([
      diagnosticsService.runEnvironmentDiagnostics(),
      settingsService.getSettings(),
    ]);
    const runtime = orchestratorService.getRuntimeStatus();

    const engineStatus = diagnostics.services.api.online && diagnostics.checks.openclawConfig.valid
      ? 'online'
      : diagnostics.services.api.online
      ? 'degraded'
      : 'offline';

    res.json({
      success: true,
      data: {
        engineStatus,
        orchestratorReady: runtime.initialized,
        configLoaded: diagnostics.checks.openclawConfig.valid,
        archivePathValid: diagnostics.checks.archivePath.valid,
        logPathValid: diagnostics.checks.logPath.valid,
        defaultModel: settings.defaultModel || '',
        multiAgentEnabled: settings.multiAgentEnabled,
        executionPermissionMode: diagnostics.execution.permissionMode,
        pendingApprovalCount: diagnostics.execution.pendingApprovalCount,
        configSource: {
          path: diagnostics.configSource.path,
          source: diagnostics.configSource.source,
        },
        orchestrator: {
          initialized: runtime.initialized,
          loadedAgentCount: runtime.loadedAgentCount,
          loadedTaskCount: runtime.loadedTaskCount,
          updatedAt: runtime.updatedAt,
        },
        checks: diagnostics.checks,
        issues: diagnostics.steps
          .flatMap((step) => step.items)
          .filter((item) => item.status !== 'pass')
          .map((item) => ({ key: item.key, error: item.detail })),
        version: readVersion(),
        timestamp: diagnostics.generatedAt,
      },
    });
  } catch (error) {
    res.json({
      success: false,
      error: (error as Error).message,
      timestamp: Date.now(),
    });
  }
});

router.get('/diagnostics', async (_req: Request, res: Response) => {
  try {
    const diagnostics = await diagnosticsService.runEnvironmentDiagnostics();
    res.json({
      success: true,
      data: diagnostics,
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