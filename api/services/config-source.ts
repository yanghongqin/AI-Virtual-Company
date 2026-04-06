import * as fs from 'fs';
import * as path from 'path';

export type ConfigSourceInfo = {
  path: string;
  source: 'env' | 'project' | 'parent_project' | 'fallback';
};

export function resolveMainConfigPath(): ConfigSourceInfo {
  const envPath = process.env.OPENCLAW_CONFIG_PATH?.trim();
  const projectPath = path.resolve(process.cwd(), 'openclaw.json');
  const parentProjectPath = path.resolve(process.cwd(), '../openclaw.json');

  const ordered: Array<{ path?: string; source: ConfigSourceInfo['source'] }> = [
    { path: envPath, source: 'env' },
    { path: projectPath, source: 'project' },
    { path: parentProjectPath, source: 'parent_project' },
  ];

  for (const candidate of ordered) {
    if (candidate.path && fs.existsSync(candidate.path)) {
      return { path: candidate.path, source: candidate.source };
    }
  }

  if (envPath) {
    return { path: envPath, source: 'env' };
  }

  return { path: projectPath, source: 'fallback' };
}

