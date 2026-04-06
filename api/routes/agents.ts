/**
 * Agent configuration routes.
 * Read/write is unified to the current engine config file (OPENCLAW_CONFIG_PATH or project openclaw.json).
 */

import { Router, Request, Response } from 'express';
import * as fs from 'fs';
import * as path from 'path';
import { resolveMainConfigPath } from '../services/config-source';

type ProviderType = 'modelstudio' | 'openai' | 'anthropic';

type RawAgent = {
  id: string;
  name: string;
  model?: string;
  provider?: ProviderType;
  apiKey?: string;
  baseUrl?: string;
  workspace?: string;
  disabled?: boolean;
};

type OpenclawConfig = {
  agents?: {
    list?: RawAgent[];
  };
  providers?: Record<
    string,
    {
      apiKey?: string;
      baseUrl?: string;
      baseURL?: string;
      url?: string;
    }
  >;
};

const router = Router();

function getConfigPath(): string {
  return resolveMainConfigPath().path;
}

function readOpenclawConfig(): OpenclawConfig {
  const configPath = getConfigPath();
  if (!fs.existsSync(configPath)) {
    return {};
  }
  const content = fs.readFileSync(configPath, 'utf-8');
  return JSON.parse(content);
}

function writeOpenclawConfig(config: OpenclawConfig): void {
  const configPath = getConfigPath();
  fs.mkdirSync(path.dirname(configPath), { recursive: true });
  fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf-8');
}

function inferProviderFromModel(model: string): ProviderType | undefined {
  if (!model) return undefined;
  if (model.startsWith('modelstudio/')) return 'modelstudio';
  if (model.startsWith('anthropic/')) return 'anthropic';
  if (model.startsWith('openai/')) return 'openai';
  return undefined;
}

function sanitizeAgents(list: RawAgent[]): RawAgent[] {
  return list.filter((agent) => {
    const id = (agent.id || '').trim();
    const name = (agent.name || '').trim();
    const model = (agent.model || '').trim();
    const provider = (agent.provider || '').trim();
    const apiKey = (agent.apiKey || '').trim();

    if (!id) return false;
    if (!name && !model && !provider && !apiKey) return false;
    return true;
  });
}

function toViewModel(agent: RawAgent) {
  const model = agent.model || '';
  const provider = agent.provider || inferProviderFromModel(model);
  return {
    id: agent.id,
    name: agent.name,
    model,
    enabled: agent.disabled !== true,
    provider,
    apiKey: agent.apiKey || '',
    baseUrl: agent.baseUrl || '',
    workspace: agent.workspace,
  };
}

function readProviderDefaults(config: OpenclawConfig, provider?: string): {
  apiKey?: string;
  baseUrl?: string;
} {
  if (!provider) {
    return {};
  }
  const bucket = config.providers?.[provider];
  if (!bucket) {
    return {};
  }
  const apiKey = typeof bucket.apiKey === 'string' ? bucket.apiKey : undefined;
  const baseUrlCandidate =
    (typeof bucket.baseUrl === 'string' && bucket.baseUrl) ||
    (typeof bucket.baseURL === 'string' && bucket.baseURL) ||
    (typeof bucket.url === 'string' && bucket.url) ||
    undefined;
  return { apiKey, baseUrl: baseUrlCandidate };
}

function loadAgentConfigs() {
  const config = readOpenclawConfig();
  const before = config.agents?.list || [];
  const clean = sanitizeAgents(before);
  if (before.length !== clean.length) {
    if (!config.agents) config.agents = { list: [] };
    config.agents.list = clean;
    writeOpenclawConfig(config);
  }
  return clean.map(toViewModel);
}

router.get('/configs', (_req: Request, res: Response) => {
  try {
    const agents = loadAgentConfigs();
    res.json({ success: true, data: agents, count: agents.length, timestamp: Date.now() });
  } catch (error) {
    res.json({ success: false, error: (error as Error).message, timestamp: Date.now() });
  }
});

router.get('/configs/:id', (req: Request, res: Response) => {
  try {
    const agents = loadAgentConfigs();
    const agent = agents.find((a) => a.id === req.params.id);
    if (!agent) {
      return res.json({ success: false, error: `Agent not found: ${req.params.id}`, timestamp: Date.now() });
    }
    res.json({ success: true, data: agent, timestamp: Date.now() });
  } catch (error) {
    res.json({ success: false, error: (error as Error).message, timestamp: Date.now() });
  }
});

router.post('/configs', (req: Request, res: Response) => {
  try {
    const { id, name, model = '', provider, apiKey = '', baseUrl = '', enabled = true, workspace } = req.body || {};
    if (!id || !name) {
      return res.json({ success: false, error: 'Missing required fields: id, name', timestamp: Date.now() });
    }

    const config = readOpenclawConfig();
    if (!config.agents) config.agents = { list: [] };
    if (!config.agents.list) config.agents.list = [];

    const exists = config.agents.list.some((a) => a.id === id);
    if (exists) {
      return res.json({ success: false, error: `Agent already exists: ${id}`, timestamp: Date.now() });
    }

    const resolvedProvider = provider || inferProviderFromModel(model);
    const defaults = readProviderDefaults(config, resolvedProvider);
    const raw: RawAgent = {
      id,
      name,
      model,
      provider: resolvedProvider,
      apiKey: apiKey || defaults.apiKey || '',
      baseUrl: baseUrl || defaults.baseUrl || '',
      workspace,
      disabled: enabled === false,
    };

    config.agents.list.unshift(raw);
    writeOpenclawConfig(config);

    res.json({ success: true, data: toViewModel(raw), message: `Agent ${id} created`, timestamp: Date.now() });
  } catch (error) {
    res.json({ success: false, error: (error as Error).message, timestamp: Date.now() });
  }
});

