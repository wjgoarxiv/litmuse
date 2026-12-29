// M03: `lit-handoff auto on <percent> [compact]`, `off`, `status`. The choice is kept per project in
// `.litmuse/handoff/auto.json` (an explicit `off` is kept there too, as `{"off":true}`). When a project has no file, the
// user's default applies: `autoHandoffDefault` in LitMuse's config.json, which the installer's dial and `litmuse config`
// write. No percent is built in, so with neither it is off. The Stop hook reads Muse's own context estimate (context-usage.mjs)
// and, the first time a session reaches the percent, saves the snapshot and asks the model once for a lit-handoff note.
// A hook cannot start a compaction in Muse, so `compact` keeps the reminder to type `/compact` (host limit).
// M06: the context-pressure notice, raised only by a record Muse wrote about the context itself.
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { safeId, sessionFile, workspaceOf } from './common.mjs';
import { contextUsage, hostContextEvent } from './context-usage.mjs';
import { inOwnFolder, resolveProjectStateRoot } from './workflow-stack.mjs';
import { writeSnapshot } from './handoff-snapshot.mjs';
import { keepFolder } from './session-folder.mjs';

const AUTO = /^\s*\/?(?:litmuse:)?lit(?:-|\s+)handoff\s+auto\s+(on|off|status)(?:\s+(\S+))?(?:\s+(compact))?\s*$/iu;
const NO_COMPACT = 'LitMuse cannot start a compaction in Muse (a hook has no such call), so at the percent the model writes the handoff and reminds you to type `/compact`.';

const settingPath = (payload) => join(resolveProjectStateRoot(workspaceOf(payload)), '.litmuse', 'handoff', 'auto.json');

const percentOk = (v) => Number.isInteger(v) && v >= 1 && v <= 99;
const MAX_USER_FILE = 64 * 1024;
const INVALID = Symbol('invalid');

const dataHome = (env) => (isAbsolute(env.XDG_DATA_HOME ?? '') ? resolve(env.XDG_DATA_HOME) : join(env.HOME || homedir(), '.local', 'share'));

/** The user's default from LitMuse's config.json: a percent, 'off', INVALID for a value that does not add up, or undefined when unset or the file is unusable (a link, a folder, too large, not an object). */
function userDefault(env) {
  try {
    const file = join(dataHome(env), 'litmuse', 'config.json');
    const st = lstatSync(file);
    if (st.isSymbolicLink() || !st.isFile() || st.size > MAX_USER_FILE) return undefined;
    const saved = JSON.parse(readFileSync(file, 'utf8'));
    if (!saved || typeof saved !== 'object' || Array.isArray(saved) || !('autoHandoffDefault' in saved)) return undefined;
    const value = saved.autoHandoffDefault;
    return value === 'off' || percentOk(value) ? value : INVALID;
  } catch {
    return undefined;
  }
}

/** The user default alone, for `config` and the installer: { state: 'on', percent } | { state: 'off' } | { state: 'invalid' } | { state: 'unset' }. */
export function userAutoHandoff(env = process.env) {
  const value = userDefault(env);
  if (value === undefined) return { state: 'unset' };
  if (value === INVALID) return { state: 'invalid' };
  return value === 'off' ? { state: 'off' } : { state: 'on', percent: value };
}

function projectChoice(payload) {
  const file = settingPath(payload);
  try {
    if (lstatSync(file).isSymbolicLink()) return { state: 'invalid' };
    const saved = JSON.parse(readFileSync(file, 'utf8'));
    if (saved?.off === true) return { state: 'off' };
    return percentOk(saved?.percent) ? { state: 'on', percent: saved.percent, compact: saved.compact === true } : { state: 'invalid' };
  } catch {
    return existsSync(file) ? { state: 'invalid' } : null;
  }
}

/** What is in force here and where it comes from: { state: 'on' | 'off' | 'invalid', percent?, compact?, source: 'project' | 'user' | 'default' }. A project's own choice (an explicit off too) wins over the user default. */
export function autoHandoffState(payload, env = process.env) {
  const project = projectChoice(payload);
  if (project) return { ...project, source: 'project' };
  const user = userAutoHandoff(env);
  if (user.state === 'on') return { state: 'on', percent: user.percent, compact: false, source: 'user' };
  if (user.state === 'invalid') return { state: 'invalid', source: 'user' };
  return { state: 'off', source: user.state === 'off' ? 'user' : 'default' };
}

/** The choice in force: { percent, compact, source } when on, { invalid: true, source } when a setting does not add up, else null. */
export function readAutoHandoff(payload, env = process.env) {
  const now = autoHandoffState(payload, env);
  if (now.state === 'on') return { percent: now.percent, compact: now.compact, source: now.source };
  return now.state === 'invalid' ? { invalid: true, source: now.source } : null;
}

