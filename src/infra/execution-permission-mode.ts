import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export type ExecutionPermissionMode = "approval_required" | "full_access";
export type ExecutionRiskLevel = "high" | "critical";
export type HighRiskActionType =
  | "shell_command"
  | "file_write"
  | "file_delete"
  | "service_restart";

export type HighRiskActionRequest = {
  actionType: HighRiskActionType;
  content: string;
  workingDirectory?: string;
  riskLevel?: ExecutionRiskLevel;
};

export type HighRiskActionDecision = {
  mode: ExecutionPermissionMode;
  requiresApproval: boolean;
  actionType: HighRiskActionType;
  riskLevel: ExecutionRiskLevel;
};

export type RequiresApprovalPayload = {
  actionId: string;
  actionType: HighRiskActionType;
  content: string;
  workingDirectory: string;
  riskLevel: ExecutionRiskLevel;
  createdAt: number;
  mode: ExecutionPermissionMode;
};

const DEFAULT_MODE: ExecutionPermissionMode = "approval_required";
const CONFIG_CACHE_TTL_MS = 1000;
const REQUIRES_APPROVAL_PREFIX = "EXECUTION_REQUIRES_APPROVAL";

let cachedMode: ExecutionPermissionMode = DEFAULT_MODE;
let cachedAtMs = 0;

function normalizeExecutionPermissionMode(value: unknown): ExecutionPermissionMode {
  return value === "full_access" ? "full_access" : DEFAULT_MODE;
}

function resolveOpenclawConfigPath(): string {
  const preferred = process.env.OPENCLAW_CONFIG_PATH?.trim();
  if (preferred) {
    return preferred;
  }
  return path.join(os.homedir(), ".openclaw", "openclaw.json");
}

function loadModeFromConfigSync(): ExecutionPermissionMode {
  const configPath = resolveOpenclawConfigPath();
  try {
    const raw = fs.readFileSync(configPath, "utf8");
    const parsed = JSON.parse(raw) as { executionPermissionMode?: unknown };
    return normalizeExecutionPermissionMode(parsed.executionPermissionMode);
  } catch {
    return DEFAULT_MODE;
  }
}

export function getExecutionPermissionModeSync(opts?: { forceRefresh?: boolean }): ExecutionPermissionMode {
  const now = Date.now();
  if (!opts?.forceRefresh && now - cachedAtMs < CONFIG_CACHE_TTL_MS) {
    return cachedMode;
  }
  cachedMode = loadModeFromConfigSync();
  cachedAtMs = now;
  return cachedMode;
}

export function evaluateHighRiskActionSync(request: HighRiskActionRequest): HighRiskActionDecision {
  const mode = getExecutionPermissionModeSync();
  return {
    mode,
    requiresApproval: mode === "approval_required",
    actionType: request.actionType,
    riskLevel: request.riskLevel ?? "high",
  };
}

export function buildRequiresApprovalPayload(request: HighRiskActionRequest): RequiresApprovalPayload {
  const decision = evaluateHighRiskActionSync(request);
  return {
    actionId: `ACT-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    actionType: request.actionType,
    content: request.content,
    workingDirectory: request.workingDirectory || process.cwd(),
    riskLevel: decision.riskLevel,
    createdAt: Date.now(),
    mode: decision.mode,
  };
}

export function createRequiresApprovalError(request: HighRiskActionRequest): Error {
  const payload = buildRequiresApprovalPayload(request);
  const err = new Error(`${REQUIRES_APPROVAL_PREFIX}:${JSON.stringify(payload)}`);
  err.name = "ExecutionApprovalRequiredError";
  return err;
}

export function isRequiresApprovalError(error: unknown): boolean {
  return (
    error instanceof Error &&
    typeof error.message === "string" &&
    error.message.startsWith(`${REQUIRES_APPROVAL_PREFIX}:`)
  );
}

