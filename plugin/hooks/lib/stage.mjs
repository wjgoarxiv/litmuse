import { readFileSync, writeFileSync, mkdirSync, lstatSync, renameSync, realpathSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { createHash } from 'node:crypto';
import { projectOf, safeId, workspaceOf } from './common.mjs';

// Per-session stage record: the live "LIT card" data. Muse's /hud cannot show plugin text, so the hooks keep this
// record and `/lit-status` / `litmuse status --card` render it. Every write is best effort: a failure here must
// never change a hook's output or exit code.
const MAX_LANES = 20;
const MAX_BYTES = 16 * 1024;
const MAX_TEXT = 200;

export function stageRoot(env = process.env) {
  const stateHome = env.XDG_STATE_HOME || join(env.HOME || homedir(), '.local', 'state');
  return join(stateHome, 'litmuse', 'stage');
}

export function workspaceHash(cwd) {
  let real;
  try { real = realpathSync(cwd); } catch { real = resolve(cwd); }
  return createHash('sha256').update(real).digest('hex').slice(0, 16);
}

export function stageFile(cwd, sessionId, env = process.env) {
  const id = safeId(sessionId);
  return id ? join(stageRoot(env), `${id}.json`) : null;
}

export function latestFile(env = process.env) {
  return join(stageRoot(env), 'latest.json');
}

export function isLink(p) {
  try { return lstatSync(p).isSymbolicLink(); } catch { return false; }
}

// The stage directory (and the litmuse directory above it) must be real directories, and so must the target file.
export function safeDir(dir) {
  const parent = join(dir, '..');
  if (isLink(dir) || isLink(parent)) return false;
  try { mkdirSync(dir, { recursive: true }); } catch { return false; }
  return !isLink(dir) && lstatSync(dir).isDirectory();
}

export function atomicWrite(file, data) {
  if (isLink(file)) return false;
  const text = `${JSON.stringify(data, null, 2)}\n`;
  if (Buffer.byteLength(text) > MAX_BYTES) return false;
  const tmp = `${file}.tmp-${process.pid}`;
  writeFileSync(tmp, text);
  renameSync(tmp, file);
  return true;
}

function clip(v) {
  return typeof v === 'string' ? v.slice(0, MAX_TEXT) : v;
}

export function readStage(file) {
  try {
    const rec = JSON.parse(readFileSync(file, 'utf8'));
    return rec && typeof rec === 'object' && !Array.isArray(rec) ? rec : null;
  } catch {
    return null;
  }
}

// mutate(record) returns the next record (or nothing to keep it). Never throws. `pointer: false` leaves
// `latest.json` alone, for writes that say nothing about which session the user is driving.
export function updateStage(payload, mutate, env = process.env, { pointer = true } = {}) {
  try {
    const cwd = workspaceOf(payload);
    const file = stageFile(cwd, payload.session_id, env);
    if (!file) return false;
    const dir = stageRoot(env);
    if (!safeDir(dir)) return false;
    const now = Date.now();
    const prev = readStage(file) ?? { version: 1, session: payload.session_id, lanes: [] };
    const next = mutate({ ...prev, lanes: Array.isArray(prev.lanes) ? [...prev.lanes] : [] }, now) ?? prev;
    next.cwd = cwd;
    next.workspace = workspaceHash(cwd);
    next.updated = now;
    next.lanes = next.lanes.slice(-MAX_LANES);
    for (const k of ['route', 'keyword', 'plan', 'kind']) if (k in next) next[k] = clip(next[k]);
    if (!atomicWrite(file, next)) return false;
    if (!pointer) return true;
    const latest = readStage(latestFile(env)) ?? {};
    latest[next.workspace] = { session: payload.session_id, updated: now };
    atomicWrite(latestFile(env), latest);
    return true;
  } catch {
    return false;
  }
}

export function recordRoute(payload, { route, keyword = null, kind, plan = null, activatedAt = null, skills = null }, env = process.env) {
  return updateStage(payload, (rec, now) => {
    rec.route = route ?? null;
    rec.keyword = keyword;
    rec.kind = kind;
    if (activatedAt !== null) rec.activatedAt = activatedAt ?? now;
    if (plan !== null) rec.plan = plan;
    if (kind === 'ignite' && plan === null) delete rec.plan;
    // The skill plan's ids (primary first) when the prompt matched more than one skill.
    if (Array.isArray(skills) && skills.length > 1) rec.skills = skills.slice(0, 3).map(String);
    else if (kind === 'ignite') delete rec.skills;
    return rec;
  }, env);
}

// The one record a fired suggestion note leaves: the rule ids and when, newest only. It is no route, and it never
// moves the pointer to the session the card follows.
// `withheld` names rules that fired but were not offered (a core skill, or an extra with no installed copy), so the record still
// shows the hook read the prompt and chose to add nothing.
export function recordSuggestion(payload, rules, env = process.env, withheld = []) {
  return updateStage(payload, (rec, now) => {
    if (!('route' in rec)) rec.route = null;
    const ids = (list) => list.slice(0, 5).map((id) => String(id).slice(0, MAX_TEXT));
    rec.suggested = { rules: ids(rules), ...(withheld.length ? { withheld: ids(withheld) } : {}), at: now };
    return rec;
  }, env, { pointer: false });
}

function laneId(payload) {
  for (const k of ['agent_id', 'subagent_id', 'child_session_id', 'tool_use_id']) {
    const id = safeId(payload[k]);
    if (id) return id;
  }
  return null;
}

function laneType(payload) {
  for (const k of ['agent_type', 'subagent_type', 'agent_name', 'role']) {
    if (typeof payload[k] === 'string' && payload[k]) return clip(payload[k]);
  }
  return 'subagent';
}

export function recordLaneStart(payload, env = process.env) {
  return updateStage(payload, (rec, now) => {
    const id = laneId(payload) ?? `lane-${now}-${rec.lanes.length + 1}`;
    rec.lanes.push({ id, type: laneType(payload), startedAt: now, lastActivityAt: now, status: 'running' });
    return rec;
  }, env);
}

export function touchLaneActivity(payload, env = process.env) {
  const id = laneId(payload);
  if (!id) return false;
  return updateStage(payload, (rec, now) => {
    const lane = rec.lanes.find((l) => l.status === 'running' && l.id === id);
    if (lane) lane.lastActivityAt = now;
    return rec;
  }, env, { pointer: false });
}

export function recordLaneStop(payload, env = process.env) {
  return updateStage(payload, (rec, now) => {
    const id = laneId(payload);
    const running = rec.lanes.filter((l) => l.status === 'running');
    // Payloads without an id close the longest-running lane.
    const lane = (id && running.find((l) => l.id === id)) || running[0];
    if (!lane) return rec;
    const failed = /fail|error/i.test(String(payload.status ?? '')) || Boolean(payload.error);
    lane.endedAt = now;
    lane.status = failed ? 'failed' : 'done';
    return rec;
  }, env);
}

/** Closes one running helper by id (`lit lane-finalize`, owner session only); true when one was closed. */
export function finalizeLane(payload, id, env = process.env) {
  let closed = false;
  updateStage(payload, (rec, now) => {
    const lane = rec.lanes.find((l) => l.status === 'running' && l.id === id);
    if (lane) { lane.status = 'finalized'; lane.endedAt = now; closed = true; }
    return rec;
  }, env);
  return closed;
}

// Running tasks: a shell call from its PreToolUse until its PostToolUse or PostToolUseFailure. A task with no close
// after 2 hours is dropped. A shell that keeps running after its result came back is not modelled (host probe owed).
export const TASK_STALE_MS = 2 * 60 * 60 * 1000;
const MAX_TASKS = 8;
export const openTasks = (rec, now = Date.now()) => (Array.isArray(rec?.tasks) ? rec.tasks : [])
  .filter((t) => t && t.status === 'running' && Number.isFinite(t.startedAt) && now - t.startedAt <= TASK_STALE_MS);

// A running command can carry a secret, and the stage record is a file the card prints, so values are masked before
// it is stored: URL credentials, a header that names a credential, the value after a flag whose name holds a secret
// word (also when it reads the value from a redirect), and every `NAME=value` assignment (the name stays). Also
// `user:password` after `-u`/`--user`, a query parameter whose name holds a secret word, mysql's attached `-p<value>`,
// and a token-shaped word anywhere (known prefixes, or a 32+ character base64 or hex run that is not a commit id).
// Control characters become spaces and bidi marks are dropped first, so the card prints the row as typed.
const SECRET_SRC = 'token|key|secret|password|passwd|pwd|auth(?!or)|bearer|credential';
const SECRET_WORD = new RegExp(SECRET_SRC, 'i');
const VALUE = String.raw`("[^"]*"|'[^']*'|\S+)`;
const FLAG = String.raw`--?[A-Za-z0-9_-]*(?:${SECRET_SRC})[A-Za-z0-9_-]*`;
const EDGE = String.raw`(^|[\s=:'"(])`;
const PREFIXED = new RegExp(String.raw`${EDGE}(?:(?:ghp|gho|ghu|ghs|ghr|npm)_[A-Za-z0-9]{16,}|github_pat_[A-Za-z0-9_]{16,}|sk-[A-Za-z0-9_-]{8,}|xox[abposr]-[A-Za-z0-9-]{8,}|AKIA[A-Z0-9]{12,})`, 'g');
const LONG_RUN = new RegExp(String.raw`${EDGE}([A-Za-z0-9+]{32,}={0,2})(?=$|[\s'")&|;])`, 'g');
const longSecret = (run) => /[A-Za-z]/.test(run) && /\d/.test(run) && !/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(run);
export function maskCommand(command) {
  return String(command ?? '').replace(/\p{Cc}/gu, ' ').replace(/[‎‏‪-‮⁦-⁩]/gu, '').replace(/\s+/g, ' ').trim()
    .replace(/\b([a-z][a-z0-9+.-]*:\/\/)[^\s/@]+@/gi, '$1…@')
    .replace(new RegExp(String.raw`([?&][^=&\s"'#?]*(?:${SECRET_SRC})[^=&\s"'#?]*=)[^&\s"'#]+`, 'gi'), '$1…')
    .replace(new RegExp(String.raw`(^|\s)(-H|--header)(=|\s+)${VALUE}`, 'g'), (all, lead, flag, sep, value) => (SECRET_WORD.test(value) ? `${lead}${flag}${sep}…` : all))
    .replace(new RegExp(String.raw`(^|\s)-H(?=[^\s=])${VALUE}`, 'g'), (all, lead, value) => (SECRET_WORD.test(value) ? `${lead}-H…` : all))
    .replace(new RegExp(String.raw`(^|\s)(-u|--user)(=|\s+)${VALUE}`, 'g'), (all, lead, flag, sep, value) => (value.includes(':') ? `${lead}${flag}${sep}…` : all))
    .replace(new RegExp(String.raw`(^|\s)-u(?=[^\s=])${VALUE}`, 'g'), (all, lead, value) => (value.includes(':') ? `${lead}-u…` : all))
    .replace(/((?:^|\s)(?:\S*\/)?(?:mysql|mysqldump|mysqladmin|mariadb)\s(?:[^;&|]*?\s)?)-p(?=\S)\S+/g, '$1-p…')
    .replace(new RegExp(String.raw`(^|\s)(${FLAG})(\s+)(<<<|<<|<)(\s*)${VALUE}`, 'gi'), '$1$2$3$4$5…')
    .replace(new RegExp(String.raw`(^|\s)(${FLAG})(=|\s+)(?!-|<)${VALUE}`, 'gi'), '$1$2$3…')
    .replace(new RegExp(String.raw`(^|\s)([A-Za-z_][A-Za-z0-9_]*)=${VALUE}`, 'g'), '$1$2=…')
    .replace(PREFIXED, '$1…')
    .replace(LONG_RUN, (all, lead, run) => (longSecret(run) ? `${lead}…` : all));
}

// Tasks and the waiting mark follow the project the run state follows, so a call from a sub folder or a nested
// checkout lands on the record the card at the project root reads.
const atProject = (payload) => ({ ...payload, cwd: projectOf(payload) });

export function recordTaskStart(raw, command, env = process.env) {
  const payload = atProject(raw);
  return updateStage(payload, (rec, now) => {
    const tasks = openTasks(rec, now);
    const text = maskCommand(command);
    tasks.push({ id: safeId(payload.tool_use_id) ?? `task-${now}`, command: clip(text || 'shell'), startedAt: now, status: 'running' });
    rec.tasks = tasks.slice(-MAX_TASKS);
    return rec;
  }, env, { pointer: false });
}

// Closes the task with this call's id, or the oldest one when the payload carries none. No open task: no write.
export function recordTaskEnd(raw, env = process.env) {
  const payload = atProject(raw);
  const file = stageFile(workspaceOf(payload), payload.session_id, env);
  if (!file || !openTasks(readStage(file)).length) return false;
  return updateStage(payload, (rec, now) => {
    const tasks = openTasks(rec, now);
    const id = safeId(payload.tool_use_id);
    const at = id && tasks.some((t) => t.id === id) ? tasks.findIndex((t) => t.id === id) : 0;
    tasks.splice(at, 1);
    rec.tasks = tasks;
    return rec;
  }, env, { pointer: false });
}

// A start-work run that showed its wrap-up list waits on the user until the next typed prompt.
// Y01: host facts the hooks observed themselves. `childBinding` is set the first time a SubagentStart payload named a
// child session id during a run, so a working helper's own calls can be bound to the run guard.
const hostFactsFile = (env) => join(dirname(stageRoot(env)), 'host-facts.json');
export function readHostFacts(env = process.env) {
  try {
    const file = hostFactsFile(env);
    if (lstatSync(file).isSymbolicLink()) return {};
    return JSON.parse(readFileSync(file, 'utf8')) ?? {};
  } catch {
    return {};
  }
}
export function recordHostFact(key, value, env = process.env) {
  const file = hostFactsFile(env);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify({ ...readHostFacts(env), [key]: value }));
}