function save(payload, value) {
  const file = settingPath(payload);
  if (inOwnFolder(dirname(file))) return false;
  mkdirSync(dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify(value)}\n`);
  renameSync(tmp, file);
  return true;
}

/** The one-line answer to a typed `lit-handoff auto …`, or null when the prompt is not one. */
export function answerAutoHandoff(payload) {
  const m = AUTO.exec(String(payload.prompt ?? ''));
  if (!m) return null;
  const [, verb, arg, compact] = m;
  const word = verb.toLowerCase();
  if (word === 'status') {
    const now = autoHandoffState(payload);
    const where = { project: 'this project', user: 'your default for every project', default: 'the product default' }[now.source];
    if (now.state === 'invalid') {
      return now.source === 'user'
        ? 'Automatic handoff: your saved default does not add up (handoff ⚠); run `litmuse config autoHandoffDefault <percent|off>`, or type `lit-handoff auto on <percent>` for this project.'
        : 'Automatic handoff: the saved setting does not add up (handoff ⚠); type `lit-handoff auto on <percent>` or `lit-handoff auto off`.';
    }
    if (now.state === 'off') return now.source === 'default' ? 'Automatic handoff is off for this project.' : `Automatic handoff is off for this project (${now.source === 'project' ? 'set here' : 'your default for every project is off'}).`;
    return `Automatic handoff is on at ${now.percent}% (${where}${now.source === 'user' ? '; `lit-handoff auto off` or `on <percent>` changes it for this project only' : ''})${now.compact ? ` (compact asked; ${NO_COMPACT})` : ''}.`;
  }
  if (word === 'off') {
    // An explicit off is a choice: it is kept, so a user default cannot turn the handoff back on here.
    if (!save(payload, { off: true })) return 'Automatic handoff could not be saved in this folder; nothing changed.';
    return 'Automatic handoff is off for this project.';
  }
  const percent = /^\d{1,2}%?$/u.test(arg ?? '') ? Number.parseInt(arg, 10) : NaN;
  if (!(percent >= 1 && percent <= 99)) return 'Automatic handoff needs a percent from 1 to 99, for example `lit-handoff auto on 60`; nothing changed.';
  if (!save(payload, { percent, compact: Boolean(compact) })) return 'Automatic handoff could not be saved in this folder; nothing changed.';
  return `Automatic handoff is on at ${percent}% for this project.${compact ? ` ${NO_COMPACT}` : ''}`;
}

const spentMark = (payload) => sessionFile(payload)?.replace(/\.json$/, '.auto-handoff') ?? null;

/** A session resumed in another folder was already asked where it came from: the mark goes along. */
export function carrySpentMark(payload, from) {
  const was = spentMark({ ...payload, cwd: from });
  const here = spentMark(payload);
  if (!was || !existsSync(was) || existsSync(here)) return;
  mkdirSync(dirname(here), { recursive: true });
  copyFileSync(was, here);
}

/** Stop: the one request for this session's crossing, or null. The snapshot is saved first. */
export function autoHandoffDue(payload, { running = false } = {}) {
  const setting = readAutoHandoff(payload);
  if (!setting || setting.invalid) return null;
  const mark = spentMark(payload);
  if (!mark || existsSync(mark)) return null;
  const usage = contextUsage(payload.session_id);
  if (!usage?.percent || usage.percent < setting.percent) return null;
  mkdirSync(dirname(mark), { recursive: true });
  writeFileSync(mark, String(usage.percent));
  try { writeSnapshot(payload); } catch { /* the request still stands */ }
  try { keepFolder(payload); } catch { /* SessionStart kept it too */ }
  const after = running ? 'then carry on with the work; the run does not end here' : 'then stop';
  return `LitMuse automatic handoff: context is ${usage.percent}% full (automatic handoff at ${setting.percent}%). Load read_skill \`plugin:litmuse:lit-handoff\`, write the handoff note now, with the line \`session: ${safeId(payload.session_id)}\` under its title, ${after}. End the reply with this line for the user: Context is ${usage.percent}% full; type \`/compact\` when you are ready (LitMuse cannot start a compaction itself).`;
}

const noticeMark = (payload) => sessionFile(payload)?.replace(/\.json$/, '.pressure') ?? null;

/** UserPromptSubmit: the reread notice when Muse recorded a context-limit failure or compaction not yet noticed. */
export function contextPressureNote(payload) {
  const event = hostContextEvent(payload.session_id);
  if (!event) return null;
  const mark = noticeMark(payload);
  if (!mark) return null;
  const key = `${event.kind}:${event.at}`;
  try { if (readFileSync(mark, 'utf8') === key) return null; } catch { /* not noticed yet */ }
  mkdirSync(dirname(mark), { recursive: true });
  writeFileSync(mark, key);
  return `Context pressure: Muse recorded ${event.kind === 'limit' ? 'a model call that failed on the context limit' : 'a compaction'}. Before any edit, reread HANDOFF.md (when the project has one), the active plan and the run ledger under .litmuse/ledger/, then go on.`;
}
