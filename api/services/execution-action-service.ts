import * as fs from 'fs/promises';
import * as fsSync from 'fs';
import * as os from 'os';
import * as path from 'path';
import { spawnSync } from 'child_process';
import { resolveMainConfigPath } from './config-source';
import type {
  ExecutionActionRecord,
  ExecutionActionRequest,
  ExecutionPermissionMode,
  SubmitActionResult,
  ActionStatus,
} from '../dto/execution-action.dto';

const DEFAULT_MODE: ExecutionPermissionMode = 'approval_required';
const DEFAULT_RESTART_COMMAND = 'openclaw gateway restart';
const STORE_PATH = path.join(os.homedir(), '.openclaw', 'execution-actions.json');

type StorePayload = {
  actions: ExecutionActionRecord[];
};

class ExecutionActionService {
  private actions = new Map<string, ExecutionActionRecord>();
  private loaded = false;

  private normalizeMode(value: unknown): ExecutionPermissionMode {
    return value === 'full_access' ? 'full_access' : DEFAULT_MODE;
  }

  private resolveConfigPath(): string {
    return resolveMainConfigPath().path;
  }

  private readExecutionPermissionModeSync(): ExecutionPermissionMode {
    try {
      const configPath = this.resolveConfigPath();
      const raw = fsSync.readFileSync(configPath, 'utf-8');
      const parsed = JSON.parse(raw) as { executionPermissionMode?: unknown };
      return this.normalizeMode(parsed.executionPermissionMode);
    } catch {
      return DEFAULT_MODE;
    }
  }