// S16: a newly parked step, masked, on the stage record, so the watched card can send one notice for it.
export function recordParked(raw, { id, command }, env = process.env) {
  const payload = atProject(raw);
  return updateStage(payload, (rec) => {
    rec.parked = [...(Array.isArray(rec.parked) ? rec.parked : []), { id: String(id), text: maskCommand(command).slice(0, 200) }].slice(-20);
    return rec;
  }, env, { pointer: false });
}

export function recordWaiting(raw, on, env = process.env) {
  const payload = atProject(raw);
  const file = stageFile(workspaceOf(payload), payload.session_id, env);
  if (!file || (!on && !readStage(file)?.waiting)) return false;
  return updateStage(payload, (rec, now) => {
    if (on) rec.waiting = { since: now };
    else delete rec.waiting;
    return rec;
  }, env, { pointer: false });
}

// Liveness: each session's last hook event as one small record, `stage/liveness/<session>.json`, apart from the
// stage record so a tool call never rewrites `latest.json`. PostToolUse and its failure twin say `alive`, Stop says
// `idle`, SessionEnd says `ended`. The card reads these to sort other sessions into running, idle and gone. A
// repeat of the same state inside 30 s writes nothing unless the stage record is newer than the mark, so a busy session costs one write per half minute.
export const LIVENESS_STATES = Object.freeze(['alive', 'idle', 'ended']);
const LIVENESS_REPEAT_MS = 30_000;
// A herdr pane id is short and plain (`w2B:p3`); anything else is dropped rather than stored.
const PANE_ID = /^[A-Za-z0-9][A-Za-z0-9:_-]{0,31}$/;

