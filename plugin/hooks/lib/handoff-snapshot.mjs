import { closeSync, fstatSync, openSync, readFileSync, readSync, writeFileSync, readdirSync, lstatSync, mkdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { activeRoute, readSession, rowNote, workspaceOf, safeId } from './common.mjs';
import { clip } from './redact.mjs';
import { inOwnFolder } from './workflow-stack.mjs';

const KEEP = 5;
const LEDGER_TAIL = 8;
const READ_LIMIT = 256 * 1024;
const FRESH_MS = 24 * 3600 * 1000;
const SNAPSHOT_HEAD = '# LitMuse compaction snapshot';
const PACKET = /\n<!-- lit-handoff packet, written (\S+) -->\n/u;

function kind(p) {
  try {
    const st = lstatSync(p);
    return st.isSymbolicLink() ? 'link' : st.isDirectory() ? 'dir' : st.isFile() ? 'file' : 'other';
  } catch {
    return null;
  }
}

// A `.litmuse` or subdirectory that is a link would send reads or writes elsewhere, so it counts as absent.
function realDir(cwd, ...parts) {
  let cur = cwd;
  for (const part of ['.litmuse', ...parts]) {
    cur = join(cur, part);
    if (kind(cur) !== 'dir') return null;
  }
  return cur;
}

function readSmall(file) {
  if (kind(file) !== 'file' || statSync(file).size > READ_LIMIT) return null;
  return readFileSync(file, 'utf8');
}

// The last READ_LIMIT bytes of a file that only grows; the first line of a cut file is torn and dropped.
function readTail(file) {
  if (kind(file) !== 'file') return null;
  const fd = openSync(file, 'r');
  try {
    const { size } = fstatSync(fd);
    const buffer = Buffer.alloc(Math.min(size, READ_LIMIT));
    const text = buffer.subarray(0, readSync(fd, buffer, 0, buffer.length, size - buffer.length)).toString('utf8');
    return size > READ_LIMIT ? text.slice(text.indexOf('\n') + 1) : text;
  } finally {
    closeSync(fd);
  }
}

function newestFiles(dir, ext) {
  if (!dir || kind(dir) !== 'dir') return [];
  return readdirSync(dir).filter((f) => f.endsWith(ext)).map((f) => join(dir, f)).filter((f) => kind(f) === 'file')
    .map((f) => ({ f, m: statSync(f).mtimeMs })).sort((a, b) => b.m - a.m).slice(0, 50).map((x) => x.f);
}

// Rows at column zero outside code fences, as start-work counts them. An open row with a `BLOCKED:` or `IMPOSSIBLE:`
// note under it (`rowNote`, the run's own reading) is held, not next.
function planRows(text) {
  let fenced = false;
  const open = [];
  let ticked = 0;
  let last = null;
  for (const line of text.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) { fenced = !fenced; continue; }
    if (fenced) continue;
    if (/^- \[ \] /.test(line)) open.push(last = { line, held: false });
    else if (/^- \[[xX]\] /.test(line)) { ticked += 1; last = null; }
    else if (last && rowNote(line)) last.held = true;
    else if (/^\S/.test(line)) last = null;
  }
  return { open, ticked };
}

function planLines(name, text) {
  const { open, ticked } = planRows(text);
  if (!open.length) return null;
  const next = open.find((r) => !r.held);
  const held = open.filter((r) => r.held).map((r) => /^- \[ \] (\S+?)\.?\s/.exec(r.line)?.[1] ?? '?');
  const out = [`plan: plans/${name} (${ticked} ticked, ${open.length} open)`, `next open row: ${next ? clip(next.line, 200) : 'none; every open row is held'}`];
  if (held.length) out.push(`BLOCKED or IMPOSSIBLE: row${held.length === 1 ? '' : 's'} ${held.slice(0, 12).map((h) => clip(h, 20)).join(', ')}`);
  return out;
}

