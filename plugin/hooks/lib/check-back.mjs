// S17 `lit check-back`: a report-only turn built from saved state (the run, its parked steps, the litgoal records, the
// plans). LitMuse never schedules anything itself: only after the user types `lit check-back schedule` may the model
// make one `cron_create` job whose prompt is `lit check-back`. The report has no clock values, so the same state gives
// the same words; repeated words get a one-line "no change" (a hook cannot skip the model turn in Muse: host limit).
// Until the user types something else, the check-back turn may not write, run a shell, start an agent, change a schedule
// or reach the network.
import { lstatSync, readFileSync, readdirSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { readSession, sessionFile, workspaceOf, writeSession } from './common.mjs';
import { resolveProjectStateRoot } from './workflow-stack.mjs';

export const CHECK_BACK = /^\s*\/?(?:litmuse:)?lit\s+check-back\s*$/iu;
export const CHECK_BACK_SCHEDULE = /^\s*\/?(?:litmuse:)?lit\s+check-back\s+schedule\s*$/iu;
const STALE_MS = 2 * 60 * 60 * 1000;

const safeRead = (file) => {
  try {
    return lstatSync(file).isFile() ? readFileSync(file, 'utf8') : null;
  } catch {
    return null;
  }
};

function report(payload) {
  const root = resolveProjectStateRoot(workspaceOf(payload));
  const lines = [];
  const run = readSession(payload)?.run;
  if (run?.plan) lines.push(`start-work on ${run.plan}: ${run.status ?? 'unknown'}${Array.isArray(run.parked) && run.parked.length ? `, ${run.parked.length} parked step${run.parked.length === 1 ? '' : 's'} waiting for \`lit approve\` or \`lit deny\`` : ''}`);
  let plans = [];
  try { plans = readdirSync(join(root, 'plans')).filter((f) => f.endsWith('.md')).sort(); } catch { plans = []; }
  for (const f of plans.slice(0, 12)) {
    const text = safeRead(join(root, 'plans', f));
    if (text === null) continue;
    const total = (text.match(/^- \[[ xX]\] (?:\d+|F\d+)\. /gmu) ?? []).length;
    if (!total) continue;
    const ticked = (text.match(/^- \[[xX]\] (?:\d+|F\d+)\. /gmu) ?? []).length;
    let quiet = '';
    try { quiet = Date.now() - statSync(join(root, 'plans', f)).mtimeMs > STALE_MS && ticked < total ? ' (unchanged for over two hours)' : ''; } catch { quiet = ''; }
    lines.push(`plans/${f}: ${ticked} of ${total} rows ticked${quiet}`);
  }
  let goals = [];
  try { goals = readdirSync(join(root, '.litmuse', 'goals')).filter((f) => f.endsWith('.json') && !f.endsWith('.autoloop.json')).sort(); } catch { goals = []; }
  for (const f of goals.slice(0, 8)) {
    try {
      const g = JSON.parse(safeRead(join(root, '.litmuse', 'goals', f)));
      const c = Array.isArray(g.criteria) ? g.criteria : [];
      lines.push(`goal ${g.slug ?? f}: ${g.status}, ${c.filter((x) => x?.status === 'pass').length} of ${c.length} criteria pass`);
    } catch { /* an unreadable goal is left out */ }
  }
  return lines.length ? lines.join('\n') : 'no run, plan or goal records in this project';
}

/** UserPromptSubmit: the context for `lit check-back` / `lit check-back schedule`, or null for any other prompt. */
export function checkBackPrompt(payload) {
  const prompt = String(payload.prompt ?? '');
  const state = readSession(payload) ?? {};
  if (CHECK_BACK_SCHEDULE.test(prompt)) {
    writeSession(payload, { ...state, checkBack: null, checkBackGrant: true });
    return 'The user asked for a check-back timer: make exactly one job with cron_create whose prompt is exactly `lit check-back` (every 30 minutes unless the user named another interval), then say it is set and how to remove it (cron_delete). Make no other schedule.';
  }
  if (!CHECK_BACK.test(prompt)) {
    if (state.checkBack) writeSession(payload, { ...state, checkBack: null });
    return null;
  }
  const words = report(payload);
  const mark = sessionFile(payload)?.replace(/\.json$/, '.checkback');
  const last = mark ? safeRead(mark) : null;
  writeSession(payload, { ...state, checkBack: payload.turn_id ?? 'turn' });
  if (last === words) return 'Check-back (report only): No change since the last check-back. Reply with exactly `No change.` and nothing else; call no tool.';
  if (mark) {
    try { mkdirSync(dirname(mark), { recursive: true }); writeFileSync(mark, words); } catch { /* the next report then repeats */ }
  }
  return `Check-back report (report only: show it to the user in a few plain lines and call no tool except reads; writes, shell, agents, schedules and network are refused this turn). Saved state:\n${words}`;
}

const READS = new Set(['read_file', 'search', 'read_skill', 'read_memory', 'work_status', 'work_list', 'subagent_status', 'get_goal', 'cron_list']);

/** PreToolUse: the refusal for a call in a check-back turn or an ungranted check-back schedule, or null. */
export function checkBackRefusal(payload, state, tool, input) {
  if (state?.checkBack && !READS.has(tool)) return `LitMuse check-back is a report-only turn: ${tool} is refused. Show the report; the user's next message restores normal work.`;
  if (/^cron_(?:create|update|add|schedule)/u.test(tool) && /lit check-back/u.test(JSON.stringify(input ?? {}))) {
    if (!state?.checkBackGrant) return 'LitMuse: a check-back timer is made only after the user types `lit check-back schedule`. Offer it in one line and wait.';
    writeSession(payload, { ...state, checkBackGrant: false });
  }
  return null;
}