  private async ensureLoaded(): Promise<void> {
    if (this.loaded) return;
    this.loaded = true;
    try {
      const raw = await fs.readFile(STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as StorePayload;
      for (const action of parsed.actions || []) {
        this.actions.set(action.actionId, action);
      }
    } catch {
      // ignore on first run
    }
  }

  private async persist(): Promise<void> {
    const payload: StorePayload = {
      actions: Array.from(this.actions.values()).sort((a, b) => b.createdAt - a.createdAt),
    };
    await fs.mkdir(path.dirname(STORE_PATH), { recursive: true });
    await fs.writeFile(STORE_PATH, JSON.stringify(payload, null, 2), 'utf-8');
  }

  private newActionId(): string {
    return `ACT-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }

  private toWorkingDirectory(dir?: string): string {
    if (dir && dir.trim()) return path.resolve(dir);
    return process.cwd();
  }

  private assertStatus(action: ExecutionActionRecord, allowed: ActionStatus[]): void {
    if (!allowed.includes(action.status)) {
      throw new Error(
        `Action ${action.actionId} status is ${action.status}; expected ${allowed.join(' or ')}`
      );
    }
  }

  private async executeAction(action: ExecutionActionRecord): Promise<void> {
    action.status = 'running';
    action.updatedAt = Date.now();
    await this.persist();

    try {
      switch (action.actionType) {
        case 'shell_command': {
          const command = action.command || action.content;
          if (!command?.trim()) {
            throw new Error('Missing command for shell_command action');
          }
          const shell = process.platform === 'win32' ? 'powershell' : 'bash';
          const shellArgs =
            process.platform === 'win32'
              ? ['-NoProfile', '-Command', command]
              : ['-lc', command];
          const result = spawnSync(shell, shellArgs, {
            cwd: action.workingDirectory,
            encoding: 'utf8',
            timeout: 120_000,
          });
          if (result.status !== 0) {
            throw new Error(result.stderr?.trim() || `Command failed with code ${result.status}`);
          }
          action.result = result.stdout?.trim() || 'ok';
          break;
        }
        case 'file_write': {
          const filePath = action.filePath || action.content;
          if (!filePath?.trim()) {
            throw new Error('Missing filePath for file_write action');
          }
          const resolved = path.isAbsolute(filePath)
            ? filePath
            : path.join(action.workingDirectory, filePath);
          await fs.mkdir(path.dirname(resolved), { recursive: true });
          await fs.writeFile(resolved, action.fileContent ?? '', 'utf-8');
          action.result = `wrote ${resolved}`;
          break;
        }
        case 'file_delete': {
          const filePath = action.filePath || action.content;
          if (!filePath?.trim()) {
            throw new Error('Missing filePath for file_delete action');
          }
          const resolved = path.isAbsolute(filePath)
            ? filePath
            : path.join(action.workingDirectory, filePath);
          await fs.rm(resolved, { recursive: true, force: true });
          action.result = `deleted ${resolved}`;
          break;
        }
        case 'service_restart': {
          const restartCommand = action.restartCommand || DEFAULT_RESTART_COMMAND;
          const shell = process.platform === 'win32' ? 'powershell' : 'bash';
          const shellArgs =
            process.platform === 'win32'
              ? ['-NoProfile', '-Command', restartCommand]
              : ['-lc', restartCommand];
          const result = spawnSync(shell, shellArgs, {
            cwd: action.workingDirectory,
            encoding: 'utf8',
            timeout: 120_000,
          });
          if (result.status !== 0) {
            throw new Error(result.stderr?.trim() || `Restart failed with code ${result.status}`);
          }
          action.result = result.stdout?.trim() || 'restart triggered';
          break;
        }
        default:
          throw new Error(`Unsupported action type: ${String(action.actionType)}`);
      }

      action.status = 'completed';
      action.updatedAt = Date.now();
      await this.persist();
    } catch (error) {
      action.status = 'failed';
      action.updatedAt = Date.now();
      action.error = error instanceof Error ? error.message : String(error);
      await this.persist();
      throw error;
    }
  }

  async submitAction(request: ExecutionActionRequest): Promise<SubmitActionResult> {
    await this.ensureLoaded();
    const mode = this.readExecutionPermissionModeSync();
    const now = Date.now();
    const action: ExecutionActionRecord = {
      actionId: this.newActionId(),
      actionType: request.actionType,
      content: request.content,
      workingDirectory: this.toWorkingDirectory(request.workingDirectory),
      riskLevel: request.riskLevel || (request.actionType === 'service_restart' ? 'critical' : 'high'),
      createdAt: now,
      updatedAt: now,
      status: mode === 'approval_required' ? 'pending_approval' : 'running',
      mode,
      command: request.command,
      filePath: request.filePath,
      fileContent: request.fileContent,
      restartCommand: request.restartCommand,
    };

    this.actions.set(action.actionId, action);
    await this.persist();

    if (mode === 'approval_required') {
      return { requiresApproval: true, action };
    }

    await this.executeAction(action);
    return { requiresApproval: false, action };
  }

  async approveAction(actionId: string): Promise<ExecutionActionRecord> {
    await this.ensureLoaded();
    const action = this.actions.get(actionId);
    if (!action) throw new Error(`Action not found: ${actionId}`);
    this.assertStatus(action, ['pending_approval']);
    await this.executeAction(action);
    return action;
  }

  async cancelAction(actionId: string): Promise<ExecutionActionRecord> {
    await this.ensureLoaded();
    const action = this.actions.get(actionId);
    if (!action) throw new Error(`Action not found: ${actionId}`);
    this.assertStatus(action, ['pending_approval', 'running']);
    action.status = 'cancelled';
    action.updatedAt = Date.now();
    await this.persist();
    return action;
  }

  async getAction(actionId: string): Promise<ExecutionActionRecord | null> {
    await this.ensureLoaded();
    return this.actions.get(actionId) || null;
  }

  async listActions(status?: ActionStatus): Promise<ExecutionActionRecord[]> {
    await this.ensureLoaded();
    const list = Array.from(this.actions.values()).sort((a, b) => b.createdAt - a.createdAt);
    if (!status) return list;
    return list.filter((action) => action.status === status);
  }
}

export const executionActionService = new ExecutionActionService();
