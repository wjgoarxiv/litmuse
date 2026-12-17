import { lstatSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { appendLedger, block, safeId, workspaceOf, writeSession } from './common.mjs';
import { driveStop } from './autopilot.mjs';
import { RESUME_LEAD } from './resume.mjs';
import { staleInputs } from '../../skills/litgoal/scripts/check-goal.mjs';

const MAX_HOLDS = 3;
const RELEASE_NOTE = /^(BLOCKED at row \d+|PAUSED at row \d+|CANCELLED):/;
const PAUSE_WORD = /(^|\s)(stop|pause|cancel|halt|wait)(\s|[.!,?]|$)|멈춰|중단|그만|잠깐|일시\s*정지|취소/i;
export const WORK_ROUTES = new Set(['start-work', 'lit-loop', 'litgoal']);

function readText(file) {
  try {
    if (!statSync(file).isFile()) return null;
    return readFileSync(file, 'utf8');
  } catch {
    return null;
  }
}

function ledgerLines(payload) {
  const id = safeId(payload.session_id);
  if (!id) return [];
  const text = readText(join(workspaceOf(payload), '.litmuse', 'ledger', `${id}.jsonl`));
  if (!text) return [];
  return text.trim().split('\n').slice(-200).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
}

// The last explicit note decides: a release opener ends the hold, any later note or evidence line re-arms it.
function releasedByLedger(payload) {
  for (const line of ledgerLines(payload).reverse()) {
    if (line.kind === 'note') return RELEASE_NOTE.test(String(line.text ?? '').trim());
    if (line.kind === 'evidence' || line.kind === 'decision') return false;
  }
  return false;
}

function paused(payload, state = {}) {
  if (state.pauseRequested === true) return true;
  const text = payload.prompt ?? payload.last_prompt;
  return typeof text === 'string' && PAUSE_WORD.test(text);
}

// Counts holds that made no progress. A changed fingerprint resets the count; after MAX_HOLDS the turn ends once
// with a ledger note instead of looping.
function bounded(payload, state, prefix, fingerprint, label) {
  const same = state[`${prefix}Fingerprint`] === fingerprint;
  const holds = same ? state[`${prefix}Holds`] ?? 0 : 0;
  if (holds >= MAX_HOLDS) {
    if (!state[`${prefix}Released`]) {
      writeSession(payload, { ...state, [`${prefix}Released`]: true });
      appendLedger(payload, { kind: 'note', text: `${label} hold released after ${MAX_HOLDS} holds with no progress; ending the turn.` });
    }
    return null;
  }
  return { ...state, [`${prefix}Fingerprint`]: fingerprint, [`${prefix}Holds`]: holds + 1, [`${prefix}Released`]: false };
}

// A start-work run is driven by its own decision table (autopilot.mjs): continue, wrap-up, done or impossible. A
// pause word the user typed still stops the driving for that turn; a ledger note never does, because the run
// gathers what it cannot finish into the inbox instead of ending on a note.
function startWorkHold(payload, state, lead) {
  if (paused(payload, state)) return false;
  const verdict = driveStop(payload, state);
  if (!verdict) return false;
  block(lead(verdict.block));
  return true;
}

function goalDir(cwd) {
  const top = join(cwd, '.litmuse');
  const dir = join(top, 'goals');
  try {
    if (lstatSync(top).isSymbolicLink() || lstatSync(dir).isSymbolicLink() || !lstatSync(dir).isDirectory()) return null;
    return dir;
  } catch {
    return null;
  }
}

function openGoal(payload, cwd) {
  const dir = goalDir(cwd);
  const sid = safeId(payload.session_id);
  if (!dir || !sid) return null;
  for (const name of readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    let rec;
    try { rec = JSON.parse(readText(join(dir, name))); } catch { continue; }
    if (!rec || rec.session_id !== sid || rec.status !== 'active' || rec.hold === false || !Array.isArray(rec.criteria)) continue;
    // X10 first: a pass whose bound input changed is open again, named with the file. Then open criteria, then (X09) an
    // open critical unknown the session can probe; one only the user can answer does not keep the loop going.
    const stale = staleInputs(rec, cwd);
    const open = rec.criteria.find((c) => c && c.status === 'pass' && stale[c.id])
      ?? rec.criteria.find((c) => c && (c.status === 'open' || c.status === 'fail'));
    const unknown = (Array.isArray(rec.unknowns) ? rec.unknowns : []).find((u) => u?.status === 'open' && u.critical && !u.askUser);
    if (!open && !unknown) continue;
    const pass = rec.criteria.filter((c) => c && c.status === 'pass' && !stale[c.id]).length;
    const next = open
      ? `next open criterion ${open.id}${stale[open.id] ? ` (stale: ${stale[open.id].join(', ')} changed since its evidence)` : ''}: ${String(open.text ?? '').slice(0, 200)}`
      : `critical unknown ${unknown.id}: ${String(unknown.text ?? '').slice(0, 200)} (probe: ${String(unknown.probe ?? '').slice(0, 120)})`;
    return { path: `.litmuse/goals/${name}`, criterion: open ? open.id : unknown.id, loop: join(dir, `${name.replace(/\.json$/u, '')}.autoloop.json`), key: `${name}:${rec.objective ?? ''}`, next, pass, total: rec.criteria.length, updated: String(rec.updated ?? '') };
  }
  return null;
}

// X08: the autoloop brake. At most AUTOLOOP_MAX holds or AUTOLOOP_MS from the first hold for one goal; the count is
// written before the hold, and a counter that cannot be read or written lets the stop through.
export const AUTOLOOP_MAX = 8;
export const AUTOLOOP_MS = 30 * 60 * 1000;

/** Read-only, for the card and evidence: the brake's count for the goal file `name` in `dir`, or null when none. */
export function readAutoloop(dir, name, objective, now = Date.now()) {
  try {
    const saved = JSON.parse(readFileSync(join(dir, `${name.replace(/\.json$/u, '')}.autoloop.json`), 'utf8'));
    if (!saved || saved.goal !== `${name}:${objective ?? ''}`) return null;
    const firstAt = Number(saved.firstAt) || now;
    return { n: Number(saved.n) || 0, max: AUTOLOOP_MAX, leftMin: Math.max(0, Math.round((AUTOLOOP_MS - (now - firstAt)) / 60000)) };
  } catch {
    return null;
  }
}
function autoloopCount(goal, now = Date.now()) {
  try {
    let saved = null;
    try { saved = JSON.parse(readFileSync(goal.loop, 'utf8')); } catch (e) { if (e.code !== 'ENOENT') return null; }
    const same = saved && saved.goal === goal.key;
    const n = same ? Number(saved.n) || 0 : 0;
    const firstAt = same ? Number(saved.firstAt) || now : now;
    if (n >= AUTOLOOP_MAX || now - firstAt > AUTOLOOP_MS) return null;
    writeFileSync(goal.loop, JSON.stringify({ goal: goal.key, n: n + 1, firstAt }));
    return { n: n + 1, leftMin: Math.max(0, Math.round((AUTOLOOP_MS - (now - firstAt)) / 60000)) };
  } catch {
    return null;
  }
}

function goalHold(payload, state, lead) {
  if (!WORK_ROUTES.has(state.route) || process.env.LITMUSE_GOAL_HOLD === '0' || paused(payload, state) || releasedByLedger(payload)) return false;
  const turn = payload.turn_id ?? state.turnId ?? 'turn';
  if (state.goalHeldFor === turn) return false;
  const goal = openGoal(payload, workspaceOf(payload));
  if (!goal) return false;
  const next = bounded(payload, state, 'goal', `${goal.path}:${goal.updated}:${goal.pass}`, 'litgoal');
  if (!next) return false;
  const loop = autoloopCount(goal);
  if (!loop) return false;
  writeSession(payload, { ...next, goalHeldFor: turn });
  block(lead(`LitMuse litgoal: ${goal.path} is ${goal.pass}/${goal.total} passed; ${goal.next}. Work it, or close the record honestly as blocked with the obstacle, then end the turn. (${loop.n}/${AUTOLOOP_MAX}, ${loop.leftMin} min left)`));
  return true;
}

// block() exits the process; the returns only matter when it is stubbed. A start-work run is driven by its plan
// alone, so the litgoal hold stays off there and the run's own budget is the whole budget.
// `compacted` says a compaction happened since the last stop and SessionStart did not resume it: the one
// continuation then leads with the handoff line, so the resume never becomes a second held turn.
export function continuationHold(payload, state, { compacted = false } = {}) {
  const lead = (text) => (compacted ? `${RESUME_LEAD} ${text}` : text);
  try {
    if (state.route === 'start-work') return startWorkHold(payload, state, lead);
    return goalHold(payload, state, lead);
  } catch {
    return false;
  }
}

// The work a compaction interrupts: this session's active, unpaused start-work run, else the open goal that a work
// route of this session holds. Null when nothing would continue.
export function activeWork(payload, state) {
  if (!state || state.corrupt) return null;
  const run = state.run;
  if (run && run.status === 'active' && !run.paused && !paused(payload, state)) return { kind: 'run', plan: String(run.plan ?? 'its plan') };
  if (!WORK_ROUTES.has(state.route) || state.route === 'start-work' || process.env.LITMUSE_GOAL_HOLD === '0' || paused(payload, state) || releasedByLedger(payload)) return null;
  const goal = openGoal(payload, workspaceOf(payload));
  return goal ? { kind: 'goal', path: goal.path, criterion: String(goal.criterion ?? '').slice(0, 40) } : null;
}
