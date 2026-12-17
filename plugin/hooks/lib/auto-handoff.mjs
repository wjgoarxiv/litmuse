// M03: `lit-handoff auto on <percent> [compact]`, `off`, `status`. The choice is kept per project in
// `.litmuse/handoff/auto.json`; no percent is built in. The Stop hook reads Muse's own context estimate (context-usage.mjs)
// and, the first time a session reaches the percent, saves the snapshot and asks the model once for a lit-handoff note.
// A hook cannot start a compaction in Muse, so `compact` keeps the reminder to type `/compact` (host limit).
// M06: the context-pressure notice, raised only by a record Muse wrote about the context itself.
import { existsSync, lstatSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { sessionFile, workspaceOf } from './common.mjs';
import { contextUsage, hostContextEvent } from './context-usage.mjs';
import { inOwnFolder, resolveProjectStateRoot } from './workflow-stack.mjs';
import { writeSnapshot } from './handoff-snapshot.mjs';

const AUTO = /^\s*\/?(?:litmuse:)?lit(?:-|\s+)handoff\s+auto\s+(on|off|status)(?:\s+(\S+))?(?:\s+(compact))?\s*$/iu;
const NO_COMPACT = 'LitMuse cannot start a compaction in Muse (a hook has no such call), so at the percent the model writes the handoff and reminds you to type `/compact`.';

const settingPath = (payload) => join(resolveProjectStateRoot(workspaceOf(payload)), '.litmuse', 'handoff', 'auto.json');

/** The saved choice: { percent, compact } when valid, { invalid: true } when the file does not add up, else null. */
export function readAutoHandoff(payload) {
  const file = settingPath(payload);
  try {
    if (lstatSync(file).isSymbolicLink()) return { invalid: true };
    const saved = JSON.parse(readFileSync(file, 'utf8'));
    return Number.isInteger(saved?.percent) && saved.percent >= 1 && saved.percent <= 99 ? { percent: saved.percent, compact: saved.compact === true } : { invalid: true };
  } catch {
    return existsSync(file) ? { invalid: true } : null;
  }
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
    const now = readAutoHandoff(payload);
    if (!now) return 'Automatic handoff is off for this project.';
    if (now.invalid) return 'Automatic handoff: the saved setting does not add up (handoff ⚠); type `lit-handoff auto on <percent>` or `lit-handoff auto off`.';
    return `Automatic handoff is on at ${now.percent}%${now.compact ? ' (compact asked; ' + NO_COMPACT + ')' : ''}.`;
  }
  if (word === 'off') {
    rmSync(settingPath(payload), { force: true });
    return 'Automatic handoff is off for this project.';
  }
  const percent = /^\d{1,2}%?$/u.test(arg ?? '') ? Number.parseInt(arg, 10) : NaN;
  if (!(percent >= 1 && percent <= 99)) return 'Automatic handoff needs a percent from 1 to 99, for example `lit-handoff auto on 60`; nothing changed.';
  if (!save(payload, { percent, compact: Boolean(compact) })) return 'Automatic handoff could not be saved in this folder; nothing changed.';
  return `Automatic handoff is on at ${percent}% for this project.${compact ? ` ${NO_COMPACT}` : ''}`;
}

const spentMark = (payload) => sessionFile(payload)?.replace(/\.json$/, '.auto-handoff') ?? null;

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
  const after = running ? 'then carry on with the work; the run does not end here' : 'then stop';
  return `LitMuse automatic handoff: context is ${usage.percent}% full (automatic handoff at ${setting.percent}%). Load read_skill \`plugin:litmuse:lit-handoff\`, write the handoff note now, ${after}. End the reply with this line for the user: Context is ${usage.percent}% full; type \`/compact\` when you are ready (LitMuse cannot start a compaction itself).`;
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
