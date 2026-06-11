import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

const cacheDir = path.join(os.tmpdir(), 'http-project-runner-npm-cache');
const vsceBin = process.platform === 'win32'
  ? path.join(process.cwd(), 'node_modules', '.bin', 'vsce.cmd')
  : path.join(process.cwd(), 'node_modules', '.bin', 'vsce');

const result = spawnSync(
  vsceBin,
  ['package', '--allow-missing-repository'],
  {
    stdio: 'inherit',
    env: {
      ...process.env,
      npm_config_cache: cacheDir
    }
  }
);

process.exit(result.status ?? 1);
