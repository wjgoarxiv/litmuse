// Q01 receipt gate and Q02 verifyNudge. PostToolUse records each code edit and each check run (an allowlisted test
// command, with whether it passed) next to the session's route state; Stop compares them.
// - receiptGate (config, default shadow): a session that ran lit-loop, litwork or start-work and changed code after its
//   last passing check is logged (shadow) or held (enforce, at most twice per prompt, then let go with a reason).
// - verifyNudge (config, default off): in any session, a turn end after a code edit with no check since is held once
//   per edit; a failing check counts as a check that ran.
// Muse does not show a hook's systemMessage, so a shadow warning is in `.litmuse/receipts/<session>.jsonl` (host limit).
// Unreadable state, a re-entered stop, a doc-only edit or a project with no known check: the stop goes through.
import { appendFileSync, existsSync, lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { readSession, safeId, sessionFile, workspaceOf } from './common.mjs';
import { CHECK_ALLOWLIST } from './goal.mjs';

export const RECEIPT_MODES = ['off', 'shadow', 'enforce'];
const CODE = /\.(?:[cm]?[jt]sx?|py|go|rs|java|kt|swift|rb|php|c|cc|cpp|h|hpp|cs|scala|sh|lua|dart|vue|svelte|html?|css|scss)$/iu;
const GATED_ROUTES = new Set(['lit-loop', 'litwork', 'start-work']);
const MAX_HOLDS = 2;

const dataHome = (env) => (isAbsolute(env.XDG_DATA_HOME ?? '') ? resolve(env.XDG_DATA_HOME) : join(env.HOME || homedir(), '.local', 'share'));
export function receiptSettings(env = process.env) {
  let saved = {};
  try {
    const file = join(dataHome(env), 'litmuse', 'config.json');
    if (!lstatSync(file).isSymbolicLink()) saved = JSON.parse(readFileSync(file, 'utf8')) ?? {};
  } catch { saved = {}; }
  return { gate: RECEIPT_MODES.includes(saved.receiptGate) ? saved.receiptGate : 'shadow', nudge: saved.verifyNudge === 'on' };
}

const fileOf = (payload) => sessionFile(payload)?.replace(/\.json$/, '.receipts.json') ?? null;
function read(payload) {
  const file = fileOf(payload);
  if (!file || !existsSync(file)) return {};
  return JSON.parse(readFileSync(file, 'utf8'));
}
function write(payload, data) {
  const file = fileOf(payload);
  if (!file) return;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(data));
}

export const isCheck = (command) => CHECK_ALLOWLIST.some((re) => re.test(String(command ?? '').trim()));

// Q03: files a browser renders as the interface. A folder name alone (`app/`) does not count.
const INTERFACE = /\.(?:html?|css|scss|sass|less|[jt]sx|vue|svelte)$/iu;
// A probe is a browser check run from the shell. The frontend-ui-ux stub ships SKILL.md only (LitMuse's stub rule), so
// LitMuse ships no probe script of its own and recognizes the common browser test runners instead.
const PROBE = /^(?:npx\s+)?(?:playwright\s+test|agent-browser\b|lighthouse\b|pa11y\b|cypress\s+run|npm\s+run\s+(?:e2e|test:e2e|probe|test:ui))/u;
const PROBE_ROUTES = new Set(['lit-loop', 'litwork', 'litgoal', 'frontend-ui-ux']);

/** PostToolUse of a write: a code path moves the edit counter; an interface path arms the probe gate for this prompt. */
export function recordEdit(payload, paths) {
  if (!paths.some((p) => CODE.test(p))) return;
  const data = read(payload);
  const ui = paths.some((p) => INTERFACE.test(p)) ? { uiEdit: (data.uiEdit ?? 0) + 1, uiPrompt: readSession(payload)?.turnId ?? null } : {};
  write(payload, { ...data, edit: (data.edit ?? 0) + 1, editAt: Date.now(), ...ui });
}

/** True when a code edit was recorded after `at`. */
export const codeEditedSince = (payload, at) => (read(payload).editAt ?? 0) >= at;

/** A browser probe run from the shell: passed counts only when it ran after the last interface edit. */
export function recordProbe(payload, command, ok) {
  if (!PROBE.test(String(command ?? '').trim())) return;
  const data = read(payload);
  write(payload, { ...data, probedUi: data.uiEdit ?? 0, ...(ok ? { probeOkUi: data.uiEdit ?? 0 } : {}) });
}

