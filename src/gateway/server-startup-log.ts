import chalk from "chalk";
import { DEFAULT_MODEL, DEFAULT_PROVIDER } from "../agents/defaults.js";
import { resolveConfiguredModelRef } from "../agents/model-selection.js";
import { openUrl, resolveControlUiLinks } from "../commands/onboard-helpers.js";
import type { loadConfig } from "../config/config.js";
import { getResolvedLoggerSettings } from "../logging.js";
import { collectEnabledInsecureOrDangerousFlags } from "../security/dangerous-config-flags.js";

function shouldAutoOpenLogsUi(): boolean {
  if (process.env.OPENCLAW_AUTO_OPEN_LOGS_UI === "0") {
    return false;
  }
  if (process.env.VITEST || process.env.NODE_ENV === "test") {
    return false;
  }
  return true;
}

async function maybeOpenLogsUi(params: {
  cfg: ReturnType<typeof loadConfig>;
  port: number;
  log: { info: (msg: string, meta?: Record<string, unknown>) => void };
}) {
  if (!shouldAutoOpenLogsUi()) {
    return;
  }

  if (params.cfg.gateway?.controlUi?.enabled === false) {
    return;
  }

  const links = resolveControlUiLinks({
    port: params.port,
    bind: params.cfg.gateway?.bind,
    customBindHost: params.cfg.gateway?.customBindHost,
    basePath: params.cfg.gateway?.controlUi?.basePath,
  });

  const logsUrl = new URL("logs", links.httpUrl).toString();
  const token = params.cfg.gateway?.auth?.token ?? process.env.OPENCLAW_GATEWAY_TOKEN ?? "";
  const authedLogsUrl = token ? `${logsUrl}#token=${encodeURIComponent(token)}` : logsUrl;

  try {
    const opened = await openUrl(authedLogsUrl);
    if (opened) {
      params.log.info(`logs ui opened: ${authedLogsUrl}`);
    }
  } catch {
    // Best-effort UX; startup must not fail when browser open is unavailable.
  }
}

export function logGatewayStartup(params: {
  cfg: ReturnType<typeof loadConfig>;
  bindHost: string;
  bindHosts?: string[];
  port: number;
  tlsEnabled?: boolean;
  log: { info: (msg: string, meta?: Record<string, unknown>) => void; warn: (msg: string) => void };
  isNixMode: boolean;
}) {
  const { provider: agentProvider, model: agentModel } = resolveConfiguredModelRef({
    cfg: params.cfg,
    defaultProvider: DEFAULT_PROVIDER,
    defaultModel: DEFAULT_MODEL,
  });
  const modelRef = `${agentProvider}/${agentModel}`;
  params.log.info(`agent model: ${modelRef}`, {
    consoleMessage: `agent model: ${chalk.whiteBright(modelRef)}`,
  });
  const scheme = params.tlsEnabled ? "wss" : "ws";
  const formatHost = (host: string) => (host.includes(":") ? `[${host}]` : host);
  const hosts =
    params.bindHosts && params.bindHosts.length > 0 ? params.bindHosts : [params.bindHost];
  const listenEndpoints = hosts.map((host) => `${scheme}://${formatHost(host)}:${params.port}`);
  params.log.info(`listening on ${listenEndpoints.join(", ")} (PID ${process.pid})`);
  params.log.info(`log file: ${getResolvedLoggerSettings().file}`);
  void maybeOpenLogsUi({
    cfg: params.cfg,
    port: params.port,
    log: params.log,
  });
  if (params.isNixMode) {
    params.log.info("gateway: running in Nix mode (config managed externally)");
  }

  const enabledDangerousFlags = collectEnabledInsecureOrDangerousFlags(params.cfg);
  if (enabledDangerousFlags.length > 0) {
    const warning =
      `security warning: dangerous config flags enabled: ${enabledDangerousFlags.join(", ")}. ` +
      "Run `openclaw security audit`.";
    params.log.warn(warning);
  }
}
