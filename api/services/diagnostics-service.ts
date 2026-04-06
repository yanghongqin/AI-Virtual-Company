import * as fs from 'fs/promises';
import * as fsSync from 'fs';
import * as net from 'net';
import * as path from 'path';
import { spawnSync } from 'child_process';
import { settingsService } from './settings-service';
import { resolveMainConfigPath } from './config-source';
import { executionActionService } from './execution-action-service';
import { orchestratorService } from './orchestrator-service';

type StepStatus = 'pass' | 'warning' | 'fail';

type DiagnosticsItem = {
  key: string;
  label: string;
  status: StepStatus;
  detail: string;
  value?: string;
};

type DiagnosticsStep = {
  id: 'paths' | 'configFile' | 'runtime' | 'executionChain' | 'summary';
  title: string;
  status: StepStatus;
  items: DiagnosticsItem[];
};

export type DiagnosticsPayload = {
  generatedAt: number;
  configSource: {
    path: string;
    source: string;
    exists: boolean;
    readable: boolean;
    writable: boolean;
    jsonValid: boolean;
    lastLoadedAt: number | null;
    lastSavedAt: number | null;
  };
  checks: {
    openclawPath: { valid: boolean; error?: string };
    workspacePath: { valid: boolean; error?: string };
    archivePath: { valid: boolean; error?: string };
    logPath: { valid: boolean; error?: string };
    apiConnection: { valid: boolean; error?: string };
    companyConfig: { valid: boolean; error?: string };
    openclawConfig: { valid: boolean; error?: string };
  };
  steps: DiagnosticsStep[];
  services: {
    api: { online: boolean; detail: string };
    gateway: { online: boolean; detail: string; endpoint?: string };
    cli: { available: boolean; detail: string };
  };
  agents: Array<{
    id: string;
    name: string;
    enabled: boolean;
    provider: string;
    model: string;
    providerResolved: boolean;
    modelResolved: boolean;
  }>;
  execution: {
    permissionMode: 'approval_required' | 'full_access';
    pendingApprovalCount: number;
    runMode: 'real' | 'mock';
    runModeReason: string;
  };
  recentExecution: {
    taskId: string;
    status: string;
    routeMode?: string;
    agent?: string;
    updatedAt: number;
    error?: string;
  } | null;
  effectivePolicy: Array<{
    key: string;
    label: string;
    mode: 'instant' | 'reload' | 'restart';
    reason: string;
  }>;
  valid: boolean;
  message: string;
};

const GATEWAY_PORT_CANDIDATES = [18789, 19001];

