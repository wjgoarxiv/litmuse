// The native-goal pipeline. A plan's `## Done when` block becomes one checkable Muse goal objective, asked for once at
// plan approval together with starting the work; the user's exact `yes` starts start-work on the plan and arms the goal
// in one step (a plan that cannot carry a goal is asked "start work?" alone; a plan without `goal: native` whose check
// would make a goal is asked "start work?" with `yes goal` as a second answer that also arms it). Muse 1.4.23 has a native goal: the model's `create_goal`
// tool sets the session's one goal (it fails while another goal is unfinished) and `update_goal` marks it `complete`
// or `blocked`; the user's `/goal clear` ends it by hand. Hooks cannot call tools, so the
// hooks steer, guard and record, and the model makes the two tool calls. The records live in
// `<project state root>/.litmuse/goal/`:
//
//   consent.json  written by goal-propose.mjs: the objective (or none), its hash and the plan  (asked)
//                 A lit-loop run with no plan asks one too (kind "loop", plan null, condition = its check exits 0 and the
//                 objective is done); its `yes` arms the goal and starts no start-work.
//                 A start-only question may carry the goal it offers (`goalOffer`); only `yes goal` arms that one.
//   intent.json   written by the prompt hook when `yes` started the work and a goal is due    (armed)
//   owner.json    written by PostToolUse after `create_goal` set that exact objective        (set by LitMuse)
//
// PreToolUse refuses a `create_goal` whose objective carries a `[lit:<id>]` tag without a matching armed intent, so
// no LitMuse-tagged goal exists without the user's yes. LitMuse only ever closes a goal it owns; a goal the user set
// by hand is reported and left alone.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { clip } from './redact.mjs';
import { inOwnFolder } from './workflow-stack.mjs';

export const GOAL_DIR = join('.litmuse', 'goal');
export const GOAL_MAX_CHARS = 500;
export const CONSENT_TTL_MS = 2 * 60 * 60 * 1000;
// One cap for the approval dry run and the Stop driver's Done-when check, inside the Stop hook's 100 s timeout: a check
// the question accepts can also close the run.
export const FALSIFY_TIMEOUT_MS = 90_000;
export const LIT_TAG = /\[lit:([0-9a-f]{8})\]\s*$/u;

// The answers each goal question accepts, with what each one does. The question's `(yes / …)` suffix and the answer
// guide under it are both built from this one list, so they cannot drift apart.
export const GOAL_ANSWERS = Object.freeze({
  plan: { title: 'approve plan · start work · set goal', answers: [['yes', 'Starts the work now and sets this goal'], ['edit', "Change the plan or the goal's check first, then you are asked again"], ['no', 'Nothing starts and no goal is set']] },
  start: { title: 'approve plan · start work', answers: [['yes', 'Starts the work now, with no goal'], ['no', 'Nothing starts']] },
  offer: { title: 'approve plan · start work · goal if you want one', answers: [['yes', 'Starts the work now, with no goal'], ['yes goal', 'Starts the work now and sets this goal'], ['no', 'Nothing starts and no goal is set']] },
  loop: { title: 'set goal for this lit-loop', answers: [['yes', 'Sets this goal; the loop goes on'], ['no', 'The loop goes on without a goal']] },
});
const choices = (kind) => `(${GOAL_ANSWERS[kind].answers.map(([word]) => word).join(' / ')})`;

/**
 * The answer guide the model renders under a goal question, as a Markdown block quote: Muse shows no hook text, so every
 * goal question reaches the user inside a model-written reply. The model words the descriptions in the user's language;
 * the answer words stay English because the prompt hook matches them exactly. A condition holding a backtick is fenced
 * with double backticks.
 */
export function answerGuide(kind, cond) {
  const { title, answers } = GOAL_ANSWERS[kind];
  const goal = cond === undefined ? [] : [`> Goal: \`\`/goal ${cond}\`\``, '>'];
  return [`> **▶ Answer: ${title}**`, '>', ...goal, '> | Type | What happens |', '> |---|---|',
    ...answers.map(([word, effect]) => `> | **\`${word}\`** | ${effect} |`), '>', '> Type the word alone.'].join('\n');
}