export function livenessDir(env = process.env) {
  return join(stageRoot(env), 'liveness');
}

export function readLiveness(env = process.env) {
  try {
    return readdirSync(livenessDir(env)).filter((n) => n.endsWith('.json')).map((n) => readStage(join(livenessDir(env), n))).filter(Boolean);
  } catch {
    return [];
  }
}

export function markLiveness(payload, state, { env = process.env, now = Date.now() } = {}) {
  try {
    const id = safeId(payload?.session_id);
    if (!id || !LIVENESS_STATES.includes(state)) return false;
    const root = stageRoot(env);
    const dir = livenessDir(env);
    if (isLink(root) || !safeDir(dir)) return false;
    const file = join(dir, `${id}.json`);
    const prev = isLink(file) ? null : readStage(file);
    // A repeat is skipped only while nothing newer happened: a stage record written since the last mark (a new prompt, a wait)
    // means the mark is stale, so a second Stop inside the window still lands.
    const stageUpdated = Number(readStage(stageFile(workspaceOf(payload), id, env))?.updated) || 0;
    if (prev && prev.state === state && now - Date.parse(prev.at) < LIVENESS_REPEAT_MS && stageUpdated <= Date.parse(prev.at)) return false;
    const cwd = workspaceOf(payload);
    const pane = typeof env.HERDR_PANE_ID === 'string' && PANE_ID.test(env.HERDR_PANE_ID) ? env.HERDR_PANE_ID : null;
    return atomicWrite(file, { version: 1, session: id, state, at: new Date(now).toISOString(), cwd, workspace: workspaceHash(cwd), pane });
  } catch {
    return false;
  }
}

