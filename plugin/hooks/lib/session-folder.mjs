// Where each session last worked. `muse resume <id>` typed in another folder goes on with the same session there, while
// its note and its "asked" mark lie with the folder it left. One small file per session under $XDG_STATE_HOME/litmuse/folders
// (never in a project), written at SessionStart and when the automatic handoff is asked for.
import { existsSync, lstatSync, readdirSync, realpathSync, rmSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { safeId, workspaceOf } from './common.mjs';
import { isChildCompaction } from './handoff-snapshot.mjs';
import { atomicWrite, isLink, readStage, safeDir, stageRoot } from './stage.mjs';
import { inOwnFolder, projectKey } from './workflow-stack.mjs';

const KEEP_MS = 30 * 24 * 3600 * 1000;

const foldersDir = (env) => join(dirname(stageRoot(env)), 'folders');

function recordOf(payload, env) {
  // A helper's folder is not the session's.
  const id = isChildCompaction(payload) ? null : safeId(payload.session_id);
  return id ? join(foldersDir(env), `${id}.json`) : null;
}

function prune(dir, now) {
  for (const name of readdirSync(dir)) {
    const file = join(dir, name);
    try { if (now - lstatSync(file).mtimeMs > KEEP_MS) rmSync(file); } catch { /* another session took it */ }
  }
}

/** Keeps this session's folder. Old records go when a new session adds one, so a resume costs one write. */
export function keepFolder(payload, env = process.env, now = Date.now()) {
  const file = recordOf(payload, env);
  if (!file) return;
  const dir = dirname(file);
  if (inOwnFolder(workspaceOf(payload), env) || inOwnFolder(dir, env) || !safeDir(dir)) return;
  const cwd = workspaceOf(payload);
  let folder;
  try { folder = realpathSync(cwd); } catch { folder = resolve(cwd); }
  const added = !existsSync(file);
  atomicWrite(file, { folder });
  if (added) prune(dir, now);
}

/** The folder this session worked in before, when it now runs in another project; null otherwise. */
export function movedFrom(payload, env = process.env) {
  const file = recordOf(payload, env);
  if (!file || isLink(dirname(file)) || isLink(file)) return null;
  const folder = readStage(file)?.folder;
  if (typeof folder !== 'string' || !isAbsolute(folder)) return null;
  return projectKey(folder) === projectKey(workspaceOf(payload)) ? null : folder;
}