// Fixed status lines, one per outcome. Hooks and the propose script print these and nothing else.
export const GOAL_STATUS = Object.freeze({
  asked: (cond) => `Approve plan, start work and set goal: /goal ${cond}? ${choices('plan')}`,
  askedStart: `Approve plan and start work? ${choices('start')}`,
  // A plan without `goal: native` whose check compiles, lints and fails now: the goal is offered as a second answer.
  askedOffer: `Approve plan and start work? ${choices('offer')}`,
  offered: (cond) => `Goal on yes goal: /goal ${cond}`,
  declined: 'Nothing started and no goal set: you said no',
  notStarted: (why) => `Work not started and no goal set: ${why}`,
  notRecorded: (plan) => `Approval not recorded for this session. Run: lit start ${plan}`,
  loopAsked: (cond) => `Set goal for this lit-loop: /goal ${cond}? ${choices('loop')}`,
  skipped: (reason) => `No goal set: ${reason}`,
  set: (id) => `LitMuse goal set [lit:${id}]`,
  yours: 'Your own goal is active; LitMuse left it alone.',
  notConfirmed: (cond) => `Goal not confirmed. Paste: /goal ${cond}`,
  met: (id) => `Goal met and closed [lit:${id}]`,
  cleared: (id, why) => `LitMuse goal closed (${why}) [lit:${id}]`,
});

