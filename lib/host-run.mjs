import { spawnSync } from 'node:child_process';
import { findOnPath } from '../plugin/lib/host-process.mjs';
import { stageState } from './bundle.mjs';
import { paths } from './paths.mjs';
import { LATEST_INSTALL } from './update-check.mjs';

export function installedFolder(env = process.env) {
  const p = paths(env);
  const state = stageState(p);
  if (state.state === 'owned' || state.state === 'modified') return p.stage;
  return null;
}

const quoteArg = (arg) => {
  const text = String(arg);
  if (/^[A-Za-z0-9_@%+=:,./-]+$/u.test(text)) return text;
  return `'${text.replace(/'/gu, `'\\''`)}'`;
};

// X46: `path` prints the installed folder. `run` starts Muse only after that folder exists.
// `--dry-run` prints the command and starts nothing, even when LitMuse is not installed.
export function planHostRun({ env = process.env, args = [], dryRun = false, lookup = findOnPath, spawnImpl = spawnSync } = {}) {
  const folder = installedFolder(env);
  const bin = lookup('muse', { env });
  const command = [bin ?? 'muse', ...args];
  if (dryRun) return { code: 0, lines: [command.map(quoteArg).join(' ')], started: false };
  if (!folder) return { code: 1, lines: [`LitMuse is not installed. Set it up with: ${LATEST_INSTALL}`], started: false };
  if (!bin) return { code: 1, lines: ['failed to start muse: not on PATH'], started: false };
  const child = spawnImpl(bin, args, { stdio: 'inherit', env });
  if (child?.error) return { code: 1, lines: [`failed to start muse: ${child.error.message}`], started: false };
  return { code: Number.isInteger(child?.status) ? child.status : 1, lines: [], started: true };
}
