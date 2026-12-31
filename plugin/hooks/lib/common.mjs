import { readFileSync, writeFileSync, mkdirSync, appendFileSync, existsSync, lstatSync, realpathSync, renameSync, chmodSync, linkSync, unlinkSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { digestMismatch } from './digest.mjs';
import { inOwnFolder, resolveProjectStateRoot } from './workflow-stack.mjs';

export const PLUGIN_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const STDIN_LIMIT = 256 * 1024;

// When a payload is too large or will not parse, the session and folder it names are kept here, so the run guard
// can still deny the call during an active run instead of letting an unread call through.
let UNREAD = null;
export const unreadPayload = () => UNREAD;

function identityOf(raw) {
  const id = /"session_id"\s*:\s*"([A-Za-z0-9_-]{1,128})"/.exec(raw)?.[1];
  if (!id) return null;
  let cwd = null;
  try { cwd = JSON.parse(/"cwd"\s*:\s*("(?:[^"\\]|\\.)*")/.exec(raw)?.[1] ?? 'null'); } catch { cwd = null; }
  return typeof cwd === 'string' && cwd ? { session_id: id, cwd } : { session_id: id };
}

export function readPayload() {
  let raw = '';
  try {
    raw = readFileSync(0, 'utf8');
    if (raw.length > STDIN_LIMIT) { UNREAD = identityOf(raw); return {}; }
    const data = JSON.parse(raw);
    return data && typeof data === 'object' ? data : {};
  } catch {
    UNREAD = identityOf(raw);
    return {};
  }
}

// Every hook exits 0 on its own errors: a broken hook must never block the user's session. The one exception is
// a digest mismatch: the code on disk differs from what the user approved, so the hook refuses (exit 2).
export function run(main) {
  const mismatch = digestMismatch();
  if (mismatch) block(`LitMuse hook integrity check failed (digest ${mismatch}). Reinstall with npx @litfamily/litmuse install and approve the hooks again.`);
  try {
    main(readPayload());
  } catch {
    process.exitCode = 0;
  }
}

// A note that must ride on whatever context this hook emits (one JSON line per hook): `leadWith` queues it, the next
// emitContext puts it first, and `flushLeading` emits it alone when the hook had nothing else to say.
const leading = [];
export function leadWith(text) {
  if (text) leading.push(text);
}
export function emitContext(event, text) {
  const all = [...leading.splice(0), text].filter(Boolean).join('\n\n');
  process.stdout.write(`${JSON.stringify({ hookSpecificOutput: { hookEventName: event, additionalContext: all } })}\n`);
}
export function flushLeading(event) {
  if (leading.length) emitContext(event, '');
}

export function block(message) {
  process.stderr.write(`${message}\n`);
  process.exit(2);
}

export function workspaceOf(payload) {
  return typeof payload.cwd === 'string' && payload.cwd ? payload.cwd : process.cwd();
}

export function safeId(id) {
  return typeof id === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(id) ? id : null;
}

// State lives in real directories only: a `.litmuse` (or subdirectory) that is a link, for example one shipped in a
// cloned repository, would send the hook's writes somewhere else, so the write is skipped.
function isLink(p) {
  try {
    return lstatSync(p).isSymbolicLink();
  } catch {
    return false;
  }
}

function realStateDir(payload, sub) {
  if (inOwnFolder(workspaceOf(payload))) return null;
  const top = join(workspaceOf(payload), '.litmuse');
  for (const dir of [top, join(top, sub)]) {
    try {
      if (lstatSync(dir).isSymbolicLink() || !lstatSync(dir).isDirectory()) return null;
    } catch {
      // absent is fine; mkdir creates a real directory
    }
  }
  return join(top, sub);
}

// Route state lives outside the workspace, under $XDG_STATE_HOME/litmuse/sessions/<workspace hash>/, where no
// planning-turn tool may write. Next to the state file sits an append-only journal of route changes.
export function sessionPath(cwd, sessionId, env = process.env) {
  const id = safeId(sessionId);
  if (!id) return null;
  const stateHome = env.XDG_STATE_HOME || join(env.HOME || homedir(), '.local', 'state');
  let real;
  try { real = realpathSync(cwd); } catch { real = resolve(cwd); }
  const ws = createHash('sha256').update(real).digest('hex').slice(0, 16);
  return join(stateHome, 'litmuse', 'sessions', ws, `${id}.json`);
}

// A start-work run record is sealed with an HMAC whose key sits next to the session folders, in the state folder
// the run guard refuses to read or write. A run whose seal does not match was edited outside the hooks.
function sealKey(env = process.env) {
  const stateHome = env.XDG_STATE_HOME || join(env.HOME || homedir(), '.local', 'state');
  const file = join(stateHome, 'litmuse', 'seal.key');
  try {
    const key = readFileSync(file);
    if (key.length >= 32) return key;
  } catch { /* first use */ }
  if (isLink(file) || isLink(dirname(file))) return null;
  mkdirSync(dirname(file), { recursive: true });
  const key = randomBytes(32);
  writeFileSync(file, key, { mode: 0o600 });
  try { chmodSync(file, 0o600); } catch { /* best effort */ }
  return key;
}

export function sealRun(run) {
  const key = sealKey();
  return key ? createHmac('sha256', key).update(JSON.stringify(run)).digest('hex') : null;
}

function sealHolds(run, seal) {
  const want = sealRun(run);
  if (!want || typeof seal !== 'string' || seal.length !== want.length) return false;
  return timingSafeEqual(Buffer.from(seal), Buffer.from(want));
}

// A run that fails its seal keeps its plan and status but loses every parked step, snapshot, path and grant, so
// nothing written outside the hooks can be replayed or granted.
function dropTampered(run, file) {
  const denied = { commands: [...(run.denied?.commands ?? [])], paths: [...(run.denied?.paths ?? [])] };
  for (const d of readDenied(file)) {
    denied.commands.push(...(d.commands ?? []));
    denied.paths.push(...(d.paths ?? []));
  }
  // A record whose seal fails cannot vouch for zero-touch: the run falls back to the ask guard.
  return { ...run, parked: [], paths: [], grants: [], snapshot: null, autonomy: 'ask', tampered: true, denied };
}

// A parked step nobody asked for again in PARKED_STEP_TTL_MS belongs to work that moved on: it would only fill a slot
// and, answered days later, run against a changed tree. It is dropped when the record is read (the count is kept in
// `expired`); path boundaries keep their grant question.
const PARKED_STEP_TTL_MS = 12 * 60 * 60 * 1000;
function expireParked(run) {
  if (!Array.isArray(run.parked)) return;
  const cutoff = Date.now() - PARKED_STEP_TTL_MS;
  const fresh = run.parked.filter((s) => !(Number(s.seen ?? s.at) < cutoff));
  if (fresh.length === run.parked.length) return;
  run.expired = (run.expired ?? 0) + run.parked.length - fresh.length;
  run.parked = fresh;
  delete run.full;
}

// Every `lit deny` is also appended to a journal beside the session record, so a record that fails its seal still
// keeps the refusals the user gave.
const deniedFile = (file) => file.replace(/\.json$/, '.denied');
function readDenied(file) {
  try {
    return readFileSync(deniedFile(file), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)).filter((d) => d && typeof d === 'object');
  } catch {
    return [];
  }
}
export function appendDenied(payload, entry) {
  const file = sessionFile(payload);
  if (!file || isLink(dirname(file))) return;
  mkdirSync(dirname(file), { recursive: true });
  appendFileSync(deniedFile(file), `${JSON.stringify({ ts: Date.now(), commands: entry.commands, paths: entry.paths })}\n`);
}

// The folder whose session record this payload uses. A record (or its journal) at the payload's exact folder wins, so
// an unrelated nested project keeps its own; otherwise the outermost project root owns it, so a run started there is
// found, guarded and closed when the host reports a sub folder or a nested checkout as the cwd. A linked worktree is
// its own root (resolveProjectStateRoot stops at its `.git` file).
export function projectOf(payload) {
  const cwd = workspaceOf(payload);
  const exact = sessionPath(cwd, payload.session_id);
  if (!exact || existsSync(exact) || existsSync(exact.replace(/\.json$/, '.journal'))) return cwd;
  try {
    return resolveProjectStateRoot(cwd);
  } catch {
    return cwd;
  }
}

export function sessionFile(payload) {
  return sessionPath(projectOf(payload), payload.session_id);
}

function lastJournalRoute(file) {
  try {
    const lines = readFileSync(file.replace(/\.json$/, '.journal'), 'utf8').trim().split('\n');
    return JSON.parse(lines[lines.length - 1]).route ?? null;
  } catch {
    return null;
  }
}

// Fails closed: a corrupt state file counts as an active lit-plan route, and a missing one falls back to the
// journal, so removing or breaking the state never lifts a planning limit.
export function readSession(payload) {
  const file = sessionFile(payload);
  if (!file) return null;
  if (!existsSync(file)) {
    const route = lastJournalRoute(file);
    return route ? { route, fromJournal: true } : null;
  }
  try {
    const state = JSON.parse(readFileSync(file, 'utf8'));
    if (!state || typeof state !== 'object') throw new Error('bad state');
    if (state.run && !sealHolds(state.run, state.run_seal)) state.run = dropTampered(state.run, file);
    delete state.run_seal;
    if (state.run) expireParked(state.run);
    return state;
  } catch {
    return { route: 'lit-plan', corrupt: true };
  }
}

// Parallel lanes write their parent's one record, each from its own hook process, so every read-modify-write of a
// record runs under an exclusive lock file beside it (O_EXCL create). A lock whose owner is gone, or older than
// LOCK_STALE_MS, is taken over. The stale age is shorter than the wait, so a waiter outlasts even a live owner that is
// stuck, inside the 5 s limit most hooks have; the overtaken owner finds out before it writes (writeSession) and starts
// again on the new record. With no lock at all, a record that holds a run is not written.
const LOCK_WAIT_MS = 3000;
const LOCK_STALE_MS = 2000;
const HELD = new Map();
const LOST = Symbol('the session lock was taken over');
const pause = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
function ownerGone(lock, text) {
  let owner = null;
  try { owner = JSON.parse(text); } catch { /* still being written, or torn */ }
  if (!owner || typeof owner !== 'object') {
    try { return Date.now() - lstatSync(lock).mtimeMs > LOCK_STALE_MS; } catch { return false; }
  }
  if (Date.now() - Number(owner.at) > LOCK_STALE_MS) return true;
  try { process.kill(owner.pid, 0); return false; } catch (e) { return e.code === 'ESRCH'; }
}
function takeLock(lock, until) {
  for (; Date.now() < until; pause(5)) {
    // The age counts from the taking, never from the start of the wait.
    const mine = JSON.stringify({ pid: process.pid, at: Date.now(), nonce: randomBytes(8).toString('hex') });
    try { writeFileSync(lock, mine, { flag: 'wx' }); return mine; } catch (e) { if (e.code !== 'EEXIST') throw e; }
    let seen;
    try { seen = readFileSync(lock, 'utf8'); } catch { continue; }
    if (!ownerGone(lock, seen)) continue;
    // Move the stale lock aside, then check it is the one judged stale; a fresh lock moved by mistake goes back.
    const aside = `${lock}.stale-${process.pid}-${randomBytes(4).toString('hex')}`;
    try { renameSync(lock, aside); } catch { continue; }
    try { if (readFileSync(aside, 'utf8') !== seen) linkSync(aside, lock); } catch { /* another took it; retry */ }
    try { unlinkSync(aside); } catch { /* gone */ }
  }
  return null;
}
const lockIs = (lock, mine) => { try { return readFileSync(lock, 'utf8') === mine; } catch { return false; } };
/** Runs `fn` under the record's lock, again from the start when the lock was lost before its write, and answers `busy()`
 * when the lock cannot be had in time. `fn` must read the record itself (refreshSession) to build on the newest one. */
export function withSessionLock(payload, fn, busy = () => undefined) {
  const file = sessionFile(payload);
  if (!file || HELD.has(file) || isLink(dirname(file))) return fn();
  mkdirSync(dirname(file), { recursive: true });
  const lock = `${file}.lock`;
  const from = Date.now();
  let until = from + LOCK_WAIT_MS;
  for (let mine = takeLock(lock, until); mine; mine = takeLock(lock, until)) {
    HELD.set(file, mine);
    try {
      return fn();
    } catch (error) {
      if (error !== LOST) throw error;
      // A slow hook used its wait up; its change still has to reach the new record, inside the 5 s hook limit.
      until = Math.max(until, Math.min(Date.now() + 1000, from + 4000));
    } finally {
      HELD.delete(file);
      try { if (lockIs(lock, mine)) unlinkSync(lock); } catch { /* already gone */ }
    }
  }
  return busy();
}

// A writer that read the record before a lane parked keeps that lane's steps: parked steps and path boundaries of the
// same run numbered past the writer's counter are folded back in (the record on disk is read seal-checked, so an
// edited one adds nothing). A call the writer already holds is not listed a second time.
const itemNo = (x) => Number(String(x?.id ?? '').slice(1)) || 0;
function foldNewer(payload, run) {
  const disk = readSession(payload)?.run;
  if (!disk || disk.id !== run.id) return run;
  // A clock another call saw set back stays noted.
  if (disk.clockBack) run = { ...run, clockBack: true };
  if (!(disk.seq > run.seq)) return run;
  const newer = (list, have) => (list ?? []).filter((x) => itemNo(x) > run.seq && !have.some((h) => h.id === x.id));
  const skipped = Array.isArray(run.skipped) || Array.isArray(disk.skipped) ? { skipped: [...(run.skipped ?? []), ...newer(disk.skipped ?? [], run.skipped ?? [])] } : {};
  const parked = newer(disk.parked, run.parked).filter((x) => !run.parked.some((h) => h.command === x.command && h.cwd === x.cwd));
  return { ...run, ...skipped, seq: disk.seq, parked: [...run.parked, ...parked], paths: [...run.paths, ...newer(disk.paths, run.paths)] };
}

/** True when the record was written. */
export function writeSession(payload, state) {
  const file = sessionFile(payload);
  if (!file || isLink(file) || isLink(dirname(file))) return false;
  const write = () => {
    const tmp = `${file}.tmp-${process.pid}`;
    const { run_seal: _old, ...rest } = state;
    if (rest.run && Array.isArray(rest.run.parked) && Array.isArray(rest.run.paths)) rest.run = foldNewer(payload, rest.run);
    const body = rest.run ? { ...rest, run_seal: sealRun(rest.run) } : rest;
    writeFileSync(tmp, `${JSON.stringify(body, null, 2)}\n`);
    if (HELD.has(file) && !lockIs(`${file}.lock`, HELD.get(file))) throw LOST;
    renameSync(tmp, file);
    appendFileSync(file.replace(/\.json$/, '.journal'), `${JSON.stringify({ ts: Date.now(), route: state.route ?? null })}\n`);
    return true;
  };
  return withSessionLock(payload, write, () => !readSession(payload)?.run && write());
}

/** Inside the lock: replaces `state` in place with the record on disk when it holds the same run, so a change made by
 * a parallel lane since `state` was read is the one this read-modify-write builds on. */
export function refreshSession(payload, state) {
  const fresh = readSession(payload);
  if (!fresh?.run || fresh.corrupt || fresh.run.id !== state?.run?.id) return state;
  for (const key of Object.keys(state)) delete state[key];
  return Object.assign(state, fresh);
}

export function activeRoute(payload) {
  const state = readSession(payload);
  return state && state.route ? state : null;
}

/** Where appendLedger writes this session's ledger (for messages that point the user at it). */
export function ledgerPath(payload) {
  return join(workspaceOf(payload), '.litmuse', 'ledger', `${safeId(payload.session_id) ?? 'session'}.jsonl`);
}

export function appendLedger(payload, entry) {
  const id = safeId(payload.session_id);
  if (!id) return;
  const dir = realStateDir(payload, 'ledger');
  if (!dir) return;
  const file = join(dir, `${id}.jsonl`);
  if (isLink(file)) return;
  mkdirSync(dirname(file), { recursive: true });
  appendFileSync(file, `${JSON.stringify({ ts: new Date().toISOString(), ...entry })}\n`);
}

export function toolName(payload) {
  return typeof payload.tool_name === 'string' ? payload.tool_name : typeof payload.tool === 'string' ? payload.tool : '';
}

export function toolInput(payload) {
  const input = payload.tool_input ?? payload.input ?? payload.arguments;
  return input && typeof input === 'object' ? input : {};
}

export function pluginVersion() {
  try {
    return JSON.parse(readFileSync(join(PLUGIN_ROOT, '.muse-plugin', 'plugin.json'), 'utf8')).version;
  } catch {
    return 'unknown';
  }
}

export function cachedLatest() {
  try {
    const dataHome = process.env.XDG_DATA_HOME || join(homedir(), '.local', 'share');
    const cache = JSON.parse(readFileSync(join(dataHome, 'litmuse', 'update-check.json'), 'utf8'));
    return typeof cache.latest === 'string' ? cache.latest : null;
  } catch {
    return null;
  }
}

export function newerThan(a, b) {
  const pa = String(a).split('.').map(Number);
  const pb = String(b).split('.').map(Number);
  for (let i = 0; i < 3; i += 1) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0);
  }
  return false;
}