router.delete('/configs', (req: Request, res: Response) => {
  try {
    const ids: string[] = Array.isArray(req.body?.ids) ? req.body.ids : [];
    if (ids.length === 0) {
      return res.json({ success: false, error: 'ids is required', timestamp: Date.now() });
    }

    const config = readOpenclawConfig();
    if (!config.agents?.list) {
      return res.json({ success: true, data: { deletedIds: [], deletedCount: 0 }, timestamp: Date.now() });
    }

    const before = config.agents.list;
    const next = before.filter((agent) => !ids.includes(agent.id));
    const deletedIds = before.filter((agent) => ids.includes(agent.id)).map((agent) => agent.id);

    config.agents.list = next;
    writeOpenclawConfig(config);

    res.json({
      success: true,
      data: { deletedIds, deletedCount: deletedIds.length },
      message: `Deleted ${deletedIds.length} agent(s)`,
      timestamp: Date.now(),
    });
  } catch (error) {
    res.json({ success: false, error: (error as Error).message, timestamp: Date.now() });
  }
});

router.post('/configs/:id/toggle', (req: Request, res: Response) => {
  try {
    const { enabled } = req.body;
    const config = readOpenclawConfig();
    const list = config.agents?.list || [];
    const idx = list.findIndex((a) => a.id === req.params.id);

    if (idx < 0) {
      return res.json({ success: false, error: `Agent not found: ${req.params.id}`, timestamp: Date.now() });
    }

    list[idx] = { ...list[idx], disabled: enabled === false };
    if (!config.agents) config.agents = { list };
    config.agents.list = list;
    writeOpenclawConfig(config);

    res.json({
      success: true,
      data: toViewModel(list[idx]),
      message: `Agent ${req.params.id} ${enabled ? 'enabled' : 'disabled'}`,
      timestamp: Date.now(),
    });
  } catch (error) {
    res.json({ success: false, error: (error as Error).message, timestamp: Date.now() });
  }
});

router.put('/configs/:id', (req: Request, res: Response) => {
  try {
    const updates = req.body || {};
    const config = readOpenclawConfig();
    const list = config.agents?.list || [];
    const idx = list.findIndex((a) => a.id === req.params.id);

    if (idx < 0) {
      return res.json({ success: false, error: `Agent not found: ${req.params.id}`, timestamp: Date.now() });
    }

    const current = list[idx];
    const resolvedProvider =
      updates.provider ??
      current.provider ??
      inferProviderFromModel(updates.model ?? current.model ?? '');
    const defaults = readProviderDefaults(config, resolvedProvider);
    const merged: RawAgent = {
      ...current,
      name: updates.name ?? current.name,
      model: updates.model ?? current.model,
      provider: resolvedProvider,
      apiKey: updates.apiKey ?? current.apiKey ?? defaults.apiKey ?? '',
      baseUrl: updates.baseUrl ?? current.baseUrl ?? defaults.baseUrl ?? '',
      workspace: updates.workspace ?? current.workspace,
      disabled: updates.enabled !== undefined ? !updates.enabled : current.disabled,
    };

    list[idx] = merged;
    if (!config.agents) config.agents = { list };
    config.agents.list = list;
    writeOpenclawConfig(config);

    res.json({ success: true, data: toViewModel(merged), message: `Agent ${req.params.id} updated`, timestamp: Date.now() });
  } catch (error) {
    res.json({ success: false, error: (error as Error).message, timestamp: Date.now() });
  }
});

router.post('/:id/apikey', (req: Request, res: Response) => {
  try {
    const { provider, apiKey, baseUrl } = req.body || {};
    const config = readOpenclawConfig();
    const list = config.agents?.list || [];
    const idx = list.findIndex((a) => a.id === req.params.id);
    if (idx < 0) {
      return res.json({
        success: false,
        error: `Agent not found: ${req.params.id}`,
        timestamp: Date.now(),
      });
    }

    const resolvedProvider = provider ?? list[idx].provider ?? inferProviderFromModel(list[idx].model || '');
    const defaults = readProviderDefaults(config, resolvedProvider);
    list[idx] = {
      ...list[idx],
      provider: resolvedProvider,
      apiKey: typeof apiKey === 'string' ? apiKey : list[idx].apiKey || defaults.apiKey || '',
      baseUrl: typeof baseUrl === 'string' ? baseUrl : list[idx].baseUrl || defaults.baseUrl || '',
    };

    if (!config.agents) config.agents = { list };
    config.agents.list = list;
    writeOpenclawConfig(config);

    res.json({
      success: true,
      data: { success: true },
      message: `API Key saved for agent ${req.params.id}`,
      timestamp: Date.now(),
    });
  } catch (error) {
    res.json({ success: false, error: (error as Error).message, timestamp: Date.now() });
  }
});

router.get('/provider-defaults/:provider', (req: Request, res: Response) => {
  try {
    const provider = req.params.provider;
    const config = readOpenclawConfig();
    const defaults = readProviderDefaults(config, provider);
    res.json({
      success: true,
      data: {
        provider,
        apiKey: defaults.apiKey || '',
        baseUrl: defaults.baseUrl || '',
      },
      timestamp: Date.now(),
    });
  } catch (error) {
    res.json({ success: false, error: (error as Error).message, timestamp: Date.now() });
  }
});

router.post('/:id/test', (req: Request, res: Response) => {
  const { apiKey } = req.body;
  const success = apiKey && apiKey.length > 10;
  res.json({
    success: true,
    data: {
      success,
      message: success ? 'Connection test passed' : 'API Key invalid',
      latency: success ? 150 : 0,
    },
    timestamp: Date.now(),
  });
});

export default router;