const JUDGMENT_WORDS = [
  /\bworks?\b/iu, /\bworking\b/iu, /\blooks? (?:good|fine|right|nice|great)\b/iu, /\bseems?\b/iu, /\bproperly\b/iu,
  /\bcorrectly\b/iu, /\bclean(?:ly)?\b/iu, /\bnicely\b/iu, /\bshould (?:work|pass)\b/iu, /\bas expected\b/iu, /\bgood enough\b/iu,
  /잘\s*(?:동작|작동|돌아|돼|된다|되면)/u, /괜찮/u, /깔끔/u, /제대로/u, /문제\s*없/u, /완벽/u,
];
// A success that is only an outward action proves nothing about the work and cannot be undone.
const OUTWARD_ONLY = /^\s*(?:git\s+push|npm\s+publish|pnpm\s+publish|yarn\s+publish|gh\s+(?:release|pr\s+merge)|git\s+tag)\b/iu;
// Check commands the dry run and the Stop driver's Done-when check (autopilot.mjs) may run, always without a shell. One
// list for both, so a check the approval question accepts can also close the run. Anything else is refused before it runs.
export const CHECK_ALLOWLIST = [
  /^npm (?:test|run [\w:.-]+)(?: --[\w-]+)*$/u,
  /^node --test(?: [\w./*-]+)*$/u,
  /^node [\w./-]+\.m?js(?: [\w./=-]+)*$/u,
  /^(?:pnpm|yarn) (?:test|run [\w:.-]+)$/u,
  /^(?:pytest|python3? -m pytest)(?: [\w./:-]+)*$/u,
  /^python3? -m unittest(?: [\w./:-]+)*$/u,
  /^cargo test(?: [\w-]+)*$/u,
  /^go test(?: [\w./-]+)*$/u,
  /^make (?:test|check|verify)$/u,
  /^(?:bash|sh) scripts\/(?!\S*\.\.)[\w./-]+\.sh$/u,
];

export const conditionHash = (condition) => createHash('sha256').update(String(condition)).digest('hex').slice(0, 16);
export const goalId = (plan, check) => createHash('sha256').update(`${plan}\u0000${check}`).digest('hex').slice(0, 8);

/** The `## Done when` block: one `check: \`<command>\`` line. A plan marked `goal: never` has none on purpose. */
export function parseDoneWhen(planText) {
  const lines = String(planText ?? '').split(/\r?\n/u);
  const start = lines.findIndex((line) => /^##\s+Done when\s*$/iu.test(line));
  if (start === -1) return { ok: false, reason: 'the plan has no `## Done when` block' };
  for (const line of lines.slice(start + 1)) {
    if (/^##\s/u.test(line)) break;
    const match = /^\s*(?:[-*]\s+)?check:\s*`([^`\n]+)`\s*$/u.exec(line);
    if (match) return { ok: true, check: match[1].trim() };
  }
  return { ok: false, reason: 'the `## Done when` block names no `check:` command' };
}

// A start-work goal always ends itself: on a reply that waits on the user, or after Muse has driven it 30 turns.
export const GOAL_SELF_END = ', or the latest reply starts with WAITING-ON-USER:, or after 30 turns';

/** `Every row in plans/<f>.md is ticked and \`<cmd>\` exits 0, or … 30 turns [lit:<id>]`, or why it cannot be built. */
export function compileCondition({ plan, check }) {
  const id = goalId(plan, check);
  const condition = `Every row in ${plan} is ticked and \`${check}\` exits 0${GOAL_SELF_END} [lit:${id}]`;
  if (condition.length > GOAL_MAX_CHARS) return { ok: false, reason: `the condition is over ${GOAL_MAX_CHARS} characters; point the check at one script` };
  return { ok: true, condition, id };
}

/** Rejects judgment words, outward-only success, unlisted commands and conditions over the cap. */
export function lintCondition(condition, check) {
  const reasons = [];
  if (String(condition).length > GOAL_MAX_CHARS) reasons.push(`over ${GOAL_MAX_CHARS} characters`);
  const words = JUDGMENT_WORDS.filter((pattern) => pattern.test(String(check))).map((pattern) => String(check).match(pattern)[0]);
  if (words.length) reasons.push(`judgment words cannot be checked (${words.join(', ')})`);
  if (OUTWARD_ONLY.test(String(check))) reasons.push('a push, publish or release is not a check of the work');
  if (!CHECK_ALLOWLIST.some((pattern) => pattern.test(String(check)))) reasons.push(`\`${check}\` is not an allowlisted test command (use one such as npm test, pytest, cargo test or go test, or go on without a goal)`);
  return { ok: reasons.length === 0, reasons };
}

/** A lit-loop has no plan rows: its condition is the check exiting 0 together with the objective being done. */
export function compileLoopCondition({ objective, check }) {
  const id = goalId(`loop\u0000${objective}`, check);
  const condition = `\`${check}\` exits 0 and this is done: ${objective} [lit:${id}]`;
  if (condition.length > GOAL_MAX_CHARS) return { ok: false, reason: `the condition is over ${GOAL_MAX_CHARS} characters; shorten the objective` };
  return { ok: true, condition, id };
}

const OBJECTIVE_MAX = 200;
/**
 * The objective text of a run prompt as a goal may carry it: no slash lines, no credential, no backtick or `[lit:` tag, one line, 200 characters.
 * A longer prompt ends after its last whole sentence that fits, else between words with `…`; a fixed cut made goals out of
 * fragments ("… fix the report. 2. Report shape. 'monthlyR…", backlog 9.174). A list number ("2.") ends no sentence.
 * A sentence cut that keeps less than half the cap ("OK.") would lose the task, so the cut then falls between words.
 */
export function normalizeLoopObjective(value) {
  if (typeof value !== 'string') return '';
  const lines = value.split(/\r?\n/u).filter((line) => !line.trimStart().startsWith('/')).join(' ');
  const whole = clip(lines.replace(/\[lit:[^\]]*\]/giu, ' ').replace(/`/gu, "'"), Infinity);
  if (whole.length <= OBJECTIVE_MAX) return whole;
  const head = whole.slice(0, OBJECTIVE_MAX + 1);
  const ends = [...head.matchAll(/(?<=[\p{L}\p{N})\]"'])(?<!(?:^|\s)\p{N}+)[.!?。](?=\s)/gu)].filter((m) => m.index < OBJECTIVE_MAX);
  if (ends.length && ends.at(-1).index + 1 >= OBJECTIVE_MAX / 2) return head.slice(0, ends.at(-1).index + 1);
  const space = head.lastIndexOf(' ', OBJECTIVE_MAX - 1);
  return space > 0 ? `${head.slice(0, space)}…` : clip(whole, OBJECTIVE_MAX);
}

/** The project's own test command, for the question the prompt hook asks; null when there is none. */
export function detectCheck(cwd) {
  try {
    if (typeof JSON.parse(readFileSync(join(cwd, 'package.json'), 'utf8'))?.scripts?.test === 'string') return 'npm test';
  } catch { /* no readable package.json */ }
  for (const [file, check] of [['pytest.ini', 'pytest'], ['pyproject.toml', 'pytest'], ['Cargo.toml', 'cargo test'], ['go.mod', 'go test ./...']]) {
    if (existsSync(join(cwd, file))) return check;
  }
  return null;
}

/** A lit-loop has no unticked rows to keep its goal false, so its check must fail right now. */
export function falsifyLoop({ cwd, check, timeoutMs = FALSIFY_TIMEOUT_MS, run = spawnSync }) {
  const [cmd, ...args] = check.split(/\s+/u);
  const result = run(cmd, args, { cwd, encoding: 'utf8', timeout: timeoutMs, stdio: ['ignore', 'ignore', 'ignore'], shell: false });
  if (result.error?.code === 'ETIMEDOUT' || result.signal === 'SIGTERM') return { ok: false, reason: `\`${check}\` did not finish within ${Math.round(timeoutMs / 1000)} s` };
  if (result.error || result.status === 127) return { ok: false, reason: `\`${check}\` cannot run here` };
  if (result.status === 0) return { ok: false, reason: `\`${check}\` already passes, so the goal would be met at once; write the failing test first` };
  return { ok: true, exit: result.status };
}

/**
 * The lit-loop question and its consent record (kind "loop", no plan), or the one `No goal set: <reason>` line.
 * Pure: the caller writes the record. falsifyNow: false skips the dry run (the prompt hook cannot wait on a test run and only
 * needs to know that a goal can be built). The model asks through goal-propose --loop when the work ends, and that dry
 * run refuses a check that already passes.
 */
export function buildLoopConsent({ cwd, check, objective, now = Date.now(), timeoutMs, run, falsifyNow = true, sessionId = null } = {}) {
  const goal = normalizeLoopObjective(String(objective ?? ''));
  const command = String(check ?? '').trim();
  if (!goal) return { line: GOAL_STATUS.skipped('name what the loop should finish') };
  const built = compileLoopCondition({ objective: goal, check: command });
  if (!built.ok) return { line: GOAL_STATUS.skipped(built.reason) };
  const lint = lintCondition(built.condition, command);
  if (!lint.ok) return { line: GOAL_STATUS.skipped(lint.reasons.join('; ')) };
  const dry = falsifyNow ? falsifyLoop({ cwd, check: command, ...(timeoutMs ? { timeoutMs } : {}), ...(run ? { run } : {}) }) : { ok: true };
  if (!dry.ok) return { line: GOAL_STATUS.skipped(dry.reason) };
  const consent = { version: 1, kind: 'loop', goal: true, condition: built.condition, hash: conditionHash(built.condition), id: built.id, plan: null, check: command, objective: goal, sessionId, askedAt: new Date(now).toISOString() };
  return { line: GOAL_STATUS.loopAsked(built.condition), guide: answerGuide('loop', built.condition), consent };
}

const openRows = (planText) => String(planText ?? '').split('\n').filter((line) => /^- \[ \] (?:\d+|F\d+)\. /u.test(line)).length;

/**
 * The dry run: the condition must be false now, or the goal would be met at once. Runs the allowlisted check once,
 * time-boxed, without a shell. Open rows already make it false, but the check still runs so an unrunnable or hanging
 * command is caught before it becomes a goal.
 */
export function falsify({ cwd, plan, planText, check, timeoutMs = FALSIFY_TIMEOUT_MS, run = spawnSync }) {
  const open = openRows(planText);
  const [cmd, ...args] = check.split(/\s+/u);
  const result = run(cmd, args, { cwd, encoding: 'utf8', timeout: timeoutMs, stdio: ['ignore', 'ignore', 'ignore'], shell: false });
  if (result.error?.code === 'ETIMEDOUT' || result.signal === 'SIGTERM') return { ok: false, reason: `\`${check}\` did not finish within ${Math.round(timeoutMs / 1000)} s` };
  // A check script the plan itself creates is missing until the work runs: that is false now, not broken.
  const plannedScript = ['bash', 'sh', 'node'].includes(cmd) && args.length >= 1 && String(planText).includes(args[0]);
  if (result.error || (result.status === 127 && !plannedScript)) return { ok: false, reason: `\`${check}\` cannot run here` };
  if (result.status === 0 && open === 0) return { ok: false, reason: `the goal is already true (${plan} is all ticked and \`${check}\` exits 0)` };
  return { ok: true, open, exit: result.status };
}

/** `yes` (exactly, any case) arms; `yes goal`, `edit` and `no` are answers too, each the whole prompt; anything else is no answer. */
export function consentAnswer(prompt) {
  const text = String(prompt ?? '').trim().toLowerCase().replace(/\s+/gu, ' ');
  return ['yes', 'yes goal', 'edit', 'no'].includes(text) ? text : null;
}

/**
 * What the consent hash covers: the objective, or the plan path for a start-only question, plus the offered goal
 * (objective, id and check) when the start-only question offered one, so an offer edited after the question is dead.
 */
export const consentKey = (consent) => {
  if (typeof consent?.condition === 'string') return consent.condition;
  const start = `start:${consent?.plan ?? ''}`;
  const offer = consent?.goalOffer;
  return offer && typeof offer === 'object' ? `${start}\u0000offer:${JSON.stringify([offer.condition, offer.id, offer.check])}` : start;
};

/** The consent record is fresh, unanswered and the one the user is answering. */
export const consentIsLive = (consent, now = Date.now()) => Boolean(consent && typeof consent === 'object'
  && (typeof consent.condition === 'string' || (consent.goal === false && typeof consent.plan === 'string'))
  && consent.hash === conditionHash(consentKey(consent)) && !consent.answeredAt && Number.isFinite(Date.parse(consent.askedAt))
  && now - Date.parse(consent.askedAt) <= CONSENT_TTL_MS);

export const goalFile = (root, name) => join(root, GOAL_DIR, `${name}.json`);

/** A goal record, or null when it is missing, unreadable, a link or not an object. */
export function readGoalRecord(root, name) {
  const file = goalFile(root, name);
  try {
    if (lstatSync(file).isSymbolicLink()) return null;
    const value = JSON.parse(readFileSync(file, 'utf8'));
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

/** Whole-file write through a temporary file. */
export function writeGoalRecord(root, name, value) {
  if (inOwnFolder(root)) return;
  const file = goalFile(root, name);
  mkdirSync(join(root, GOAL_DIR), { recursive: true });
  const staging = `${file}.${process.pid}.tmp`;
  writeFileSync(staging, `${JSON.stringify(value)}\n`);
  renameSync(staging, file);
}

export const dropGoalRecord = (root, name) => rmSync(goalFile(root, name), { force: true });

/** The objective string of a `create_goal` / `update_goal` call, however the host names the field. */
export const objectiveOf = (input) => String(input?.objective ?? input?.goal ?? input?.text ?? '');

/** SessionStart sweep: an unanswered consent or an unused intent past its time is a leftover, never a live question. */
export function sweepGoalState(root, now = Date.now()) {
  const consent = readGoalRecord(root, 'consent');
  if (consent && !consentIsLive(consent, now) && !consent.answeredAt) dropGoalRecord(root, 'consent');
  const intent = readGoalRecord(root, 'intent');
  if (intent && !intent.consumedAt && now - Date.parse(intent.armedAt ?? 0) > CONSENT_TTL_MS) dropGoalRecord(root, 'intent');
}
