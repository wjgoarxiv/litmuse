import { lstatSync, mkdirSync, readdirSync, renameSync, utimesSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { sessionPath } from './common.mjs';

export const ARCHIVE_MS = 7 * 24 * 60 * 60 * 1000;

const stem = (name) => name.replace(/\.(receipts\.json|json|journal|handoff|status-turn)$/u, '');

// X44: a whole session moves together or not at all — idle means every file idle, destinations
// are preflighted, and a failed rename puts moved files back. Nothing is deleted.
export function archiveIdleSessions({ cwd, sessionId, env = process.env, now = Date.now() } = {}) {
  const current = sessionPath(cwd, sessionId, env);
  if (!current) return [];
  const dir = dirname(current);
  let names = [];
  try { names = readdirSync(dir); } catch { return []; }
  const keep = basename(current).replace(/\.json$/u, '');
  const archive = join(dirname(dirname(dir)), 'archive', 'sessions', basename(dir));
  const groups = new Map();
  for (const name of names) {
    const key = stem(name);
    if (key === keep) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(name);
  }
  const moved = [];
  for (const group of groups.values()) {
    const files = [];
    let blocked = false;
    for (const name of group) {
      const from = join(dir, name);
      try {
        const stat = lstatSync(from);
        if (stat.isSymbolicLink() || !stat.isFile()) { blocked = true; break; }
        files.push({ name, from, mtimeMs: stat.mtimeMs });
      } catch { blocked = true; break; }
    }
    if (blocked || !files.length) continue;
    if (files.some((f) => now - f.mtimeMs < ARCHIVE_MS)) continue;
    const dests = files.map((f) => join(archive, f.name));
    try {
      for (const to of dests) {
        try { lstatSync(to); blocked = true; break; } catch { /* absent: free to move */ }
      }
    } catch { blocked = true; }
    if (blocked) continue;
    try { mkdirSync(archive, { recursive: true }); } catch { continue; }
    const done = [];
    let failed = false;
    for (let i = 0; i < files.length; i += 1) {
      try {
        renameSync(files[i].from, dests[i]);
        done.push(i);
      } catch { failed = true; break; }
    }
    if (failed) {
      for (const i of done) {
        try { renameSync(dests[i], files[i].from); } catch { /* a sibling is already archived; the next start sees it there */ }
      }
      continue;
    }
    for (let i = 0; i < files.length; i += 1) {
      try { utimesSync(dests[i], new Date(files[i].mtimeMs), new Date(files[i].mtimeMs)); } catch { /* the move is what matters */ }
      moved.push(dests[i]);
    }
  }
  return moved;
}