async function exists(target: string): Promise<boolean> {
  try {
    await fs.access(target, fsSync.constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

async function canRead(target: string): Promise<boolean> {
  try {
    await fs.access(target, fsSync.constants.R_OK);
    return true;
  } catch {
    return false;
  }
}

async function canWrite(target: string): Promise<boolean> {
  try {
    await fs.access(target, fsSync.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

function summarizeStatus(items: DiagnosticsItem[]): StepStatus {
  if (items.some((item) => item.status === 'fail')) return 'fail';
  if (items.some((item) => item.status === 'warning')) return 'warning';
  return 'pass';
}

function probePort(host: string, port: number, timeout = 800): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let settled = false;

    const done = (ok: boolean) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(ok);
    };

    socket.setTimeout(timeout);
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
    socket.connect(port, host);
  });
}

function inferProvider(model: string): string | undefined {
  if (!model) return undefined;
  if (model.startsWith('modelstudio/')) return 'modelstudio';
  if (model.startsWith('openai/')) return 'openai';
  if (model.startsWith('anthropic/')) return 'anthropic';
  return undefined;
}

export class DiagnosticsService {
  async runEnvironmentDiagnostics(
    input?: Partial<Awaited<ReturnType<typeof settingsService.getSettings>>>
  ): Promise<DiagnosticsPayload> {
    const generatedAt = Date.now();
    const settings = {
      ...(await settingsService.getSettings()),
      ...(input || {}),
    };

    const mainConfig = resolveMainConfigPath();
    const configPath = settings.openclawConfigPath || mainConfig.path;

    let openclawParsed: any = null;
    let openclawJsonValid = false;

    const configExists = await exists(configPath);
    const configReadable = configExists ? await canRead(configPath) : false;
    const configWritable = configExists
      ? await canWrite(configPath)
      : await canWrite(path.dirname(configPath));

    if (configExists && configReadable) {
      try {
        const raw = await fs.readFile(configPath, 'utf-8');
        openclawParsed = JSON.parse(raw);
        openclawJsonValid = true;
      } catch {
        openclawJsonValid = false;
      }
    }

    let cfgStat: fsSync.Stats | null = null;
    if (configExists) {
      try {
        cfgStat = await fs.stat(configPath);
      } catch {
        cfgStat = null;
      }
    }

    const pathItems: DiagnosticsItem[] = [];
    const pathsToCheck = [
      { key: 'openclawPath', label: 'OpenClaw 路径', value: settings.openclawPath },
      { key: 'workspacePath', label: 'Workspace 路径', value: settings.workspacePath },
      { key: 'archivePath', label: 'Archive 路径', value: settings.archivePath },
      { key: 'logPath', label: 'Log 路径', value: settings.logPath },
    ];

    for (const target of pathsToCheck) {
      const ok = target.value ? await exists(target.value) : false;
      pathItems.push({
        key: target.key,
        label: target.label,
        status: ok ? 'pass' : 'fail',
        detail: ok ? '路径可访问' : '路径不存在或不可访问',
        value: target.value,
      });
    }

    const cfgItems: DiagnosticsItem[] = [
      {
        key: 'openclawConfig.exists',
        label: 'openclaw.json 存在',
        status: configExists ? 'pass' : 'fail',
        detail: configExists ? '配置文件存在' : '配置文件不存在',
        value: configPath,
      },
      {
        key: 'openclawConfig.readable',
        label: 'openclaw.json 可读',
        status: configReadable ? 'pass' : 'fail',
        detail: configReadable ? '可读取配置文件' : '无法读取配置文件',
      },
      {
        key: 'openclawConfig.writable',
        label: 'openclaw.json 可写',
        status: configWritable ? 'pass' : 'fail',
        detail: configWritable ? '可写入配置文件' : '无法写入配置文件',
      },
      {
        key: 'openclawConfig.jsonValid',
        label: 'openclaw.json 格式',
        status: openclawJsonValid ? 'pass' : 'fail',
        detail: openclawJsonValid ? 'JSON 格式合法' : 'JSON 格式非法',
      },
    ];

    const apiHealthUrl = `${(settings.apiBaseUrl || 'http://localhost:3100').replace(/\/+$/, '')}/health`;
    let apiOnline = false;
    let apiDetail = '不可连接';
    try {
      const response = await fetch(apiHealthUrl, {
        method: 'GET',
        signal: AbortSignal.timeout(3500),
      });
      const payload: any = response.ok ? await response.json().catch(() => null) : null;
      apiOnline = response.ok && !!payload?.success;
      apiDetail = apiOnline ? `在线 (${apiHealthUrl})` : `HTTP ${response.status}`;
    } catch (error) {
      apiDetail = (error as Error).message;
    }

    let gatewayOnline = false;
    let gatewayEndpoint = '';
    for (const port of GATEWAY_PORT_CANDIDATES) {
      const ok = await probePort('127.0.0.1', port);
      if (ok) {
        gatewayOnline = true;
        gatewayEndpoint = `ws://127.0.0.1:${port}`;
        break;
      }
    }

    const cliResult = spawnSync(
      'bash',
      ['-lc', 'command -v openclaw >/dev/null 2>&1 && openclaw --version'],
      { encoding: 'utf8', timeout: 4000 }
    );
    const cliAvailable = cliResult.status === 0;
    const cliDetail = cliAvailable
      ? (cliResult.stdout || '').trim() || 'openclaw CLI 可用'
      : (cliResult.stderr || 'openclaw CLI 不可用').trim();

    const runtimeItems: DiagnosticsItem[] = [
      {
        key: 'runtime.api',
        label: 'API 服务',
        status: apiOnline ? 'pass' : 'fail',
        detail: apiDetail,
      },
      {
        key: 'runtime.gateway',
        label: 'Gateway 服务',
        status: gatewayOnline ? 'pass' : 'warning',
        detail: gatewayOnline ? `在线 (${gatewayEndpoint})` : '未探测到默认端口 18789/19001',
      },
      {
        key: 'runtime.cli',
        label: 'OpenClaw CLI',
        status: cliAvailable ? 'pass' : 'warning',
        detail: cliDetail,
      },
    ];

    const agentsRaw = Array.isArray(openclawParsed?.agents?.list)
      ? openclawParsed.agents.list
      : [];
    const agents = agentsRaw.map((agent: any) => {
      const provider = typeof agent.provider === 'string' ? agent.provider : inferProvider(agent.model || '') || '';
      return {
        id: agent.id || '',
        name: agent.name || '',
        enabled: agent.disabled !== true,
        provider,
        model: agent.model || '',
        providerResolved: !!provider,
        modelResolved: typeof agent.model === 'string' && agent.model.length > 0,
      };
    });

    const unresolvedAgents = agents.filter((agent) => !agent.providerResolved || !agent.modelResolved);

    const mockFlag = Boolean(
      openclawParsed?.mockMode === true ||
      openclawParsed?.simulate === true ||
      openclawParsed?.dryRun === true
    );

    const pendingApproval = await executionActionService.listActions('pending_approval');

    const executionItems: DiagnosticsItem[] = [
      {
        key: 'execution.mode',
        label: '执行模式',
        status: mockFlag ? 'warning' : 'pass',
        detail: mockFlag ? '检测到 mock/simulate/dryRun 标记' : '真实执行模式',
      },
      {
        key: 'execution.permission',
        label: '权限模式',
        status: 'pass',
        detail: settings.executionPermissionMode === 'full_access' ? '完全访问权限' : '默认权限（审批）',
      },
      {
        key: 'execution.providerModel',
        label: 'Provider/Model 解析',
        status: unresolvedAgents.length > 0 ? 'warning' : 'pass',
        detail: unresolvedAgents.length > 0
          ? `有 ${unresolvedAgents.length} 个 Agent 缺少 provider/model`
          : '所有 Agent 均可解析 provider/model',
      },
    ];

    const tasks = await orchestratorService.listTasks();
    const recentTask = tasks.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))[0];

    const steps: DiagnosticsStep[] = [
      {
        id: 'paths',
        title: 'Step 1: 基础路径检测',
        status: summarizeStatus(pathItems),
        items: pathItems,
      },
      {
        id: 'configFile',
        title: 'Step 2: 配置文件检测',
        status: summarizeStatus(cfgItems),
        items: cfgItems,
      },
      {
        id: 'runtime',
        title: 'Step 3: 运行环境检测',
        status: summarizeStatus(runtimeItems),
        items: runtimeItems,
      },
      {
        id: 'executionChain',
        title: 'Step 4: 执行链路检测',
        status: summarizeStatus(executionItems),
        items: executionItems,
      },
    ];

    const overallStatus = summarizeStatus(steps.flatMap((step) => step.items));
    const summaryItems: DiagnosticsItem[] = [
      {
        key: 'summary.result',
        label: '总体结果',
        status: overallStatus,
        detail: overallStatus === 'pass'
          ? '全部核心检测通过'
          : overallStatus === 'warning'
          ? '核心检测通过，但存在警告项'
          : '存在阻塞项，需要先修复',
      },
      {
        key: 'summary.pendingApproval',
        label: '待审批动作',
        status: pendingApproval.length > 0 ? 'warning' : 'pass',
        detail: `${pendingApproval.length} 个待审批动作`,
      },
    ];

    steps.push({
      id: 'summary',
      title: 'Step 5: 结果确认',
      status: summarizeStatus(summaryItems),
      items: summaryItems,
    });

    return {
      generatedAt,
      configSource: {
        path: configPath,
        source: mainConfig.source,
        exists: configExists,
        readable: configReadable,
        writable: configWritable,
        jsonValid: openclawJsonValid,
        lastLoadedAt: cfgStat ? cfgStat.atimeMs : null,
        lastSavedAt: cfgStat ? cfgStat.mtimeMs : null,
      },
      checks: {
        openclawPath: {
          valid: pathItems.find((item) => item.key === 'openclawPath')?.status === 'pass',
          error: pathItems.find((item) => item.key === 'openclawPath')?.status === 'pass' ? undefined : 'Path does not exist',
        },
        workspacePath: {
          valid: pathItems.find((item) => item.key === 'workspacePath')?.status === 'pass',
          error: pathItems.find((item) => item.key === 'workspacePath')?.status === 'pass' ? undefined : 'Path does not exist',
        },
        archivePath: {
          valid: pathItems.find((item) => item.key === 'archivePath')?.status === 'pass',
          error: pathItems.find((item) => item.key === 'archivePath')?.status === 'pass' ? undefined : 'Path does not exist',
        },
        logPath: {
          valid: pathItems.find((item) => item.key === 'logPath')?.status === 'pass',
          error: pathItems.find((item) => item.key === 'logPath')?.status === 'pass' ? undefined : 'Path does not exist',
        },
        apiConnection: {
          valid: apiOnline,
          error: apiOnline ? undefined : apiDetail,
        },
        companyConfig: {
          valid: true,
        },
        openclawConfig: {
          valid: configExists && configReadable && configWritable && openclawJsonValid,
          error: configExists && configReadable && configWritable && openclawJsonValid ? undefined : 'Config file invalid or inaccessible',
        },
      },
      steps,
      services: {
        api: { online: apiOnline, detail: apiDetail },
        gateway: {
          online: gatewayOnline,
          detail: gatewayOnline ? 'Gateway 在线' : 'Gateway 不在线',
          endpoint: gatewayEndpoint || undefined,
        },
        cli: { available: cliAvailable, detail: cliDetail },
      },
      agents,
      execution: {
        permissionMode: settings.executionPermissionMode,
        pendingApprovalCount: pendingApproval.length,
        runMode: mockFlag ? 'mock' : 'real',
        runModeReason: mockFlag ? '配置中检测到 mock/simulate/dryRun 标记' : '未检测到 mock 标记',
      },
      recentExecution: recentTask
        ? {
            taskId: recentTask.id,
            status: recentTask.status,
            routeMode: recentTask.type,
            agent: recentTask.currentAgent,
            updatedAt: recentTask.updatedAt,
          }
        : null,
      effectivePolicy: [
        {
          key: 'path-settings',
          label: '路径配置（openclawPath/workspace/archive/log）',
          mode: 'reload',
          reason: '需重新加载配置后影响运行态检查和任务归档目录',
        },
        {
          key: 'agent-config',
          label: 'Agent 配置（provider/model/apiKey/启用状态）',
          mode: 'reload',
          reason: '需触发引擎重载后参与新的调度',
        },
        {
          key: 'execution-permission-mode',
          label: '执行权限模式',
          mode: 'instant',
          reason: '高风险动作提交时实时读取主配置',
        },
        {
          key: 'api-base-url',
          label: 'API Base URL',
          mode: 'restart',
          reason: '桌面端请求目标变化需要重启前端或刷新运行连接',
        },
      ],
      valid: overallStatus !== 'fail',
      message: overallStatus === 'pass' ? 'All checks passed' : overallStatus === 'warning' ? 'Checks passed with warnings' : 'Checks failed',
    };
  }
}

export const diagnosticsService = new DiagnosticsService();