/** Stop: hold a lit turn that edited the interface until a probe passed, or the reply names `Interface limitation:`. */
export function probeStop(payload, { route, prompt, planned = [], reply = '' }) {
  if (payload.stop_hook_active === true || route === 'start-work') return null;
  if (!PROBE_ROUTES.has(route) && !planned.includes('frontend-ui-ux')) return null;
  const data = read(payload);
  if (!data.uiEdit || data.uiPrompt !== prompt || (data.probeOkUi ?? -1) >= data.uiEdit) return null;
  const limitation = /^\s*Interface limitation:\s*(\S.*)$/mu.exec(reply);
  if (limitation) return { note: `LitMuse interface probe skipped: Interface limitation: ${limitation[1].slice(0, 200)}` };
  const holds = data.probeHoldsFor === prompt ? data.probeHolds ?? 0 : 0;
  if (holds >= MAX_HOLDS) return { note: `LitMuse interface probe: still no clean probe after ${MAX_HOLDS} holds; the turn ends. Tell the user the interface was not probed.` };
  write(payload, { ...data, probeHoldsFor: prompt, probeHolds: holds + 1 });
  return { block: 'LitMuse interface probe: this turn changed interface files and no browser probe passed since. Run one (for example `npx playwright test`, or open the page with agent-browser and check it), or end the reply with one line `Interface limitation: <why>` when no browser can run here.' };
}

/** PostToolUse / PostToolUseFailure of a shell call: an allowlisted check records its result. */
export function recordCheck(payload, command, ok) {
  recordProbe(payload, command, ok);
  if (!isCheck(command)) return;
  const data = read(payload);
  const at = Date.now();
  write(payload, { ...data, checkedEdit: data.edit ?? 0, check: String(command).trim(), ...(ok ? { passedEdit: data.edit ?? 0, passedAt: at } : {}) });
}

function knownCheck(cwd, data) {
  if (data.check) return data.check;
  try {
    if (JSON.parse(readFileSync(join(cwd, 'package.json'), 'utf8'))?.scripts?.test) return 'npm test';
  } catch { /* no package check */ }
  return null;
}

function logShadow(payload, entry) {
  const id = safeId(payload.session_id);
  if (!id) return;
  const file = join(workspaceOf(payload), '.litmuse', 'receipts', `${id}.jsonl`);
  mkdirSync(dirname(file), { recursive: true });
  appendFileSync(file, `${JSON.stringify({ ts: new Date().toISOString(), ...entry })}\n`);
}

/**
 * Stop: { block: message } to hold the turn, { note } to let it end with a line, or null. `route` is the session's
 * active route, `prompt` the prompt's turn id (holds are counted per prompt).
 */
export function receiptStop(payload, { route, prompt }) {
  if (payload.stop_hook_active === true) return null;
  const { gate, nudge } = receiptSettings();
  const data = read(payload);
  const edit = data.edit ?? 0;
  if (!edit) return null;
  const check = knownCheck(workspaceOf(payload), data);
  if (!check) return null;
  if (gate !== 'off' && GATED_ROUTES.has(route) && (data.passedEdit ?? -1) < edit) {
    const line = `code changed after the last passing check; run \`${check}\``;
    if (gate === 'shadow') {
      if (data.shadowFor !== edit) {
        logShadow(payload, { mode: 'shadow', route, check, edit });
        write(payload, { ...data, shadowFor: edit });
      }
      return { note: `LitMuse receipt gate (shadow): ${line}.` };
    }
    const holds = data.holdsFor === prompt ? data.holds ?? 0 : 0;
    if (holds >= MAX_HOLDS) return { note: `LitMuse receipt gate gave up after ${MAX_HOLDS} holds for this prompt: ${line} still has no passing run. Say so to the user.` };
    write(payload, { ...data, holdsFor: prompt, holds: holds + 1 });
    return { block: `LitMuse receipt gate: ${line} now and end the turn after it passes. When it fails, fix the cause or say plainly which test fails.` };
  }
  if (nudge && (data.checkedEdit ?? -1) < edit && data.nudgedEdit !== edit) {
    write(payload, { ...data, nudgedEdit: edit });
    return { block: `LitMuse verify reminder: code was edited and no check ran since. Run \`${check}\` once, then end the turn. This reminder runs once per edit.` };
  }
  return null;
}