// A `BLOCKED:` or `IMPOSSIBLE:` note under a plan row, read the same way by the run and the compaction snapshot. With inline
// code masked, the line starts with the marker (after `- ` or `* `) or has it right after a finished sentence
// ("Committed abc. BLOCKED: …"). A mention inside a sentence ("write BLOCKED: …"), in backticks, after "e.g." and the
// like, or after a bare ")" is not a marker. Returns `{ kind, reason }` with the reason from the unmasked line, or null.
const NOTE_AT_START = /^\s+(?:[-*]\s+)?(BLOCKED|IMPOSSIBLE):\s*(?=\S)/u;
const NOTE_AFTER_SENTENCE = /^\s+\S.*?(?<!\b(?:e\.g|i\.e|etc|cf|vs))(?:[.;!?]|\.\))\s+(BLOCKED|IMPOSSIBLE):\s*(?=\S)/u;
export function rowNote(line) {
  const masked = String(line).replace(/`[^`]*`/gu, (span) => 'x'.repeat(span.length));
  const hit = NOTE_AT_START.exec(masked) ?? NOTE_AFTER_SENTENCE.exec(masked);
  return hit ? { kind: hit[1], reason: String(line).slice(hit[0].length).trim() } : null;
}

// The open rows of a plan that carry such a note, or the mark on the row itself: the card counts them, it never shows a reason.
const MARK_ON_ROW = /^- \[ \] \d+\.\s*(?:BLOCKED|IMPOSSIBLE)\s*:/iu;
export function blockedRows(text) {
  const rows = [];
  let fenced = false;
  let open = null;
  for (const line of String(text).split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) { fenced = !fenced; continue; }
    if (fenced) continue;
    if (/^- \[[ xX]\] /.test(line)) open = line.startsWith('- [ ]') ? line : null;
    if (open && (MARK_ON_ROW.test(line) || rowNote(line))) { rows.push(open); open = null; }
  }
  return rows;
}