// Another session that runs start-work in this workspace and showed life in the last 15 minutes, as { session, plan },
// or null. A session that ended, or went quiet longer than that, holds nothing.
export const RUN_HOLD_MS = 15 * 60_000;
export function liveRunElsewhere(payload, env = process.env, now = Date.now()) {
  const here = workspaceHash(workspaceOf(payload));
  const beats = new Map(readLiveness(env).map((rec) => [rec.session, rec]));
  let names = [];
  try { names = readdirSync(stageRoot(env)).filter((n) => n.endsWith('.json') && n !== 'latest.json'); } catch { return null; }
  for (const name of names) {
    const rec = readStage(join(stageRoot(env), name));
    if (!rec || rec.session === payload.session_id || rec.workspace !== here || rec.route !== 'start-work') continue;
    const beat = beats.get(rec.session);
    if (beat && beat.state !== 'ended' && now - Date.parse(beat.at) <= RUN_HOLD_MS) return { session: rec.session, plan: rec.plan ?? null };
  }
  return null;
}

// The plugin version this session's hooks and skills were loaded from, for the card's restart chip.
export function recordLoadedVersion(payload, version, env = process.env) {
  if (typeof version !== 'string' || !/^\d+\.\d+\.\d+/.test(version)) return false;
  return updateStage(payload, (rec) => ({ ...rec, loadedVersion: version }), env, { pointer: false });
}

export function recordSessionEnd(payload, env = process.env) {
  return updateStage(payload, (rec, now) => {
    rec.route = null;
    rec.kind = 'end';
    rec.endedAt = now;
    for (const l of rec.lanes) {
      if (l.status === 'running') { l.status = 'done'; l.endedAt = now; }
    }
    return rec;
  }, env);
}