// The active run's own plan first; without a run, the newest plan file that still has an open row.
function planSection(cwd, payload) {
  const dir = join(cwd, 'plans');
  if (kind(dir) !== 'dir') return null;
  let runPlan = null;
  try {
    const run = readSession(payload)?.run;
    if (run?.status === 'active' && typeof run.plan === 'string') runPlan = run.plan.replace(/^plans\//u, '');
  } catch { /* an unreadable state names no run plan */ }
  if (runPlan && !runPlan.includes('/')) {
    const text = readSmall(join(dir, runPlan));
    const lines = text === null ? null : planLines(runPlan, text);
    if (lines) return lines;
  }
  for (const file of newestFiles(dir, '.md')) {
    const text = readSmall(file);
    if (text === null) continue;
    const lines = planLines(file.split('/').pop(), text);
    if (lines) return lines;
  }
  return null;
}

// A root HANDOFF.md changed in the last 24 hours is where the user keeps session state: the note names it.
function handoffSection(cwd) {
  const file = join(cwd, 'HANDOFF.md');
  if (kind(file) !== 'file') return null;
  const { mtimeMs } = statSync(file);
  return Date.now() - mtimeMs <= FRESH_MS ? [`handoff: HANDOFF.md (changed ${new Date(mtimeMs).toISOString()}); read it before resuming`] : null;
}

function goalSection(cwd, sessionId) {
  const goals = [];
  for (const file of newestFiles(realDir(cwd, 'goals'), '.json')) {
    try {
      const text = readSmall(file);
      if (text === null) continue;
      const g = JSON.parse(text);
      if (g && typeof g === 'object' && g.status === 'active') goals.push({ g, slug: file.split('/').pop().replace(/\.json$/, '') });
    } catch {
      // an unreadable record is skipped
    }
  }
  const pick = goals.find((x) => x.g.session_id === sessionId) ?? goals[0];
  if (!pick) return null;
  const open = (Array.isArray(pick.g.criteria) ? pick.g.criteria : []).filter((c) => c && c.status !== 'pass');
  const lines = [`goal: ${pick.slug}: ${clip(pick.g.objective, 200)}`];
  for (const c of open.slice(0, 8)) lines.push(`open criterion ${clip(c.id, 20)} [${clip(c.status, 20)}]: ${clip(c.text, 200)}`);
  if (open.length > 8) lines.push(`(${open.length - 8} more open criteria)`);
  return lines;
}

function ledgerSection(cwd, sessionId) {
  const id = safeId(sessionId);
  const dir = realDir(cwd, 'ledger');
  if (!id || !dir) return null;
  const text = readTail(join(dir, `${id}.jsonl`));
  if (text === null) return null;
  const out = [];
  for (const line of text.trim().split('\n').slice(-LEDGER_TAIL)) {
    try {
      const e = JSON.parse(line);
      const bits = [e.ts, e.kind ?? e.event, e.route, e.tool, e.path, e.text].filter((v) => v !== undefined && v !== null && v !== '');
      out.push(`- ${bits.map((b) => clip(b, 200)).join(' | ')}`);
    } catch {
      // a torn line is skipped
    }
  }
  return out.length ? ['recent ledger lines:', ...out] : null;
}

export function buildSnapshot(payload) {
  const cwd = workspaceOf(payload);
  const state = activeRoute(payload);
  const lines = [
    SNAPSHOT_HEAD,
    '',
    `saved: ${new Date().toISOString()}`,
    `trigger: ${clip(payload.trigger ?? 'unknown', 40)}`,
    `session: ${safeId(payload.session_id) ?? 'unknown'}`,
    `route: ${state ? clip(state.route, 60) : 'none'}${state?.turnId ? ` (turn ${clip(state.turnId, 60)})` : ''}`,
  ];
  for (const section of [planSection(cwd, payload), handoffSection(cwd), goalSection(cwd, payload.session_id), ledgerSection(cwd, payload.session_id)]) {
    if (section) lines.push('', ...section);
  }
  lines.push('', 'Built from hook-visible state only. Verify against the repository before acting.');
  return `${lines.join('\n')}\n`;
}

// The handoff a person or the model wrote into latest.md (lit-handoff), as it stands or as an earlier snapshot carried it.
// The automatic snapshot goes above it and never replaces it for 24 hours.
function writtenPacket(file) {
  const text = readSmall(file);
  if (!text?.trim()) return '';
  const carried = text.startsWith(SNAPSHOT_HEAD) ? PACKET.exec(text) : null;
  if (text.startsWith(SNAPSHOT_HEAD) && !carried) return '';
  const at = carried ? carried[1] : statSync(file).mtime.toISOString();
  if (!(Date.now() - Date.parse(at) <= FRESH_MS)) return '';
  return `\n<!-- lit-handoff packet, written ${at} -->\n${carried ? text.slice(carried.index + carried[0].length) : text}`;
}

const stamp = () => new Date().toISOString().replace(/[-:]/g, '').replace('.', '');

// A compaction inside a helper (a child session the hooks bound to its parent, or a payload that names an agent) is not
// the main session's: its note goes to `child-<session>.md`, never `latest.md` (M05 safe form; host probe owed).
export function isChildCompaction(payload) {
  if (['agent_id', 'subagent_id', 'parent_session_id', 'parent_session'].some((k) => typeof payload?.[k] === 'string' && payload[k])) return true;
  try { return Boolean(readSession(payload)?.parentSession); } catch { return false; }
}

// Returns the written path, or null when the workspace state directory is unsafe.
export function writeSnapshot(payload) {
  const cwd = workspaceOf(payload);
  if (inOwnFolder(cwd)) return null;
  const top = join(cwd, '.litmuse');
  const dir = join(top, 'handoff');
  for (const p of [top, dir]) if (kind(p) && kind(p) !== 'dir') return null;
  mkdirSync(dir, { recursive: true });
  if (kind(top) !== 'dir' || kind(dir) !== 'dir') return null;
  const text = buildSnapshot(payload);
  const put = (name, body = text) => {
    const target = join(dir, name);
    if (kind(target) && kind(target) !== 'file') return false;
    const tmp = join(dir, `.${name}.tmp-${process.pid}`);
    writeFileSync(tmp, body, { flag: 'w' });
    renameSync(tmp, target);
    return true;
  };
  if (isChildCompaction(payload)) {
    const name = `child-${safeId(payload.session_id) ?? 'session'}.md`;
    return put(name) ? join(dir, name) : null;
  }
  put(`${stamp()}.md`);
  if (!put('latest.md', text + writtenPacket(join(dir, 'latest.md')))) return null;
  const copies = readdirSync(dir).filter((f) => /^\d{8}T\d{9}Z\.md$/.test(f)).sort();
  for (const old of copies.slice(0, Math.max(0, copies.length - KEEP))) rmSync(join(dir, old), { force: true });
  return join(dir, 'latest.md');
}

// The session a note names in its first lines: the snapshot writes that line, and the automatic request asks for it.
export function noteSession(text) {
  const line = text.split('\n', 12).find((l) => l.startsWith('session: '));
  return line ? safeId(line.slice('session: '.length).trim()) : null;
}

// The snapshot for SessionStart: a real file no older than 24 hours, else null.
export function readFreshSnapshot(cwd, now = Date.now()) {
  const dir = realDir(cwd, 'handoff');
  if (!dir) return null;
  const file = join(dir, 'latest.md');
  if (kind(file) !== 'file') return null;
  const st = statSync(file);
  if (now - st.mtimeMs > FRESH_MS) return null;
  return { text: readFileSync(file, 'utf8'), mtimeMs: st.mtimeMs };
}
