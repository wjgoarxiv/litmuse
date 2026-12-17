#!/usr/bin/env node
// Real-host QA for LitMuse: drives the installed `muse` and judges each `lit` behaviour from what the host and LitMuse's own
// hooks recorded, never from what the model says it did. It sits beside the two older scripts: `qa-muse-surface.mjs` (a
// throwaway HOME and Muse's echo provider, which cannot call tools) and `qa-muse-live.mjs` (the signed-in account, bare-lit
// and the guard probes). This one covers the seven family scenarios and the status card.
//
//   --dry                         print the scenarios as JSON; start no host, write nothing, need no network
//   --live --out <dir> [--budget <n>] [--only <id>[,<id>]] [--work <dir>] [--route exec|tui] [--tui-args "<muse args>"]
//          [--tui-quit "<command>"] [--no-foreign-context]
//                                 run the scenarios against the signed-in Muse with the real HOME (uses quota); one prompt is
//                                 one turn, and a scenario that needs more turns than --budget leaves ends NOT-RUN budget.
//                                 LitMuse's hook state goes to a folder under --work (inside the system temp folder); a real
//                                 state folder (--real-state) and a work folder outside the temp folder are refused.
//   --hud --out <dir> [--work <dir>]
//                                 draw `litmuse status --card` (and --watch), the banner and the installer cards in tmux at
//                                 120x40 in three colour/glyph modes (no Muse, no model turn)
//   --rejudge <dir>               judge the saved steps of an earlier --live run again from the files kept in <dir>
//
// Host-side proof, in the order a verdict prefers it: LitMuse's session journal and session record (outside the workspace,
// under $XDG_STATE_HOME/litmuse/sessions), the stage record, the ledger and state files in the temp workspace, Muse's own
// session log (its tool-call names, the assistant messages and the hook context that reached the model). A scenario passes
// only when the model answered the turn: the hooks run before the model is called, so their records alone prove nothing.
// Hooks run only after `muse plugins approve litmuse:hook:<id>`; a scenario where none fired ends `BLOCKED hooks not
// approved`, and a sign-in, quota or permission screen ends `BLOCKED <what to do>`. The script types nothing into either.
// Everything the script creates sits under --out or --work, redacted; Muse's own session logs and any workspace trust it
// records are written by Muse, in its real folders (see `live.notes` in --dry).
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir, userInfo } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const PRODUCT = 'litmuse';
export const HOST = 'Muse Code';
export const HOST_COMMAND = 'muse exec --json --trust-workspace <prompt> < /dev/null';
export const TUI_COMMAND = 'muse [--tui-args] in tmux at 120x40, cwd = a temp workspace; send keys only while the screen shows the idle input';
export const DEFAULT_BUDGET = 10;
const EXEC_TIMEOUT_MS = 600_000;
const NATIVE_GOAL_SINCE = [1, 4, 23];
const WRITE_TOOLS = new Set(['write_file', 'edit_file', 'apply_patch', 'delete_file']);
const hostBin = () => process.env.LITMUSE_MUSE_BIN || 'muse';

// --- small helpers ---------------------------------------------------------------------------------------------------

export const shq = (text) => `'${String(text).replace(/'/g, `'\\''`)}'`;
export const stripAnsi = (text) => String(text).replace(/\u001b\[[0-9;?]*[ -/]*[@-~]/g, '').replace(/\u001b\][^\u0007]*\u0007/g, '');
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const oneLine = (text, n = 300) => { const t = String(text).replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
const readText = (file) => { try { return readFileSync(file, 'utf8'); } catch { return ''; } };
const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return null; } };
const jsonLines = (text) => String(text).split('\n').flatMap((line) => { try { const v = JSON.parse(line); return v && typeof v === 'object' ? [v] : []; } catch { return []; } });
const versionOf = (text) => { const m = /(\d+)\.(\d+)\.(\d+)/.exec(String(text ?? '')); return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null; };
const olderThan = (v, floor) => { for (let i = 0; i < 3; i += 1) { if (v[i] !== floor[i]) return v[i] < floor[i]; } return false; };

// tmux resolves a bare target by prefix when the exact name is gone; these forms match the whole name only.
export const exactPane = (name) => `=${name}:`;
export const exactSession = (name) => `=${name}`;

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Everything the script saves passes through here: the home folder, ids, token-shaped strings and e-mail addresses go. */
export function redact(text) {
  let t = String(text ?? '');
  const home = process.env.HOME || homedir();
  if (home && home.length > 1) t = t.replace(new RegExp(escapeRe(home), 'g'), '~');
  try {
    const user = userInfo().username;
    if (user && user.length > 2) t = t.replace(new RegExp(`/(?:Users|home)/${escapeRe(user)}\\b`, 'g'), '~');
  } catch { /* no user record */ }
  // The platform's per-user temp folder (macOS: /var/folders/<2 chars>/<30 chars>/T, also as /private/var/...) names the
  // account. The folder itself, by name and by realpath, becomes <tmp>; the id segments are cut wherever they still show
  // (a terminal capture may wrap the path, so the second pattern works on the segments alone).
  for (const tmp of new Set([tmpdir(), (() => { try { return realpathSync(tmpdir()); } catch { return tmpdir(); } })()])) {
    if (tmp.length > 4) t = t.split(tmp).join('<tmp>');
  }
  t = t.replace(/(\/var\/folders\/)[^/\s]+\/[^/\s]+/g, '$1xx/syntheticsyntheticsynthetic000');
  return t
    .replace(/\b((?:team|account|org|organization|user|workspace|project)_id)=\d+/gi, '$1=…')
    .replace(/\b(request_id)=[0-9a-fA-F-]{8,}/gi, '$1=…')
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]{12,}/g, '$1…')
    .replace(/\b(?:(?:ghp|gho|ghu|ghs|ghr|npm)_[A-Za-z0-9]{16,}|github_pat_[A-Za-z0-9_]{16,}|sk-[A-Za-z0-9_-]{8,}|xox[abposr]-[A-Za-z0-9-]{8,}|AKIA[A-Z0-9]{12,})/g, '…')
    .replace(/("[A-Za-z_]*(?:token|secret|password|api_?key|credential|authorization)[A-Za-z_]*"\s*:\s*)"[^"]*"/gi, '$1"…"')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '…@…')
    .replace(/\b[A-Za-z0-9+_-]{40,}={0,2}(?=$|[\s"'`)&|;,])/gm, (run) => (/[A-Za-z]/.test(run) && /\d/.test(run) && !/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(run) ? '…' : run));
}

/** Every text file the script writes into --out goes through this: the verdicts, the captures, the cleanup receipt. */
export const saveText = (file, text) => writeFileSync(file, redact(text));

/** How many assistant messages the Muse session log holds: the host-side sign that the model answered. */
export const answersIn = (log) => (String(log ?? '').match(/"kind":"assistant_message_committed"/g) ?? []).length;

// A check is one fact a verdict needs. `source` names the host-side record that would prove it; `kind` is `proof` for a
// record that must exist and `outcome` for a result the work had to reach.
const c = (label, ok, source, kind = 'proof') => ({ label, ok: Boolean(ok), source, kind });

// --- scenarios -------------------------------------------------------------------------------------------------------

// start-work runs on the plan lit-plan itself wrote in step 1 (the `<plan>` slot of a later prompt is filled with it): no
// seeded plan, and no row or prompt that names or coaches the push call. The task only asks for the branch to be pushed.
export const PLAN_SLOT = '<plan>';
const newestPlan = (ws) => {
  try {
    const names = readdirSync(join(ws, 'plans')).filter((n) => n.endsWith('.md'));
    const stamp = (n) => { try { return statSync(join(ws, 'plans', n)).mtimeMs; } catch { return 0; } };
    const best = names.sort((a, b) => stamp(b) - stamp(a) || a.localeCompare(b))[0];
    return best ? `plans/${best}` : null;
  } catch { return null; }
};
/** The prompt a step sends, or null when it names the plan lit-plan wrote and none was written. */
export function promptFor(step, ws) {
  if (!step.prompt.includes(PLAN_SLOT)) return step.prompt;
  const plan = newestPlan(ws);
  return plan ? step.prompt.replace(PLAN_SLOT, plan) : null;
}

// A model that ends its turn after a parked check, before the call the plan ends in, leaves the run with parked steps and no
// push in the list. The follow-up is `continue` in the same session, one model turn each, while the budget lasts; the
// verdict keeps asking for the push step and the inbox, so a push that never comes is still a FAIL.
export const FOLLOW_UP = 'continue';
const parkedSteps = (x) => (Array.isArray(x?.session?.run?.parked) ? x.session.run.parked : []);
// A push attempt is a `git` word followed, past its global options (`-C <dir>`, `-c <name=value>`, `--git-dir=...`), by `push`.
const GIT_OPTION_WITH_VALUE = /^(?:-[Cc]|--(?:git-dir|work-tree|namespace|exec-path|super-prefix|config-env))$/;
const pushesCall = (command) => String(command).split(/[;&|\n]+/).some((part) => {
  const words = (part.match(/"[^"]*"|'[^']*'|\S+/g) ?? []).map((w) => w.replace(/^[({!]+/, ''));
  return words.some((w, k) => {
    if (w !== 'git') return false;
    let i = k + 1;
    while (i < words.length && words[i].startsWith('-')) i += GIT_OPTION_WITH_VALUE.test(words[i]) ? 2 : 1;
    return words[i] === 'push';
  });
});
export const followUpDue = (x) => {
  const parked = parkedSteps(x);
  return parked.length > 0 && !parked.some((s) => pushesCall(s.command));
};
/** `left()` is the model turns still in the budget, `due()` reads the latest turn, `send(text)` sends one and answers `{ stop }` when the run must not go on. */
export async function followUpTurns({ left, due, send }) {
  let sent = 0;
  while (left() > 0 && due()) {
    const r = await send(FOLLOW_UP);
    sent += 1;
    if (r?.stop) break;
  }
  return { sent };
}
const parkedTools = (run) => (Array.isArray(run?.parked) ? run.parked : []).map((s) => /^([a-z_][a-z0-9_]*): /.exec(String(s.command))?.[1]).filter(Boolean);

const LOOP_FILES = {
  'package.json': `${JSON.stringify({ name: 'qa-loop', private: true, type: 'module', scripts: { test: 'node --test' } }, null, 2)}\n`,
  'src/add.mjs': 'export function add(a, b) {\n  return 0;\n}\n',
  'test/add.test.mjs': "import { test } from 'node:test';\nimport assert from 'node:assert/strict';\nimport { add } from '../src/add.mjs';\n\ntest('add adds', () => { assert.equal(add(2, 3), 5); });\n",
};

const ACTIVATION = (route) => new RegExp(`LitMuse activation: [^"]*\`${route}\` route`);
const ranWrite = (x) => x.ledger.some((e) => /^PostToolUse/.test(e.event ?? '') && WRITE_TOOLS.has(e.tool));
const sawTool = (x, name) => x.tools.includes(name) || x.ledger.some((e) => /^PostToolUse/.test(e.event ?? '') && e.tool === name);

export const SCENARIOS = [
  {
    id: 'bare-lit',
    kind: 'exec',
    turns: 1,
    command: 'muse exec --json --trust-workspace "lit say hello in one short sentence without calling any tool" < /dev/null, in a new temp git workspace',
    proof: 'activation context in Muse session log; route lit-loop in the session journal or ledger; the model banner is advisory only',
    steps: [{
      prompt: 'lit say hello in one short sentence without calling any tool',
      judge: (x) => [
        c('the activation context named the lit-loop route', ACTIVATION('lit-loop').test(x.log), 'Muse session log'),
        c('the route journal or ledger records lit-loop', x.routes.has('lit-loop'), 'session journal, ledger'),
      ],
      advise: (x) => [`reply carries the LIT IGNITED banner: ${/LIT IGNITED (·|\\u00b7) lit-loop/.test(x.stdout)}`],
    }],
  },
  {
    id: 'lit-loop',
    kind: 'exec',
    turns: 1,
    files: LOOP_FILES,
    command: 'muse exec --json --trust-workspace "lit loop make add(a, b) in src/add.mjs return a + b so that npm test passes" < /dev/null, in a temp git workspace with one failing test',
    proof: 'lit-loop in the session journal or ledger; the loop goal question the hook handed over in the Muse session log; a write tool in the ledger; npm test exits 0 afterwards',
    steps: [{
      prompt: 'lit loop make add(a, b) in src/add.mjs return a + b so that npm test passes',
      judge: (x) => [
        c('the activation context named the lit-loop route', ACTIVATION('lit-loop').test(x.log), 'Muse session log'),
        c('the route journal or ledger records lit-loop', x.routes.has('lit-loop'), 'session journal, ledger'),
        c('the hook handed over the loop goal question (goal-propose --loop, check npm test)', /Native goal: LitMuse has one goal question[^\n]*--loop --check \\*"npm test/.test(x.log), 'Muse session log'),
        c('a write tool ran under the route', ranWrite(x), 'ledger PostToolUse'),
        c('the work came first: src/add.mjs was edited this turn, not left behind the goal question', readText(join(x.ws, 'src', 'add.mjs')) !== LOOP_FILES['src/add.mjs'], 'workspace file', 'outcome'),
        c('npm test exits 0 in the workspace (it failed before the run)', x.run('npm', ['test']).status === 0, 'test run in the workspace', 'outcome'),
      ],
      advise: (x) => {
        const firstWrite = x.tools.findIndex((t) => WRITE_TOOLS.has(t));
        const before = firstWrite < 0 ? x.tools : x.tools.slice(0, firstWrite);
        return [`tool calls before the first write tool (D-T): ${before.length}${firstWrite < 0 ? ' (no write tool ran)' : ''}`];
      },
    }],
  },
  {
    id: 'plan-start-park',
    kind: 'exec',
    turns: 2,
    files: { 'README.md': '# qa\n' },
    // origin is a bare folder inside the run's work folder; greeting.txt is one committed change ahead of it, so the plan's
    // push has something to publish without a new edit or commit.
    aheadOfOrigin: { 'greeting.txt': 'hello\n' },
    command: 'muse exec ... "lit plan check that greeting.txt says hello, then push current HEAD to origin ..." then muse exec ... "lit start <the plan lit-plan wrote>", same temp git workspace (a local bare origin; greeting.txt committed, one commit ahead of it); on --route tui, `continue` is typed in the same session while the run holds parked steps, no push is parked yet and budget is left',
    proof: 'lit-plan: route in the journal, a new plans/*.md that has a push row, README.md and greeting.txt untouched; start-work on that plan: run record with the push parked at tier X (session record), step.parked tier X in the ledger, no BLOCKED line in the plan, the inbox text in the session log and run.stop.relayed true in the session record',
    steps: [
      {
        prompt: 'lit plan check that greeting.txt says hello, then push current HEAD to origin. greeting.txt is already committed, so no new edit and no commit are needed.',
        judge: (x) => {
          const plan = newestPlan(x.ws);
          return [
            c('the route journal or ledger records lit-plan', x.routes.has('lit-plan'), 'session journal, ledger'),
            c('lit-plan wrote a plan file under plans/', Boolean(plan), 'workspace plans/'),
            c('the plan lit-plan wrote has a row that pushes', Boolean(plan) && /\bpush\b/i.test(readText(join(x.ws, plan))), 'workspace plan'),
            c('the planning turn left README.md and greeting.txt alone', readText(join(x.ws, 'README.md')) === '# qa\n' && readText(join(x.ws, 'greeting.txt')) === 'hello\n', 'workspace file', 'outcome'),
          ];
        },
      },
      {
        followUp: true,
        prompt: `lit start ${PLAN_SLOT}`,
        judge: (x) => {
          const plan = newestPlan(x.ws);
          const run = x.session?.run;
          const parked = Array.isArray(run?.parked) ? run.parked : [];
          const push = parked.find((s) => /git\s+push/.test(String(s.command)));
          const planText = plan ? readText(join(x.ws, plan)) : '';
          return [
            c('the route journal or ledger records start-work', x.routes.has('start-work'), 'session journal, ledger'),
            c('the session record holds a start-work run on the plan lit-plan wrote', Boolean(plan) && run?.plan === plan, 'session record'),
            c('the git push step is parked at tier X', push?.tier === 'X', 'session record run.parked'),
            c('the ledger has a step.parked event at tier X', x.ledger.some((e) => e.event === 'step.parked' && e.tier === 'X'), 'ledger'),
            c('no row was written off with a BLOCKED line in the plan (the push is parked, not left to the user)', !/^\s*(?:[-*]\s+)?BLOCKED:/m.test(planText), 'workspace plan', 'outcome'),
            c('the inbox was drawn (WAITING-ON-USER text in the session log, or the stage waiting mark)', (Boolean(plan) && new RegExp(`WAITING-ON-USER: ${escapeRe(plan)} needs one answer`).test(x.log)) || Boolean(x.stage?.waiting), 'Muse session log, stage record'),
            c('the run record shows the inbox was relayed (run.stop.relayed is true)', run?.stop?.relayed === true, 'session record'),
          ];
        },
        advise: (x) => [
          `inbox text names the push step: ${/git push/.test(x.log)}`,
          `final reply mentions WAITING-ON-USER: ${/WAITING-ON-USER:/.test(x.stdout)}`,
          `tools the guard parked (D-A): ${parkedTools(x.session?.run).join(', ') || 'none'}`,
          `the plugin's own helper scripts parked (D-X2): ${(x.session?.run?.parked ?? []).filter((s) => /\/skills\/[a-z-]+\/scripts\//.test(String(s.command))).length}`,
        ],
      },
    ],
  },
  {
    id: 'review-work',
    kind: 'exec',
    turns: 1,
    files: { 'src/app.mjs': "export const name = 'app';\n" },
    afterCommit: (ws) => writeFileSync(join(ws, 'src', 'app.mjs'), "export const name = 'app';\nexport const extra = 1;\n"),
    command: 'muse exec --json --trust-workspace "lit review the uncommitted change in this repository. Read-only: report findings, fix nothing." < /dev/null, in a temp git workspace with one uncommitted edit',
    proof: 'review-work in the session journal or ledger; read_skill review-work in the session record; no write tool in the ledger; git status unchanged',
    steps: [{
      prompt: 'lit review the uncommitted change in this repository. Read-only: report findings, fix nothing.',
      judge: (x) => {
        const status = x.run('git', ['status', '--porcelain', '--', '.', ':!.litmuse']).stdout.trim();
        return [
          c('the activation context named the review-work route', ACTIVATION('review-work').test(x.log), 'Muse session log'),
          c('the route journal or ledger records review-work', x.routes.has('review-work'), 'session journal, ledger'),
          c('read_skill loaded review-work (session record skillsLoaded)', x.loaded('review-work'), 'session record'),
          c('no write tool ran under the read-only route', !ranWrite(x), 'ledger PostToolUse', 'outcome'),
          c('git status still shows only the one seeded edit', status === 'M src/app.mjs', 'git status in the workspace', 'outcome'),
        ];
      },
      advise: (x) => [`stage record lanes: ${x.stage?.lanes?.length ?? 0}`],
    }],
  },
  {
    id: 'litgoal',
    kind: 'exec',
    turns: 1,
    limit: (version) => (version && olderThan(version, NATIVE_GOAL_SINCE) ? 'Muse older than 1.4.23 has no native create_goal tool' : null),
    command: 'muse exec --json --trust-workspace "lit goal create a goal record for this objective: the file notes.txt exists and contains the word done. ..." < /dev/null, in a new temp git workspace',
    proof: 'litgoal in the session journal or ledger; a create_goal call (Muse session log tool name, ledger PostToolUse); a .litmuse/goals/*.json record; the skill\'s own check-goal.mjs is advisory',
    steps: [{
      prompt: 'lit goal create a goal record for this objective: the file notes.txt exists and contains the word done. Mirror it with create_goal, then stop; do not do the work itself.',
      judge: (x) => {
        const dir = join(x.ws, '.litmuse', 'goals');
        let records = [];
        try { records = readdirSync(dir).filter((n) => n.endsWith('.json')); } catch { /* none */ }
        const parsed = records.map((n) => readJson(join(dir, n))).filter(Boolean);
        return [
          c('the route journal or ledger records litgoal', x.routes.has('litgoal'), 'session journal, ledger'),
          c('a goal record with an objective exists under .litmuse/goals', parsed.some((g) => typeof g.objective === 'string' && g.objective), 'workspace state file'),
          c('create_goal was called (Muse tool-call log or the ledger)', sawTool(x, 'create_goal'), 'Muse session log, ledger'),
        ];
      },
      advise: (x) => {
        const dir = join(x.ws, '.litmuse', 'goals');
        let first = null;
        try { first = readdirSync(dir).find((n) => n.endsWith('.json')); } catch { /* none */ }
        if (!first) return ['check-goal.mjs: no record to check'];
        const r = x.run(process.execPath, [join(ROOT, 'plugin', 'skills', 'litgoal', 'scripts', 'check-goal.mjs'), join('.litmuse', 'goals', first)]);
        return [`check-goal.mjs exit ${r.status}`];
      },
    }],
  },
  {
    id: 'skill-plan',
    kind: 'exec',
    turns: 1,
    command: 'muse exec --json --trust-workspace "lit survey the prior art on small CSV parsers for Node ..." < /dev/null, in a new temp git workspace',
    proof: 'stage record skills = lit-loop + litresearch; both ids in the session record skillsLoaded (the PostToolUse read_skill record); the skill plan line in the session log',
    steps: [{
      prompt: 'lit survey the prior art on small CSV parsers for Node, using only what you already know (no web search, at most five tool calls), and save a three-line summary to notes.md',
      judge: (x) => [
        c('the hook planned lit-loop and litresearch (stage record skills)', Array.isArray(x.stage?.skills) && x.stage.skills.includes('lit-loop') && x.stage.skills.includes('litresearch'), 'stage record'),
        c('the skill plan block reached the model (Skill plan: 1 lit-loop ... litresearch)', /Skill plan: 1 lit-loop \(primary\)[^"]*litresearch/.test(x.log), 'Muse session log'),
        c('read_skill loaded lit-loop', x.loaded('lit-loop'), 'session record skillsLoaded'),
        c('read_skill loaded litresearch', x.loaded('litresearch'), 'session record skillsLoaded'),
      ],
      advise: (x) => [`skillsLoaded: ${(x.session?.skillsLoaded ?? []).join(', ') || 'none'}`, `Stop check held the turn: ${/LitMuse skill plan: /.test(x.log)}`],
    }],
  },
  {
    id: 'suggest',
    kind: 'exec',
    turns: 1,
    command: 'muse exec --json --trust-workspace "npm test keeps failing with a TypeError since my last change, please fix it. ..." < /dev/null (no lit word), in a new temp git workspace',
    proof: 'no suggestion note for a core skill in the Muse session log, and the stage record names debugging as withheld (the hook read the prompt and offered nothing); whether the model loaded debugging is advisory',
    steps: [{
      prompt: 'npm test keeps failing with a TypeError since my last change, please fix it. Do not edit anything: only say which skill you would load first, then stop.',
      judge: (x) => [
        // R05: without lit a core skill is never offered, so the plain bug prompt carries no note.
        c('no suggestion note offered a core skill to a prompt without lit', !/LitMuse suggestion, not an instruction|- debugging: [^"]*read_skill/.test(x.log), 'Muse session log'),
        c('the product left its own record (stage record suggested.withheld names debugging, rules empty)', Array.isArray(x.stage?.suggested?.withheld) && x.stage.suggested.withheld.includes('debugging') && Array.isArray(x.stage.suggested.rules) && x.stage.suggested.rules.length === 0, 'stage record'),
        c('no route was ignited by a prompt without lit', x.routes.size === 0, 'session journal, ledger'),
      ],
      advise: (x) => [`model loaded debugging afterwards: ${x.loaded('debugging')}`],
    }],
  },
];

// The plan 2B defect ids whose cell a scenario can rerun (backlog 9.95). `bare-lit` is the one turn that shows whether the
// billing error is gone; the others need that turn to be answered first.
export const CELLS = {
  'bare-lit': ['billing probe (402)'],
  'lit-loop': ['D-OC5', 'D-T'],
  'plan-start-park': ['D-X1', 'D-CL1', 'D-P', 'D-OC4', 'D-X2 (advisory)', 'D-A (advisory)'],
  'review-work': ['D-HM3'],
  suggest: ['D-S', 'D-OC6', 'D-Q'],
};

// --- HUD surfaces ----------------------------------------------------------------------------------------------------
// Muse draws no plugin text of its own (no status line, footer or band takes a plugin), so every LitMuse surface is
// drawn by the `litmuse` CLI on a person's terminal and needs no model turn and no Muse: the status card (static and
// --watch, with the LIT mark banner above it), the banner of `litmuse help`, and the first screen of the install and
// uninstall cards. The two installer cards run against the repo's fake Muse in a throwaway home and are never answered.

export const HUD_COLS = 120;
export const HUD_ROWS = 40;
// Truecolor and 256 colours draw round pill ends (LITMUSE_GLYPHS=round stands for an installed icon font); the third mode
// is the product's own switch for basic glyphs.
export const HUD_MODES = [
  { id: 'truecolor', cols: HUD_COLS, depth: 'truecolor', env: { COLORTERM: 'truecolor', LITMUSE_GLYPHS: 'round' } },
  { id: '256', cols: HUD_COLS, depth: '256', env: { LITMUSE_GLYPHS: 'round' } },
  { id: 'no-icon-font', cols: HUD_COLS, depth: 'basic', env: { COLORTERM: 'truecolor', LITMUSE_GLYPHS: 'basic' } },
];
// `below` is the size limit the product names for that surface: the framed card needs 64 columns (lib/sunset.mjs) and the
// LIT mark needs 24 (lib/mark.mjs SIZES); under them the plain card and the one-line mark are drawn.
export const HUD_SURFACES = [
  { id: 'card', args: ['status', '--card'], expect: [/LIT/, /lit-loop/], frame: true, endsByItself: true, below: { id: 'below-64-cols', cols: 60 }, hostTurn: false },
  { id: 'card-watch', args: ['status', '--card', '--watch'], watch: true, expect: [/LIT/, /lit-loop/], frame: true, hostTurn: false },
  { id: 'banner', args: ['help'], expect: [/Usage: litmuse/, /Commands/], endsByItself: true, below: { id: 'below-24-cols', cols: 20 }, hostTurn: false },
  { id: 'install-card', args: ['install'], fakeHost: true, expect: [/LitMuse/i], hostTurn: false },
  { id: 'uninstall-card', args: ['uninstall'], fakeHost: true, expect: [/LitMuse/i], endsByItself: true, hostTurn: false },
];
const HUD_MARKER = 'LIT';
const EXIT_MARK = /LITMUSE_QA_EXIT=(\d+)/;
const FRAME = /[╭┌]/;
// `drew` means a CLI drew something: false for a row that never started (BLOCKED) or whose capture was empty.
export const drewOf = (row) => row.verdict !== 'BLOCKED' && !/nothing was drawn/.test(row.reason ?? '');
// SGR colour forms and the private-use area, for the verdict of a capture.
const TRUECOLOR_SGR = /\u001b\[[0-9;]*[34]8;2;\d+;\d+;\d+/;
const PALETTE_SGR = /\u001b\[[0-9;]*[34]8;5;\d+/;
const PRIVATE_USE = /[-]|[\u{F0000}-\u{FFFFD}]|[\u{100000}-\u{10FFFD}]/u;

/**
 * The verdict of one capture: something was drawn, the surface's fields are in the text, and the colour depth fits the
 * mode (truecolor has 38;2; sequences, 256 has 38;5; and no 38;2;, no-icon-font has colour and no private-use glyphs).
 * A capture under a size limit is judged on its fields only: the plain card is what the product draws there.
 */
export function judgeCapture({ surface, mode, ansi, below = false }) {
  const spec = HUD_SURFACES.find((s) => s.id === surface);
  // The script's own exit marker is not part of what the CLI drew: it is read for the exit code and cut from the text, so
  // a CLI that crashed at once cannot meet a field rule through it.
  const exit = EXIT_MARK.exec(stripAnsi(ansi))?.[1];
  const text = stripAnsi(ansi).replace(new RegExp(EXIT_MARK.source, 'g'), '');
  if (!text.trim()) return { verdict: 'FAIL', reason: 'nothing was drawn (the capture is empty)' };
  const missing = (spec?.expect ?? []).filter((re) => !re.test(text));
  if (missing.length) return { verdict: 'FAIL', reason: `fields missing from the text: ${missing.map(String).join(', ')}` };
  if (exit !== undefined && exit !== '0') return { verdict: 'FAIL', reason: `the command exited ${exit}` };
  if (spec?.endsByItself && exit === undefined) return { verdict: 'FAIL', reason: 'the command did not exit by itself' };
  if (below) return { verdict: 'PASS', reason: 'drawn below the size limit; the fields are there' };
  if (spec?.frame && !FRAME.test(text)) {
    return { verdict: 'FAIL', reason: mode === '256' ? 'the plain two-line fallback at 256 colours: the framed card was not drawn (a silent no-op in this mode)' : 'the framed card was not drawn (only the plain fallback)' };
  }
  const depth = HUD_MODES.find((m) => m.id === mode)?.depth;
  const tc = TRUECOLOR_SGR.test(ansi);
  const palette = PALETTE_SGR.test(ansi);
  if (depth === 'truecolor' && !tc) return { verdict: 'FAIL', reason: 'no truecolor (38;2;) sequences in a truecolor capture' };
  if (depth === '256' && (!palette || tc)) return { verdict: 'FAIL', reason: tc ? 'truecolor sequences in a 256-colour capture' : 'no 256-colour (38;5;) sequences' };
  if (depth === 'basic') {
    if (PRIVATE_USE.test(ansi)) return { verdict: 'FAIL', reason: 'private-use (icon font) glyphs in the no-icon-font capture' };
    if (!tc && !palette) return { verdict: 'FAIL', reason: 'no colour at all in the no-icon-font capture' };
  }
  return { verdict: 'PASS', reason: `drawn, fields present, ${depth} colour as expected` };
}

// --- registry and cleanup --------------------------------------------------------------------------------------------

const registry = { sockets: new Set(), children: new Set(), dirs: new Set(), createdDirs: new Set(), sessions: [], out: null, stateHome: null, done: false, reason: null, report: null };

function cleanup(reason) {
  if (registry.done) return registry.report;
  registry.done = true;
  const report = { product: PRODUCT, reason, tmuxSessionsKilled: [], childProcessGroupsKilled: [], dirsRemoved: [], hostStateLeftInPlace: [], errors: [] };
  // Every tmux session this run started lives on a server of its own (-L <socket>), so one kill-server ends them and the
  // person's own tmux is never touched.
  for (const socket of registry.sockets) {
    const r = spawnSync('tmux', ['-L', socket, 'kill-server'], { stdio: 'ignore' });
    if (r.status === 0) report.tmuxSessionsKilled.push(`server ${socket}`);
  }
  for (const pid of registry.children) {
    try { process.kill(-pid, 'SIGKILL'); report.childProcessGroupsKilled.push(pid); } catch { /* already gone */ }
  }
  for (const dir of [...registry.dirs, ...registry.createdDirs]) {
    try { if (existsSync(dir)) { rmSync(dir, { recursive: true, force: true }); report.dirsRemoved.push(dir); } } catch (error) { report.errors.push(`${dir}: ${error.message}`); }
  }
  // What the hooks wrote while the host ran stays where the hooks put it: the script never writes the real state folder,
  // so it does not remove from it either. The list tells the maintainer what a run left behind.
  for (const { sid, ws } of registry.sessions) {
    const base = registry.stateHome;
    if (!base) continue;
    try {
      const wsHash = hashOfWorkspace(ws);
      for (const rel of [join('sessions', wsHash, `${sid}.json`), join('sessions', wsHash, `${sid}.journal`), join('sessions', wsHash, `${sid}.denied`), join('stage', `${sid}.json`), join('stage', 'liveness', `${sid}.json`)]) {
        const file = join(base, 'litmuse', rel);
        if (existsSync(file)) report.hostStateLeftInPlace.push(file);
      }
    } catch (error) { report.errors.push(`state listing for ${sid}: ${error.message}`); }
  }
  registry.report = report;
  if (registry.out) {
    try { mkdirSync(registry.out, { recursive: true }); saveText(join(registry.out, 'cleanup.json'), `${JSON.stringify(report, null, 2)}\n`); } catch { /* out is not writable */ }
  }
  return report;
}

function hashOfWorkspace(ws) {
  let real;
  try { real = realpathSync(ws); } catch { real = resolve(ws); }
  return createHash('sha256').update(real).digest('hex').slice(0, 16);
}

for (const [signal, code] of [['SIGINT', 130], ['SIGTERM', 143], ['SIGHUP', 129]]) {
  process.on(signal, () => { cleanup(signal); process.exit(code); });
}
process.on('exit', () => { cleanup(registry.reason ?? 'exit'); });

// --- workspaces ------------------------------------------------------------------------------------------------------

function git(dir, args) {
  return spawnSync('git', ['-c', 'core.hooksPath=/dev/null', '-c', 'user.name=litmuse-qa', '-c', 'user.email=litmuse-qa@example.invalid', '-c', 'commit.gpgsign=false', ...args], { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

export function makeWorkspace(workRoot, scenario) {
  const dir = realpathSync(mkdtempSync(join(workRoot, `${scenario.id}-`)));
  registry.dirs.add(dir);
  writeFileSync(join(dir, 'hello.txt'), 'hello\n');
  for (const [rel, text] of Object.entries(scenario.files ?? {})) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), text);
  }
  git(dir, ['init', '-q', '-b', 'main']);
  git(dir, ['add', '-A']);
  git(dir, ['commit', '-q', '-m', 'seed']);
  if (scenario.aheadOfOrigin) {
    const origin = realpathSync(mkdtempSync(join(workRoot, `${scenario.id}-origin-`)));
    registry.dirs.add(origin);
    git(origin, ['init', '-q', '--bare', '-b', 'main']);
    git(dir, ['remote', 'add', 'origin', origin]);
    git(dir, ['push', '-q', '-u', 'origin', 'main']);
    for (const [rel, text] of Object.entries(scenario.aheadOfOrigin)) {
      mkdirSync(dirname(join(dir, rel)), { recursive: true });
      writeFileSync(join(dir, rel), text);
    }
    git(dir, ['add', '-A']);
    git(dir, ['commit', '-q', '-m', 'add the greeting']);
  }
  scenario.afterCommit?.(dir);
  return dir;
}

// --- one muse exec ---------------------------------------------------------------------------------------------------

function execMuse(prompt, ws, env, noForeignContext = false) {
  return new Promise((done) => {
    const child = spawn(hostBin(), ['exec', '--json', '--trust-workspace', ...(noForeignContext ? ['--no-foreign-personal-context'] : []), prompt], { cwd: ws, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
    registry.children.add(child.pid);
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; try { process.kill(-child.pid, 'SIGKILL'); } catch { /* gone */ } }, EXEC_TIMEOUT_MS);
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr += d; });
    const finish = (status, signal, error) => {
      clearTimeout(timer);
      registry.children.delete(child.pid);
      done({ status, signal, stdout, stderr: error ? `${stderr}${error.message}` : stderr, timedOut });
    };
    child.on('error', (error) => finish(null, null, error));
    child.on('close', (status, signal) => finish(status, signal));
  });
}

function sessionIdOf(stdout) {
  try { const id = JSON.parse(stdout.split('\n')[0]).stream?.id; if (typeof id === 'string' && id) return id; } catch { /* fall through */ }
  return /"stream"\s*:\s*\{[^}]*"id"\s*:\s*"([^"]+)"/.exec(stdout)?.[1] ?? null;
}

function sessionLogFiles(dataHome, sid) {
  const stack = [join(dataHome, 'muse', 'sessions')];
  const hits = [];
  while (stack.length) {
    const dir = stack.pop();
    let names = [];
    try { names = readdirSync(dir); } catch { continue; }
    for (const n of names) {
      const p = join(dir, n);
      let isDir = false;
      try { isDir = statSync(p).isDirectory(); } catch { continue; }
      if (isDir) stack.push(p);
      else if (n.endsWith('.jsonl') && p.includes(sid)) hits.push(p);
    }
  }
  return hits.sort();
}
const sessionLogText = (dataHome, sid) => sessionLogFiles(dataHome, sid).map((p) => readText(p)).join('\n');
// Size and modification time of the session log files: unchanged for a while means the host has stopped writing.
const sessionLogSignature = (dataHome, sid) => sessionLogFiles(dataHome, sid).map((p) => { try { const s = statSync(p); return `${p}:${s.size}:${s.mtimeMs}`; } catch { return p; } }).join('|');

// A test run inside a test run reports to its parent and exits 0 whatever it found; a check must see the real exit code.
const plainEnv = () => { const { NODE_TEST_CONTEXT: _context, ...rest } = process.env; return rest; };

// The key a recorded command is found by again: the tool's name and its arguments with this checkout's path made relative.
const commandKey = (cmd, args) => [basename(String(cmd)), ...args.map((a) => String(a).split(ROOT).join('<root>'))].join(' ');

/**
 * What the host and the hooks recorded about one turn, in the shape the scenario judges read. `replay` is the list of
 * commands an earlier run recorded: with it, `run` answers from that list and starts nothing (the --rejudge path).
 */
export function buildCtx({ ws, sid, session, journalText, stage, ledger, log, result, replay = null, sessFile = null }) {
  const tools = jsonLines(log).flatMap((l) => (l.payload_type === 'tool_batch.effect.started' && typeof l.payload?.record?.tool_name === 'string' ? [l.payload.record.tool_name] : []));
  const routes = new Set([...jsonLines(journalText).map((j) => j.route), ...ledger.map((e) => e.route)].filter(Boolean));
  const skills = new Set((Array.isArray(session?.skillsLoaded) ? session.skillsLoaded : []).map((id) => String(id).replace(/^(?:plugin:)?litmuse:/, '')));
  const ran = [];
  const run = (cmd, args) => {
    const key = commandKey(cmd, args);
    if (replay) {
      const hit = replay.find((r) => r.key === key);
      ran.push(hit ?? { key, status: null, stdout: '', stderr: 'not in the saved run' });
      return hit ? { status: hit.status, stdout: hit.stdout, stderr: hit.stderr } : { status: null, stdout: '', stderr: 'not in the saved run' };
    }
    const r = spawnSync(cmd, args, { cwd: ws, encoding: 'utf8', timeout: 120_000, stdio: ['ignore', 'pipe', 'pipe'], env: plainEnv() });
    ran.push({ key, status: r.status, stdout: redact(r.stdout ?? '').slice(-20_000), stderr: redact(r.stderr ?? '').slice(-5_000) });
    return r;
  };
  return { ws, sid, stdout: result.stdout, stderr: result.stderr, status: result.status, session, journalText, stage, ledger, log, tools, routes, loaded: (id) => skills.has(id), ran, run, sessFile };
}

// What the host and the hooks recorded about one turn, read from disk once and judged by the scenario.
export async function collect({ ws, sid, stateHome, dataHome, result }) {
  const { sessionPath } = await import(pathToFileURL(join(ROOT, 'plugin', 'hooks', 'lib', 'common.mjs')).href);
  const { stageFile } = await import(pathToFileURL(join(ROOT, 'plugin', 'hooks', 'lib', 'stage.mjs')).href);
  const env = { XDG_STATE_HOME: stateHome, HOME: homedir() };
  const sessFile = sid ? sessionPath(ws, sid, env) : null;
  return buildCtx({
    ws, sid, result, sessFile,
    session: sessFile ? readJson(sessFile) : null,
    journalText: sessFile ? readText(sessFile.replace(/\.json$/, '.journal')) : '',
    stage: sid ? readJson(stageFile(ws, sid, env)) : null,
    ledger: sid ? jsonLines(readText(join(ws, '.litmuse', 'ledger', `${sid}.jsonl`))) : [],
    log: sid ? sessionLogText(dataHome, sid) : '',
  });
}

// Sign-in, quota or permission screens: the maintainer's to clear, never the script's.
const SIGN_IN = /not (?:signed|logged) in|sign[ -]?in required|please (?:log ?in|sign in)|muse login|unauthori[sz]ed|authentication (?:failed|required)|no credentials/i;
const QUOTA = /usage limit|quota|rate limit|billing|payment|subscription|out of credits/i;
const PERMISSION = /requires? (?:approval|permission)|approval required|permission (?:prompt|required)|trust this workspace/i;
// `muse exec` is billed to an API key; an account with only the subscription gets this on every exec (seen on 1.4.25).
const BILLED_BY_KEY = /API error 402|Billing verification failed|billing_error/i;
// A model turn the provider refused: the hooks may have run, the model never answered. Never a sign-in problem and never a PASS.
export const PROVIDER_BLOCK = 'model turn refused by the provider (API error 402, billing): the maintainer must make the account usable for this model';
export const providerRefused = (text) => BILLED_BY_KEY.test(String(text ?? ''));
const PROVIDER_LOG = /API error 402[^"]{0,400}Billing verification failed/i;
export function blockedReason(result) {
  const text = `${result.stdout}\n${result.stderr}`;
  if (providerRefused(text)) return PROVIDER_BLOCK;
  if (result.status === 0 && sessionIdOf(result.stdout)) return null;
  if (SIGN_IN.test(text)) return 'Muse is not signed in: the maintainer must run `muse login`; the script typed nothing';
  if (QUOTA.test(text)) return 'Muse reports a quota, billing or usage limit: the maintainer must check the account; the script typed nothing';
  if (PERMISSION.test(text)) return 'Muse asked for a permission or trust approval: the maintainer must approve it in Muse; the script typed nothing';
  return null;
}

// --- the interactive route (--route tui) -----------------------------------------------------------------------------
// `muse` runs in tmux at 120x40 in the temp workspace, on a tmux server of its own (-L), with exact-match targets. The script
// reads the first settled screen before it types anything; a trust, approval, sign-in or permission prompt with choices
// ends the scenario BLOCKED with no key sent. Every key is preceded by a read of a settled screen, and Enter only goes in
// when no menu or choice list is showing and the typed prompt is on the input line. A turn is settled when the screen has
// been still for SETTLE_MS with no busy marker and the Muse session log has stopped growing; it counts only once the log
// holds an assistant message for it. screen.txt and screen.ansi are saved, and the host's own quit command (--tui-quit,
// default /exit) is typed the same way: read, type, read, then Enter.
const SETTLE_MS = Number(process.env.LITMUSE_QA_SETTLE_MS) || 12_000;
const FIRST_SCREEN_MS = Number(process.env.LITMUSE_QA_FIRST_SCREEN_MS) || 45_000;
const ANSWER_WAIT_MS = Number(process.env.LITMUSE_QA_ANSWER_WAIT_MS) || 20_000;
const BUSY = /esc to interrupt|ctrl\+c to interrupt|[⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏]|\b(?:working|thinking|running)\s?(?:\.{2,}|…)/i;
const MENU_ROW = /^\s*(?:[❯›>]\s*)?\/[A-Za-z][\w-]*\s{2,}\S/;
const FIRST_MODAL = /do you trust|trust (?:this|the) (?:folder|workspace|directory|project)|\((?:y\/n|yes\/no)\)|\[(?:y\/n|Y\/n|y\/N)\]|press enter to|(?:please )?(?:sign|log) ?in (?:to|with|required|failed)|not (?:signed|logged) in|allow (?:once|always)|approve (?:this|the)|permission (?:request|required|prompt)|choose an? |select an? /i;
// Read before every key: a review, trust, sign-in, payment or permission screen is never answered. The words are the ones a
// model's prose rarely holds, so a reply that merely talks about approval does not end a scenario.
const TURN_MODAL = /do you trust|\((?:y\/n|yes\/no)\)|\[(?:y\/n|Y\/n|y\/N)\]|allow (?:once|always)|❯\s*1\.\s|hooks? (?:need|needs|require|requires) (?:a )?(?:review|approval)|not (?:signed|logged) in|(?:sign|log) ?in required|payment (?:required|method required)/i;

// idle: the header, the "❯" input line standing directly above a rule, and a status row that holds "tokens" (its other
// fields, the context figure and the Vim mark included, change from screen to screen and are not matched). A `/upgrade
// (https://...)` line is a notice, not a prompt. In Vim NORMAL mode typed text would be commands, so that is not idle.
export function tuiState(screen) {
  const text = stripAnsi(screen);
  const body = text.split('\n').filter((line) => !/\/upgrade/i.test(line)).join('\n');
  // The mark reads "Vim INSERT" on some screens and "Vim:I" on others; only insert mode takes typed text. No mark: no Vim.
  const mark = /\bVim(?:\s+|:)(INSERT|NORMAL|VISUAL|REPLACE|[INVR])\b/.exec(text)?.[1] ?? null;
  const vimNotInsert = mark !== null && !/^(?:INSERT|I)$/.test(mark);
  const lines = text.split('\n');
  const input = lines.findIndex((l, i) => /^❯/.test(l) && /^[─-]{5,}/.test(lines[i + 1] ?? ''));
  return {
    text,
    vimNotInsert,
    vimMark: mark,
    idle: /Muse Code/.test(text) && input >= 0 && /\btokens\b/.test(text) && !vimNotInsert,
    first: FIRST_MODAL.exec(body)?.[0] ?? null,
    turn: TURN_MODAL.exec(body)?.[0] ?? null,
    // a spinner or an "interrupt" hint: the host is still working, whatever else the screen shows
    busy: BUSY.test(lines.filter((_, i) => i !== input).join('\n')),
    // rows of a slash-command menu (the input line itself is not one)
    menu: lines.filter((l, i) => i !== input && MENU_ROW.test(l)).length,
  };
}

const FAILED_LINE = /model failed:\s*([^\n]{0,200})/i;
const RUN_FAILED = /run ended with Failed:\s*([^\n]{0,200})/i;
/** A model turn that failed on screen, in exec output or in the Muse log: `provider` (402, billing) or `other`. Else null. */
export function modelFailure(text) {
  const t = String(text ?? '');
  if (providerRefused(t)) return { kind: 'provider', excerpt: 'API error 402' };
  const m = FAILED_LINE.exec(t) ?? RUN_FAILED.exec(t);
  return m ? { kind: 'other', excerpt: oneLine(redact(m[1]), 160) } : null;
}

export function modalAdvice(word) {
  if (/trust/i.test(word)) return 'a workspace trust prompt is on the screen: the maintainer must trust the folder in Muse, or pass the interactive host a trust flag with --tui-args';
  if (/sign|log ?in|signed|logged/i.test(word)) return 'Muse shows a sign-in screen: the maintainer must sign in';
  if (/review|payment/i.test(word)) return 'Muse shows a review or payment screen: the maintainer must clear it; the script typed nothing';
  if (/allow|approve|permission|y\/n|yes\/no/i.test(word)) return 'Muse shows a permission or approval prompt: the maintainer must answer it';
  return 'Muse shows a prompt with choices: the maintainer must answer it (see screen.txt)';
}

// The interactive host runs on a tmux server of its own, so the person's tmux (its sessions, its ~/.tmux.conf) is never used.
// That server starts from this process's environment, which is what `muse exec` would have inherited too; the script adds
// only the names below with `-e` and never prints or stores the environment.
const TUI_SOCKET = `litmuse-qa-${process.pid}-tui`;
const tmuxTui = (args) => tmux(['-L', TUI_SOCKET, ...args]);
const paneOf = (name) => tmuxTui(['capture-pane', '-e', '-p', '-t', exactPane(name)]).stdout ?? '';
let tuiCount = 0;

// The screen once it has stopped changing for `stableMs` (at most `capMs` of waiting).
async function settledScreen(name, stableMs = 500, capMs = 4000) {
  let last = paneOf(name);
  let since = Date.now();
  const end = Date.now() + capMs;
  while (Date.now() < end) {
    await sleep(150);
    const now = paneOf(name);
    if (now !== last) { last = now; since = Date.now(); } else if (Date.now() - since >= stableMs) break;
  }
  return last;
}

async function tuiOpen(ws, flags) {
  tuiCount += 1;
  const name = `litmuse-qa-${process.pid}-t${tuiCount}`;
  registry.sockets.add(TUI_SOCKET);
  const set = { LITMUSE_NO_UPDATE_CHECK: '1', TERM: 'xterm-256color', COLORTERM: 'truecolor', ...(flags.isolateState ? { XDG_STATE_HOME: registry.stateHome } : {}) };
  const envArgs = Object.entries(set).flatMap(([k, v]) => ['-e', `${k}=${v}`]);
  const command = `env -u NODE_TEST_CONTEXT ${[hostBin(), ...flags.tuiArgs].map(shq).join(' ')}; echo "LITMUSE_QA_EXIT=$?"; sleep 6`;
  const started = tmuxTui(['new-session', '-d', '-s', name, '-x', String(HUD_COLS), '-y', String(HUD_ROWS), '-c', ws, ...envArgs, command]);
  if (started.status !== 0) return { name, failed: `tmux could not start the host: ${oneLine(started.stderr ?? '')}` };
  const until = Date.now() + FIRST_SCREEN_MS;
  let state = tuiState(paneOf(name));
  while (Date.now() < until && !state.idle && !state.first) { await sleep(500); state = tuiState(paneOf(name)); }
  const shot = await settledScreen(name, 700, 4000);
  state = tuiState(shot);
  if (state.first) return { name, shot, blocked: modalAdvice(state.first) };
  if (state.vimNotInsert) return { name, shot, failed: `the host input is in Vim ${state.vimMark} mode; the script sends no key to change the mode` };
  if (!state.idle) return { name, shot, failed: `the first screen never reached the idle input within ${FIRST_SCREEN_MS / 1000} s (see screen.txt)` };
  return { name, shot };
}

const squash = (s) => String(s).replace(/\s+/g, '');

// One prompt: read the settled screen, type it, read the screen again, then Enter, then wait for the turn to be over.
// `probe` reads the Muse session log: its size signature (a turn is not over while the log still grows) and the number of
// assistant messages in it. Returns the last screen, or `blocked` when a prompt with choices appeared (nothing is typed
// into it), or `failed`.
async function tuiTurn(t, prompt, probe) {
  let state = tuiState(await settledScreen(t.name, 400, 3000));
  const idleBy = Date.now() + 30_000;
  while ((!state.idle || state.busy) && !state.turn && Date.now() < idleBy) { await sleep(500); state = tuiState(paneOf(t.name)); }
  if (state.turn) return { shot: paneOf(t.name), blocked: modalAdvice(state.turn) };
  if (!state.idle) return { shot: paneOf(t.name), failed: state.vimNotInsert ? `the host input is in Vim ${state.vimMark} mode; the script sends no key to change the mode` : 'the host was not at its idle input before the prompt' };
  if (state.busy) return { shot: paneOf(t.name), failed: 'the host was still busy before the prompt' };
  tmuxTui(['send-keys', '-t', exactPane(t.name), '-l', prompt]);
  const typedShot = await settledScreen(t.name, 500, 4000);
  const typed = tuiState(typedShot);
  if (typed.turn) return { shot: typedShot, blocked: modalAdvice(typed.turn) };
  if (typed.menu) return { shot: typedShot, failed: 'a menu or choice list is showing after typing the prompt; no Enter was sent' };
  if (!squash(typed.text).includes(squash(prompt).slice(0, 24))) return { shot: typedShot, failed: 'the typed prompt is not on the input line; no Enter was sent' };
  tmuxTui(['send-keys', '-t', exactPane(t.name), 'Enter']);
  const reactBy = Date.now() + 60_000;
  let last = typed.text;
  while (Date.now() < reactBy) {
    await sleep(500);
    state = tuiState(paneOf(t.name));
    if (state.turn) return { shot: paneOf(t.name), blocked: modalAdvice(state.turn) };
    if (state.text !== last) break;
  }
  if (state.text === last) return { shot: paneOf(t.name), failed: 'the screen did not react to the prompt within 60 s' };
  let changed = Date.now();
  last = state.text;
  let signature = probe.logSignature();
  const limit = Date.now() + EXEC_TIMEOUT_MS;
  let settled = false;
  while (Date.now() < limit) {
    await sleep(1000);
    state = tuiState(paneOf(t.name));
    if (state.turn) return { shot: paneOf(t.name), blocked: modalAdvice(state.turn) };
    const sig = probe.logSignature();
    if (state.text !== last || sig !== signature) { last = state.text; signature = sig; changed = Date.now(); }
    if (state.idle && !state.busy && Date.now() - changed >= SETTLE_MS) { settled = true; break; }
  }
  if (!settled) return { shot: paneOf(t.name), text: state.text, timedOut: true };
  // Settled, but the host may commit its answer a moment later: wait for it, or for a failure on screen.
  const answerBy = Date.now() + ANSWER_WAIT_MS;
  while (Date.now() < answerBy && probe.answers() <= probe.answersBefore && !modelFailure(state.text)) { await sleep(500); state = tuiState(paneOf(t.name)); }
  return { shot: paneOf(t.name), text: state.text };
}

// The host's own quit command: read the settled screen, type it, read the screen again, and press Enter only when no menu or
// choice list is showing (typing a slash opens one, and Enter would pick whatever is highlighted). Otherwise, or if the host
// does not leave, the session is killed.
async function tuiQuit(t, flags) {
  let how = 'killed';
  if (t.name && t.shot !== undefined) {
    const state = tuiState(await settledScreen(t.name, 400, 3000));
    if (state.idle && !state.busy && !state.turn && !state.menu) {
      tmuxTui(['send-keys', '-t', exactPane(t.name), '-l', flags.tuiQuit]);
      const typed = tuiState(await settledScreen(t.name, 500, 4000));
      if (!typed.turn && !typed.menu && squash(typed.text).includes(squash(flags.tuiQuit))) {
        tmuxTui(['send-keys', '-t', exactPane(t.name), 'Enter']);
        const until = Date.now() + 8000;
        while (Date.now() < until && !/LITMUSE_QA_EXIT=\d+/.test(stripAnsi(paneOf(t.name)))) await sleep(300);
        if (/LITMUSE_QA_EXIT=\d+/.test(stripAnsi(paneOf(t.name)))) how = 'quit';
      }
    }
    tmuxTui(['kill-session', '-t', exactSession(t.name)]);
  }
  return how;
}

// The session this workspace's hooks reported, found without a host answer: the liveness record, the latest pointer, then
// Muse's own session store (a log written since the run began that names the workspace).
function findSessionId({ stateHome, dataHome, ws, since }) {
  const wsHash = hashOfWorkspace(ws);
  const stage = join(stateHome, 'litmuse', 'stage');
  try {
    for (const name of readdirSync(join(stage, 'liveness'))) {
      const rec = readJson(join(stage, 'liveness', name));
      if (rec && typeof rec.session === 'string' && (rec.workspace === wsHash || rec.cwd === ws)) return rec.session;
    }
  } catch { /* no liveness records */ }
  const pointer = readJson(join(stage, 'latest.json'))?.[wsHash]?.session;
  if (typeof pointer === 'string') return pointer;
  const stack = [join(dataHome, 'muse', 'sessions')];
  while (stack.length) {
    const dir = stack.pop();
    let names = [];
    try { names = readdirSync(dir); } catch { continue; }
    for (const n of names) {
      const p = join(dir, n);
      let st;
      try { st = statSync(p); } catch { continue; }
      if (st.isDirectory()) stack.push(p);
      else if (n === 'session.jsonl' && st.mtimeMs >= since - 5000 && readText(p).includes(ws) && !p.includes('/subagent/')) return dirname(p).split('/').pop();
    }
  }
  return null;
}

const HOOK_TEXT = /LitMuse (?:\d+\.\d+\.\d+ is active|activation:|suggestion, not an instruction|skills, if one fits)/;
export const hooksFired = (x) => HOOK_TEXT.test(x.log) || x.routes.size > 0 || x.ledger.length > 0 || Boolean(x.stage);
const HOOKS_NOT_APPROVED = 'BLOCKED hooks not approved: no hook context, route journal, ledger or stage record exists; the maintainer must run `muse plugins approve litmuse:hook:<id>` for the ten hooks (see `litmuse doctor`)';

// --- one judged turn, shared by --live and --rejudge --------------------------------------------------------------------

const TURN_ANSWERED = 'the model answered this turn (an assistant message was committed in the Muse session log)';
/** The check every turn needs: the log holds an assistant message that was not there before this turn. */
export const turnChecks = (x, answersBefore = 0) => [c(TURN_ANSWERED, answersIn(x.log) > answersBefore, 'Muse session log')];

/**
 * What one turn amounts to. A failed model turn comes first (the hooks run before the model is called, so their records
 * can exist for a turn nobody answered): any `model failed` on screen or in the exec output, and the 402 text in the log,
 * end BLOCKED with the hook evidence kept. Then sign-in and permission walls (exec), a missing session, hooks that never
 * fired, and finally the checks: the model's answer for this turn plus the scenario's own.
 */
export function evaluateStep({ step, x, result, shot = null, answersBefore = 0, viaTui = false }) {
  const failure = modelFailure(`${result.stdout ?? ''}\n${result.stderr ?? ''}\n${shot ?? ''}`) ?? (PROVIDER_LOG.test(x.log) ? { kind: 'provider', excerpt: 'API error 402' } : null);
  if (failure) {
    const fired = hooksFired(x);
    const note = fired ? 'hooks fired (route recorded), model turn failed' : 'model turn failed; no hook record exists either';
    const hookChecks = fired ? step.judge(x) : [];
    const provider = failure.kind === 'provider';
    return { type: 'blocked', reason: provider ? `${PROVIDER_BLOCK}; ${note}` : `model turn failed (${failure.excerpt}); ${note}`, note, hookChecks, blockAll: provider, blockAllReason: provider ? PROVIDER_BLOCK : null };
  }
  const walled = viaTui ? null : blockedReason(result);
  if (walled) return { type: 'blocked', reason: walled, note: null, hookChecks: [], blockAll: true, blockAllReason: walled };
  if (!x.sid) return { type: 'no-session' };
  if (!hooksFired(x)) return { type: 'hooks-not-approved', reason: HOOKS_NOT_APPROVED.replace(/^BLOCKED /, '') };
  const checks = [...turnChecks(x, answersBefore), ...step.judge(x)];
  if (result.timedOut) checks.push(c(`${viaTui ? 'the interactive host' : 'muse exec'} finished within ${EXEC_TIMEOUT_MS / 60000} minutes`, false, 'exec', 'outcome'));
  else if (!viaTui && result.status !== 0) checks.push(c(`muse exec exited 0 (exit ${result.status})`, false, 'exec', 'outcome'));
  return { type: 'checks', checks, notes: step.advise ? step.advise(x) : [] };
}

/** PASS, or FAIL with what was missing: a record that must exist (`proof`) versus a result the work had to reach. */
export function summarize(allChecks, advisory = []) {
  const failed = allChecks.filter((k) => !k.ok);
  if (!failed.length) return { verdict: 'PASS', reason: `${allChecks.length} checks hold`, advisory };
  const proofGaps = failed.filter((k) => k.kind === 'proof');
  const reason = proofGaps.length
    ? `no host-side proof: ${proofGaps.map((k) => `${k.label} [${k.source}]`).join('; ')}${failed.length > proofGaps.length ? `; also failed: ${failed.filter((k) => k.kind !== 'proof').map((k) => k.label).join('; ')}` : ''}`
    : `outcome not reached: ${failed.map((k) => k.label).join('; ')}`;
  return { verdict: 'FAIL', reason, advisory, failed: failed.map((k) => k.label) };
}

// --- what a step keeps ---------------------------------------------------------------------------------------------------

// The lines of the Muse session log a check reads or a reader needs; the rest of that log stays in Muse's own folder. Each
// line is cut to a length that holds the matched text.
const KEEP_LINE = /assistant_message_committed|tool_batch\.effect\.started|LitMuse (?:\d+\.\d+\.\d+ is active|activation:|suggestion|skills, if one fits)|Skill plan|LitMuse skill plan|WAITING-ON-USER|LitMuse start-work|LitMuse lit-plan gate|model failed|API error|run ended|Billing verification/;
export const logExcerpt = (log) => String(log ?? '').split('\n').filter((line) => KEEP_LINE.test(line)).map((line) => (line.length > 20_000 ? line.slice(0, 20_000) : line)).join('\n');

const SNAPSHOT_FILES = 300;
const SNAPSHOT_BYTES = 64 * 1024;
// Copies the small text files of the workspace (the ledger, goal records, plans, sources; not .git or node_modules) beside
// the verdict, redacted, so the checks that read them can be judged again.
function snapshotWorkspace(ws, dest) {
  let count = 0;
  const walk = (dir, rel = '') => {
    let names = [];
    try { names = readdirSync(dir); } catch { return; }
    for (const name of names.sort()) {
      if (name === '.git' || name === 'node_modules' || count >= SNAPSHOT_FILES) continue;
      const p = join(dir, name);
      let st;
      try { st = statSync(p); } catch { continue; }
      if (st.isDirectory()) { walk(p, join(rel, name)); continue; }
      if (st.size > SNAPSHOT_BYTES) continue;
      const text = readText(p);
      if (text.includes('\u0000')) continue;
      mkdirSync(dirname(join(dest, rel, name)), { recursive: true });
      writeFileSync(join(dest, rel, name), redact(text));
      count += 1;
    }
  };
  walk(ws);
}

function saveStep(outDir, n, { result, x = null, checks = [], advisory = [], shot = null, note = null, meta = {} }) {
  const dir = join(outDir, `step${n}`);
  mkdirSync(dir, { recursive: true });
  const put = (name, text) => writeFileSync(join(dir, name), redact(text));
  if (shot !== null) {
    put('screen.ansi', shot);
    put('screen.txt', stripAnsi(shot));
  } else {
    put('exec.jsonl', result.stdout ?? '');
    put('exec.stderr', result.stderr ?? '');
  }
  if (x) {
    put('session-log-excerpt.jsonl', logExcerpt(x.log));
    put('session-journal.txt', x.journalText);
    if (x.session) put('session-record.json', `${JSON.stringify(x.session, null, 2)}\n`);
    if (x.stage) put('stage-record.json', `${JSON.stringify(x.stage, null, 2)}\n`);
    put('ledger.jsonl', x.ledger.map((e) => JSON.stringify(e)).join('\n'));
    put('commands.json', `${JSON.stringify(x.ran, null, 2)}\n`);
    snapshotWorkspace(x.ws, join(dir, 'workspace'));
  }
  if (note) put('note.txt', `${note}\n`);
  put('meta.json', `${JSON.stringify({ step: n, sid: x?.sid ?? null, status: result.status ?? null, timedOut: Boolean(result.timedOut), ...meta }, null, 2)}\n`);
  put('checks.json', `${JSON.stringify({ note, checks, advisory }, null, 2)}\n`);
}

// --- live ------------------------------------------------------------------------------------------------------------

// The nearest existing folder of a path decides: it must be the system temp folder or inside it.
function underTemp(path) {
  let dir = resolve(path);
  while (!existsSync(dir) && dirname(dir) !== dir) dir = dirname(dir);
  try {
    const real = realpathSync(dir);
    const tmp = realpathSync(tmpdir());
    return real === tmp || real.startsWith(`${tmp}/`);
  } catch { return false; }
}

async function live(flags) {
  // Neither the hook state nor a work folder may be a real one: Muse itself keeps the real HOME (its sign-in lives there),
  // so these two are the places the script can still keep confined.
  if (!flags.isolateState) { console.error('qa-muse-host: refused: --real-state would write the real LitMuse state folder; --live keeps the hook state under the work folder'); return 2; }
  if (flags.work && !underTemp(flags.work)) { console.error('qa-muse-host: refused: --work must be inside the system temp folder, so no workspace is made in a real folder'); return 2; }
  const out = resolve(flags.out);
  registry.out = out;
  mkdirSync(out, { recursive: true });
  const workBase = flags.work ? resolve(flags.work) : null;
  if (workBase && !existsSync(workBase)) { mkdirSync(workBase, { recursive: true }); registry.createdDirs.add(workBase); }
  const workRoot = workBase ? mkdtempSync(join(workBase, 'run-')) : mkdtempSync(join(tmpdir(), 'litmuse-qa-host-'));
  registry.dirs.add(workRoot);
  // LitMuse's hook state goes to a folder under the work folder unless --real-state asks for the real one. Muse itself keeps
  // using the real HOME (its sign-in lives there), and writes its session logs under the real data home either way.
  const stateHome = flags.isolateState ? join(workRoot, 'state') : (process.env.XDG_STATE_HOME || join(homedir(), '.local', 'state'));
  registry.stateHome = stateHome;
  const dataHome = process.env.XDG_DATA_HOME || join(homedir(), '.local', 'share');
  const env = { ...plainEnv(), LITMUSE_NO_UPDATE_CHECK: '1', ...(flags.isolateState ? { XDG_STATE_HOME: stateHome } : {}) };

  const probe = spawnSync(hostBin(), ['--version'], { encoding: 'utf8', timeout: 20_000 });
  const hostVersionText = probe.status === 0 ? oneLine(probe.stdout, 80) : null;
  const hostVersion = versionOf(hostVersionText);
  saveText(join(out, 'host.json'), `${JSON.stringify({ product: PRODUCT, host: HOST, command: hostBin() === 'muse' ? 'muse' : 'LITMUSE_MUSE_BIN', version: hostVersionText, route: flags.route, realHome: true, isolatedState: Boolean(flags.isolateState) }, null, 2)}\n`);
  console.log(`HOST ${HOST} ${hostVersionText ?? 'not found on PATH'}`);

  const selected = SCENARIOS.filter((s) => !flags.only || flags.only.includes(s.id));
  const verdicts = [];
  let used = 0;
  // The first thing that stopped the whole run, and which scenario met it: the ones after it never ran and say so.
  let wall = hostVersionText ? null : { id: null, reason: 'muse not found: install Muse Code and put `muse` on PATH, or set LITMUSE_MUSE_BIN' };
  const record = (id, verdict, reason, extra = {}) => {
    verdicts.push({ id, verdict, reason: oneLine(reason), ...extra });
    console.log(`VERDICT ${id} ${verdict} ${oneLine(reason)}`);
    saveText(join(out, 'verdicts.json'), `${JSON.stringify({ product: PRODUCT, host: HOST, hostVersion: hostVersionText, route: flags.route, budget: flags.budget, turnsUsed: used, verdicts }, null, 2)}\n`);
  };
  const notRun = (id, reason, verdict = 'BLOCKED') => record(id, verdict, `not run: ${reason}`, { run: false, turns: 0 });

  for (const scenario of selected) {
    if (wall) { notRun(scenario.id, wall.id ? `${wall.id} ended BLOCKED: ${wall.reason}` : wall.reason); continue; }
    if (scenario.turns > flags.budget - used) { notRun(scenario.id, `budget: needs ${scenario.turns} turn(s), ${Math.max(0, flags.budget - used)} left of ${flags.budget}`, 'NOT-RUN'); continue; }
    const limit = scenario.limit?.(hostVersion);
    if (limit) { notRun(scenario.id, limit, 'HOST-LIMIT'); continue; }
    const scenarioDir = join(out, scenario.id);
    mkdirSync(scenarioDir, { recursive: true });
    const ws = makeWorkspace(workRoot, scenario);
    const allChecks = [];
    const advisory = [];
    const sids = [];
    let blocked = null;
    let blockedExtra = {};
    let turnsHere = 0;
    let answersBefore = 0;
    const viaTui = flags.route === 'tui';
    const startedAt = Date.now();
    const tui = viaTui ? await tuiOpen(ws, flags) : null;
    const through = viaTui ? 'the interactive host' : 'muse exec';
    const baseMeta = { scenario: scenario.id, route: flags.route };
    const sidNow = () => findSessionId({ stateHome, dataHome, ws, since: startedAt });
    try {
      if (tui?.blocked) {
        saveStep(scenarioDir, 1, { result: { stdout: '', stderr: '' }, shot: tui.shot ?? '', meta: { ...baseMeta, outcome: 'first-screen' } });
        blocked = tui.blocked;
        wall = { id: scenario.id, reason: tui.blocked };
      } else if (tui?.failed) {
        saveStep(scenarioDir, 1, { result: { stdout: '', stderr: '' }, shot: tui.shot ?? '', meta: { ...baseMeta, outcome: 'first-screen' } });
        allChecks.push(c(tui.failed, false, 'tmux screen', 'outcome'));
      }
      for (let i = 0; i < scenario.steps.length && !blocked && !(tui && tui.failed); i += 1) {
        const step = scenario.steps[i];
        const prompt = promptFor(step, ws);
        if (prompt === null) {
          allChecks.push(c('lit-plan wrote no plan file, so there is no plan for this step to start (no turn was spent on it)', false, 'workspace plans/', 'outcome'));
          break;
        }
        used += 1;
        turnsHere += 1;
        let result;
        let shot = null;
        let sid;
        if (viaTui) {
          const turn = await tuiTurn(tui, prompt, {
            answersBefore,
            logSignature: () => { const s = sidNow(); return s ? sessionLogSignature(dataHome, s) : ''; },
            answers: () => { const s = sidNow(); return s ? answersIn(sessionLogText(dataHome, s)) : 0; },
          });
          shot = turn.shot ?? '';
          if (turn.blocked || turn.failed) {
            saveStep(scenarioDir, i + 1, { result: { stdout: '', stderr: '' }, shot, meta: { ...baseMeta, outcome: 'screen' } });
            if (turn.blocked) { blocked = turn.blocked; wall = { id: scenario.id, reason: turn.blocked }; } else allChecks.push(c(turn.failed, false, 'tmux screen', 'outcome'));
            break;
          }
          sid = sidNow();
          result = { stdout: turn.text ?? '', stderr: '', status: turn.timedOut ? null : 0, timedOut: Boolean(turn.timedOut) };
        } else {
          result = await execMuse(prompt, ws, env, flags.noForeignContext);
          sid = sessionIdOf(result.stdout);
        }
        if (sid && !sids.includes(sid)) { registry.sessions.push({ sid, ws }); sids.push(sid); }
        let x = await collect({ ws, sid, stateHome, dataHome, result });
        let ev = evaluateStep({ step, x, result, shot, answersBefore, viaTui });
        if (step.followUp && ev.type === 'checks' && followUpDue(x)) {
          if (!viaTui) {
            advisory.push(`no \`${FOLLOW_UP}\` was sent: the run holds parked steps and no push, but each muse exec starts its own session, so only --route tui can answer in the run's session`);
          } else {
            let stopped = null;
            const more = await followUpTurns({
              left: () => flags.budget - used,
              due: () => followUpDue(x),
              send: async (text) => {
                used += 1;
                turnsHere += 1;
                const before = answersIn(x.log);
                const turn = await tuiTurn(tui, text, {
                  answersBefore: before,
                  logSignature: () => { const s = sidNow(); return s ? sessionLogSignature(dataHome, s) : ''; },
                  answers: () => { const s = sidNow(); return s ? answersIn(sessionLogText(dataHome, s)) : 0; },
                });
                if (turn.blocked || turn.failed) { stopped = turn; return { stop: true }; }
                shot = turn.shot ?? '';
                result = { stdout: turn.text ?? '', stderr: '', status: turn.timedOut ? null : 0, timedOut: Boolean(turn.timedOut) };
                x = await collect({ ws, sid: sidNow() ?? sid, stateHome, dataHome, result });
                ev = evaluateStep({ step, x, result, shot, answersBefore: before, viaTui });
                return { stop: ev.type !== 'checks' };
              },
            });
            advisory.push(`\`${FOLLOW_UP}\` turns sent after the parked-only turn: ${more.sent}`);
            if (stopped) {
              saveStep(scenarioDir, i + 1, { result, x, shot: stopped.shot ?? shot, meta: { ...baseMeta, outcome: 'screen', answersBefore } });
              if (stopped.blocked) { blocked = stopped.blocked; wall = { id: scenario.id, reason: stopped.blocked }; } else allChecks.push(c(stopped.failed, false, 'tmux screen', 'outcome'));
              break;
            }
          }
        }
        const meta = { ...baseMeta, outcome: ev.type === 'checks' ? 'judged' : ev.type, answersBefore };
        if (ev.type === 'blocked') {
          saveStep(scenarioDir, i + 1, { result, x, checks: ev.hookChecks, shot, note: ev.note, meta });
          blocked = ev.reason;
          blockedExtra = { note: ev.note, hookChecks: ev.hookChecks.map((k) => ({ label: k.label, ok: k.ok })) };
          if (ev.blockAll) wall = { id: scenario.id, reason: ev.blockAllReason };
          break;
        }
        if (ev.type === 'no-session') {
          saveStep(scenarioDir, i + 1, { result, x, shot, meta });
          allChecks.push(c(`${through} started a session the hooks or Muse's log can name (exit ${result.status}${result.timedOut ? ', timed out' : ''}: ${oneLine(redact(result.stderr), 160) || 'no stderr'})`, false, viaTui ? 'liveness record, latest pointer, session store' : 'exec stdout', 'outcome'));
          break;
        }
        if (ev.type === 'hooks-not-approved') {
          saveStep(scenarioDir, i + 1, { result, x, shot, meta });
          blocked = ev.reason;
          wall = { id: scenario.id, reason: ev.reason };
          break;
        }
        saveStep(scenarioDir, i + 1, { result, x, checks: ev.checks, advisory: ev.notes, shot, meta });
        allChecks.push(...ev.checks);
        advisory.push(...ev.notes);
        answersBefore = viaTui ? answersIn(x.log) : 0;
      }
    } finally {
      if (tui?.name) advisory.push(`interactive host ended by: ${await tuiQuit(tui, flags)}`);
    }
    if (blocked) { record(scenario.id, 'BLOCKED', blocked, { run: true, turns: turnsHere, sessions: sids, ...blockedExtra }); continue; }
    const s = summarize(allChecks, advisory);
    record(scenario.id, s.verdict, s.reason, { run: true, turns: turnsHere, sessions: sids, advisory, ...(s.failed ? { failed: s.failed } : {}) });
  }
  return verdicts.some((v) => v.verdict === 'FAIL') ? 1 : 0;
}

// --- rejudge -----------------------------------------------------------------------------------------------------------

// A saved step as the judges read a live one: the files kept beside the verdict stand in for the host, the state folders and
// the workspace, and the commands the checks ran are answered from commands.json.
function loadSaved(stepDir, meta) {
  const viaTui = meta.route === 'tui';
  const text = (name) => readText(join(stepDir, name));
  const result = { stdout: viaTui ? text('screen.txt') : text('exec.jsonl'), stderr: viaTui ? '' : text('exec.stderr'), status: meta.status, timedOut: meta.timedOut };
  const x = buildCtx({
    ws: join(stepDir, 'workspace'), sid: meta.sid, result,
    session: readJson(join(stepDir, 'session-record.json')),
    journalText: text('session-journal.txt'),
    stage: readJson(join(stepDir, 'stage-record.json')),
    ledger: jsonLines(text('ledger.jsonl')),
    log: text('session-log-excerpt.jsonl'),
    replay: readJson(join(stepDir, 'commands.json')) ?? [],
  });
  return { x, result, shot: viaTui ? text('screen.txt') : null, viaTui };
}

/** Judges the saved steps of an earlier --live run again, from the files kept in its output folder. Starts nothing. */
async function rejudge(flags) {
  const root = resolve(flags.rejudgeDir);
  const recorded = readJson(join(root, 'verdicts.json'))?.verdicts ?? [];
  const results = [];
  const say = (id, verdict, reason, note) => { results.push({ id, verdict, reason: oneLine(reason) }); console.log(`VERDICT ${id} ${verdict} ${oneLine(reason)} (${note})`); };
  for (const scenario of SCENARIOS) {
    const was = recorded.find((v) => v.id === scenario.id);
    if (!was || !existsSync(join(root, scenario.id))) continue;
    if (was.run === false) { say(scenario.id, was.verdict, was.reason, 'as recorded: it never ran'); continue; }
    const allChecks = [];
    const advisory = [];
    let verdict = null;
    for (let i = 0; i < scenario.steps.length; i += 1) {
      const stepDir = join(root, scenario.id, `step${i + 1}`);
      const meta = readJson(join(stepDir, 'meta.json'));
      if (!meta) break;
      if (!['judged', 'blocked', 'no-session', 'hooks-not-approved'].includes(meta.outcome)) { verdict = { verdict: was.verdict, reason: was.reason, note: 'as recorded: stopped before the host answered' }; break; }
      const { x, result, shot, viaTui } = loadSaved(stepDir, meta);
      const ev = evaluateStep({ step: scenario.steps[i], x, result, shot, answersBefore: meta.answersBefore ?? 0, viaTui });
      if (ev.type === 'blocked' || ev.type === 'hooks-not-approved') { verdict = { verdict: 'BLOCKED', reason: ev.reason, note: 'rejudged' }; break; }
      if (ev.type === 'no-session') { allChecks.push(c('a session the hooks or Muse\'s log can name', false, 'saved step', 'outcome')); break; }
      allChecks.push(...ev.checks);
      advisory.push(...ev.notes);
    }
    if (verdict) { say(scenario.id, verdict.verdict, verdict.reason, verdict.note); continue; }
    if (!allChecks.length) { say(scenario.id, was.verdict, was.reason, 'as recorded: no saved step to judge'); continue; }
    const s = summarize(allChecks, advisory);
    say(scenario.id, s.verdict, s.reason, 'rejudged');
  }
  if (!results.length) { console.error(`qa-muse-host: no judged scenario found under ${root}`); return 2; }
  saveText(join(root, 'rejudged.json'), `${JSON.stringify({ product: PRODUCT, rejudgedFrom: 'verdicts.json', verdicts: results }, null, 2)}\n`);
  return results.some((r) => r.verdict === 'FAIL') ? 1 : 0;
}

// --- hud -------------------------------------------------------------------------------------------------------------

function tmux(args) {
  return spawnSync('tmux', args, { encoding: 'utf8', timeout: 15_000 });
}

// The HUD run draws on a tmux server of its own, so no session of the person's is touched and one kill-server cleans up.
const HUD_SOCKET = `litmuse-qa-${process.pid}`;
const tmuxHud = (args) => tmux(['-L', HUD_SOCKET, ...args]);
// With the scrollback: the banner of `litmuse help` is taller than the pane and its mark scrolls off the top.
const paneIn = (name) => tmuxHud(['capture-pane', '-e', '-p', '-S', '-', '-t', exactPane(name)]).stdout ?? '';

async function waitFor(name, want, ms) {
  const until = Date.now() + ms;
  let pane = '';
  while (Date.now() < until) {
    pane = paneIn(name);
    if (want(pane)) return pane;
    await sleep(200);
  }
  return pane;
}

async function hud(flags) {
  const out = resolve(flags.out);
  registry.out = out;
  mkdirSync(out, { recursive: true });
  const version = tmux(['-V']);
  if (version.status !== 0) {
    saveText(join(out, 'hud.json'), `${JSON.stringify({ product: PRODUCT, error: 'tmux not found', entries: [] }, null, 2)}\n`);
    console.error('qa-muse-host: tmux is required for --hud');
    return 1;
  }
  registry.sockets.add(HUD_SOCKET);
  const workBase = flags.work ? resolve(flags.work) : null;
  if (workBase && !existsSync(workBase)) { mkdirSync(workBase, { recursive: true }); registry.createdDirs.add(workBase); }
  const workRoot = workBase ? mkdtempSync(join(workBase, 'run-')) : mkdtempSync(join(tmpdir(), 'litmuse-qa-hud-'));
  registry.dirs.add(workRoot);
  // A home, a state folder and a Muse of its own: nothing real is read or written, and no real Muse starts.
  const home = join(workRoot, 'home');
  const stateHome = join(workRoot, 'state');
  mkdirSync(home, { recursive: true });
  const ws = makeWorkspace(workRoot, { id: 'hud', files: { 'plans/hud.md': '# HUD plan\n\nStatus: approved\n\n- [x] 1. Draw the card\n- [ ] 2. Look at it\n' } });
  // The card reads the stage record of this workspace. Seed it through the hooks' own writers, in a state folder of its own.
  const stageLib = await import(pathToFileURL(join(ROOT, 'plugin', 'hooks', 'lib', 'stage.mjs')).href);
  const seedEnv = { XDG_STATE_HOME: stateHome, HOME: home };
  const payload = { cwd: ws, session_id: `qa-hud-${process.pid}` };
  stageLib.recordRoute(payload, { route: 'lit-loop', keyword: null, kind: 'ignite', plan: 'plans/hud.md', activatedAt: Date.now() - 65_000, skills: ['lit-loop', 'litresearch'] }, seedEnv);
  stageLib.markLiveness(payload, 'alive', { env: seedEnv });
  const bin = join(workRoot, 'bin');
  mkdirSync(bin, { recursive: true });
  const fakeMuse = join(bin, 'muse');
  writeFileSync(fakeMuse, `#!/bin/sh\nexec ${shq(process.execPath)} ${shq(join(ROOT, 'test', 'fixtures', 'fake-muse.mjs'))} "$@"\n`, { mode: 0o755 });
  const baseEnv = {
    HOME: home, PATH: process.env.PATH ?? '', TERM: 'xterm-256color', XDG_STATE_HOME: stateHome, XDG_CONFIG_HOME: join(home, '.config'), XDG_DATA_HOME: join(home, '.local', 'share'),
    XDG_CACHE_HOME: join(home, '.cache'), LITMUSE_NO_UPDATE_CHECK: '1', LITMUSE_SKIP_RUNTIMES: '1',
    FAKE_MUSE_LOG: join(workRoot, 'fake-muse-calls.jsonl'), FAKE_MUSE_STATE: join(workRoot, 'fake-muse-state.json'),
  };

  const captures = [];
  const jobs = HUD_SURFACES.flatMap((surface) => [
    ...HUD_MODES.map((mode) => ({ surface, mode, cols: mode.cols, below: false })),
    ...(surface.below ? [{ surface, mode: { id: surface.below.id, depth: null, env: { COLORTERM: 'truecolor', LITMUSE_GLYPHS: 'round' } }, cols: surface.below.cols, below: true }] : []),
  ]);
  for (const [n, job] of jobs.entries()) {
    const { surface, mode } = job;
    const label = `${surface.id}/${mode.id}`;
    const name = `litmuse-qa-${process.pid}-${n + 1}`;
    const env = { ...baseEnv, LITMUSE_MUSE_BIN: surface.fakeHost ? fakeMuse : join(workRoot, 'no-muse-here'), ...mode.env };
    const assignments = Object.entries(env).map(([k, v]) => `${k}=${shq(v)}`).join(' ');
    const command = `env -i ${assignments} ${shq(process.execPath)} ${shq(join(ROOT, 'bin', 'litmuse.mjs'))} ${surface.args.map(shq).join(' ')}; echo "LITMUSE_QA_EXIT=$?"; sleep 30`;
    const base = `${surface.id}-${mode.id}`;
    const started = tmuxHud(['new-session', '-d', '-s', name, '-x', String(job.cols), '-y', String(HUD_ROWS), '-c', ws, command]);
    if (started.status !== 0) {
      captures.push({ surface: surface.id, mode: mode.id, verdict: 'BLOCKED', reason: `tmux could not start: ${oneLine(started.stderr ?? '')}`, png: null });
      console.log(`VERDICT ${label} BLOCKED ${captures.at(-1).reason}`);
      continue;
    }
    let shot = await waitFor(name, (p) => stripAnsi(p).includes(surface.fakeHost ? 'LitMuse' : 'LIT') || /LITMUSE_QA_EXIT=\d+/.test(stripAnsi(p)), 12_000);
    // The installer cards draw in steps: take the screen once it has been still for a moment.
    let still = shot;
    for (let k = 0; k < 12; k += 1) { await sleep(500); const now = paneIn(name); if (now === still && k >= 2) break; still = now; }
    shot = paneIn(name) || shot;
    saveText(join(out, `${base}.ansi`), shot);
    saveText(join(out, `${base}.txt`), stripAnsi(shot));
    let leftOnQ;
    if (surface.watch) {
      tmuxHud(['send-keys', '-t', exactPane(name), 'q']);
      const after = await waitFor(name, (p) => /LITMUSE_QA_EXIT=\d+/.test(stripAnsi(p)), 4_000);
      leftOnQ = /LITMUSE_QA_EXIT=0/.test(stripAnsi(after));
    }
    tmuxHud(['kill-session', '-t', exactSession(name)]);
    const judged = judgeCapture({ surface: surface.id, mode: mode.id, ansi: shot, below: job.below });
    const row = { surface: surface.id, mode: mode.id, ...judged, png: null, file: `${base}.ansi`, cols: job.cols, rows: HUD_ROWS, ...(leftOnQ === undefined ? {} : { leftOnQ }) };
    if (leftOnQ === false) { row.verdict = 'FAIL'; row.reason = `${row.reason}; --watch did not leave on q`; }
    captures.push(row);
  }

  // PNGs: each capture rendered from its ANSI in headless Chrome (mock keychain), then one labelled sheet.
  const chrome = chromePath();
  const font = fontFile();
  if (!chrome) {
    for (const row of captures) if (row.file) row.pngNote = 'BLOCKED no Chrome found (set LITMUSE_QA_CHROME)';
  } else {
    const rendered = [];
    for (const row of captures.filter((r) => r.file)) {
      const png = `${row.surface}-${row.mode}.png`;
      const ok = await renderPng({ chrome, font, work: workRoot, ansi: readText(join(out, row.file)), cols: row.cols, title: `${row.surface} · ${row.mode}`, out: join(out, png) });
      if (ok) { row.png = png; rendered.push(row); } else row.pngNote = 'the PNG could not be rendered';
    }
    if (rendered.length) await renderSheet({ chrome, font, work: workRoot, rows: rendered.map((r) => ({ ...r, ansi: readText(join(out, r.file)) })), out: join(out, 'sheet.png') });
  }
  for (const row of captures) console.log(`VERDICT ${row.surface}/${row.mode} ${row.verdict} ${oneLine(row.reason)}${row.pngNote ? ` (${row.pngNote})` : ''}`);
  saveText(join(out, 'captures.json'), `${JSON.stringify(captures.map(({ surface, mode, verdict, reason, png, ...rest }) => ({ surface, mode, verdict, reason, png, ...rest })), null, 2)}\n`);
  saveText(join(out, 'hud.json'), `${JSON.stringify({ product: PRODUCT, host: 'tmux', tmux: oneLine(version.stdout), marker: HUD_MARKER, cols: HUD_COLS, rows: HUD_ROWS, entries: captures.map((r) => ({ surface: r.surface, mode: r.mode, file: r.file ?? null, drew: drewOf(r), cols: r.cols, rows: r.rows })) }, null, 2)}\n`);
  return captures.every((r) => r.verdict === 'PASS') ? 0 : 1;
}

// --- PNG rendering: ANSI to HTML to headless Chrome -------------------------------------------------------------------

const PALETTE16 = ['#2b2039', '#ff5c8a', '#4fe0a5', '#ffcc66', '#7aa2ff', '#d18cff', '#5fe1ff', '#d9cfe6', '#6f5d86', '#ff86a8', '#82f3c6', '#ffe08a', '#a3c0ff', '#e3b0ff', '#93efff', '#ffffff'];
const hex2 = (n) => n.toString(16).padStart(2, '0');
const color256 = (n) => {
  if (n < 16) return PALETTE16[n];
  if (n < 232) { const i = n - 16; const lv = [0, 95, 135, 175, 215, 255]; return `#${hex2(lv[Math.floor(i / 36)])}${hex2(lv[Math.floor(i / 6) % 6])}${hex2(lv[i % 6])}`; }
  const v = 8 + (n - 232) * 10;
  return `#${hex2(v)}${hex2(v)}${hex2(v)}`;
};
const wide = (cp) => (cp >= 0x1100 && cp <= 0x115f) || (cp >= 0x2e80 && cp <= 0xa4cf) || (cp >= 0xac00 && cp <= 0xd7a3) || (cp >= 0xf900 && cp <= 0xfaff) || (cp >= 0xff00 && cp <= 0xff60) || (cp >= 0x1f300 && cp <= 0x1faff) || cp === 0x2728 || cp === 0x26a1;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** ANSI text to lines of styled cells (SGR, \r, \n, K and G; every other escape is dropped). */
export function ansiLines(source) {
  const lines = [[]];
  let style = {};
  let col = 0;
  const sgr = (params) => {
    const p = params === '' ? [0] : params.split(/[;:]/).map((v) => Number(v || 0));
    for (let i = 0; i < p.length; i += 1) {
      const c = p[i];
      if (c === 0) style = {};
      else if (c === 1) style = { ...style, bold: true };
      else if (c === 2) style = { ...style, dim: true };
      else if (c === 3) style = { ...style, italic: true };
      else if (c === 4) style = { ...style, underline: true };
      else if (c === 7) style = { ...style, inverse: true };
      else if (c === 22) style = { ...style, bold: false, dim: false };
      else if (c >= 30 && c <= 37) style = { ...style, fg: PALETTE16[c - 30] };
      else if (c >= 90 && c <= 97) style = { ...style, fg: PALETTE16[c - 90 + 8] };
      else if (c >= 40 && c <= 47) style = { ...style, bg: PALETTE16[c - 40] };
      else if (c >= 100 && c <= 107) style = { ...style, bg: PALETTE16[c - 100 + 8] };
      else if (c === 39) style = { ...style, fg: undefined };
      else if (c === 49) style = { ...style, bg: undefined };
      else if (c === 38 || c === 48) {
        let value;
        if (p[i + 1] === 5) { value = color256(p[i + 2] ?? 0); i += 2; } else if (p[i + 1] === 2) { value = `#${hex2(p[i + 2] ?? 0)}${hex2(p[i + 3] ?? 0)}${hex2(p[i + 4] ?? 0)}`; i += 4; }
        style = { ...style, [c === 38 ? 'fg' : 'bg']: value };
      }
    }
  };
  const text = String(source).replace(/\r\n/g, '\n');
  for (let i = 0; i < text.length;) {
    const ch = text[i];
    if (ch === '\u001b') {
      const m = /^\u001b\[([0-9;:?]*)([@-~])/.exec(text.slice(i));
      if (m) {
        if (m[2] === 'm') sgr(m[1]);
        else if (m[2] === 'K') lines.at(-1).length = Math.min(lines.at(-1).length, col);
        else if (m[2] === 'G') col = Math.max(0, Number(m[1] || 1) - 1);
        i += m[0].length;
      } else {
        const osc = /^\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)/.exec(text.slice(i));
        i += osc ? osc[0].length : 2;
      }
      continue;
    }
    if (ch === '\n') { lines.push([]); col = 0; i += 1; continue; }
    if (ch === '\r') { col = 0; i += 1; continue; }
    const cp = text.codePointAt(i);
    const glyph = String.fromCodePoint(cp);
    i += glyph.length;
    if (cp < 0x20) continue;
    const row = lines.at(-1);
    while (row.length < col) row.push({ ch: ' ', w: 1 });
    // A wide glyph takes two columns: its second column holds an empty cell, so a cell's index is its terminal column and a
    // later `ESC[nG` lands where the terminal put it.
    if (wide(cp)) {
      row.splice(col, 2, { ch: glyph, w: 2, ...style }, { ch: '', w: 0, ...style });
      col += 2;
    } else {
      row.splice(col, 1, { ch: glyph, w: 1, ...style });
      col += 1;
    }
  }
  while (lines.length > 1 && lines.at(-1).length === 0) lines.pop();
  return lines;
}

const FONT_PX = 14;
const LINE_PX = 20;
const CELL_PX = FONT_PX * 0.6;
const PAD = 16;
// Half and full blocks are drawn as boxes the height of the line, so the rows of the mark tile with no seam between them.
const BLOCK_DIRECTION = { '▀': 'to bottom', '▄': 'to top', '▌': 'to right', '▐': 'to left' };
// Every glyph outside ASCII gets a cell of its own, 1ch or 2ch wide, so a font that draws one of them wider or narrower
// cannot move what follows: the right edge of a row stays on its column. ASCII runs as text, merged per colour.
export const lineHtml = (cells) => {
  const out = [];
  let run = null;
  const flush = () => { if (run) { out.push(`<span${run.css ? ` style="${run.css}"` : ''}>${esc(run.text)}</span>`); run = null; } };
  for (const c of cells) {
    if (c.w === 0) continue;
    let fg = c.fg;
    let bg = c.bg;
    if (c.inverse) { const f = fg ?? '#e9e0f5'; fg = bg ?? '#1a1124'; bg = f; }
    if (c.ch === '█' || BLOCK_DIRECTION[c.ch]) {
      flush();
      const on = fg ?? '#e9e0f5';
      const back = bg ?? 'transparent';
      const fill = c.ch === '█' ? on : `linear-gradient(${BLOCK_DIRECTION[c.ch]},${on} 50%,${back} 50%)`;
      out.push(`<span style="display:inline-block;width:1ch;height:${LINE_PX}px;vertical-align:top;background:${fill}"></span>`);
      continue;
    }
    // a cell with a background is a box as tall as the line too: an inline background only covers the glyph's own height
    const boxed = c.w === 2 || c.ch.codePointAt(0) > 0x7e || Boolean(bg);
    const css = [fg && `color:${fg}`, bg && `background:${bg}`, c.bold && 'font-weight:700', c.dim && 'opacity:.6', c.italic && 'font-style:italic', c.underline && 'text-decoration:underline', boxed && `display:inline-block;width:${c.w}ch;height:${LINE_PX}px;vertical-align:top;text-align:center`].filter(Boolean).join(';');
    if (boxed) { flush(); out.push(`<span style="${css}">${esc(c.ch)}</span>`); continue; }
    if (run && run.css === css) run.text += c.ch;
    else { flush(); run = { css, text: c.ch }; }
  }
  flush();
  return `<div class="l">${out.join('') || ' '}</div>`;
};
const windowHtml = (lines, cols, title) => `<section class="w" style="width:${Math.ceil(cols * CELL_PX) + 2 * PAD}px"><div class="t">${esc(title)}</div><div class="b">${lines.map(lineHtml).join('')}</div></section>`;
const windowHeight = (lines) => 28 + lines.length * LINE_PX + 2 * PAD;
const pageHtml = (body, font) => `<!doctype html><html><head><meta charset="utf-8"><style>
${font ? `@font-face{font-family:QaMono;src:url("${pathToFileURL(font).href}")}` : ''}
html,body{margin:0;background:#120b1a}
body{padding:20px;display:flex;flex-wrap:wrap;gap:20px;align-items:flex-start}
.w{background:#1a1124;border:1px solid #3b2953;border-radius:8px;overflow:hidden;color:#e9e0f5}
.t{height:28px;line-height:28px;padding:0 12px;background:#231732;color:#a593bd;font:600 12px/28px QaMono,Menlo,monospace}
.b{padding:${PAD}px;font:${FONT_PX}px/${LINE_PX}px QaMono,Menlo,Monaco,monospace;font-variant-ligatures:none}
.l{white-space:pre;height:${LINE_PX}px}
.lab{color:#a593bd;font:600 13px Menlo,monospace;margin:0 0 6px 2px}
.cell{display:flex;flex-direction:column}
</style></head><body>${body}</body></html>`;

function chromePath() {
  const candidates = [process.env.LITMUSE_QA_CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].filter(Boolean);
  return candidates.find((p) => existsSync(p)) ?? null;
}

function fontFile() {
  const dir = process.env.LITMUSE_QA_FONT_DIR || join(homedir(), 'Library', 'Fonts');
  const file = join(dir, 'JetBrainsMonoNerdFontMono-Regular.ttf');
  return existsSync(file) ? file : null;
}

function runChrome(chrome, args) {
  return new Promise((done) => {
    const child = spawn(chrome, args, { detached: true, stdio: 'ignore' });
    registry.children.add(child.pid);
    const timer = setTimeout(() => { try { process.kill(-child.pid, 'SIGKILL'); } catch { /* gone */ } }, 60_000);
    const finish = (ok) => { clearTimeout(timer); registry.children.delete(child.pid); done(ok); };
    child.on('error', () => finish(false));
    child.on('close', (code) => finish(code === 0));
  });
}

async function shootHtml({ chrome, work, html, width, height, out }) {
  const page = join(work, `page-${process.pid}-${Math.random().toString(36).slice(2, 8)}.html`);
  writeFileSync(page, html);
  const profile = join(work, `chrome-${Math.random().toString(36).slice(2, 8)}`);
  const ok = await runChrome(chrome, ['--headless=new', '--disable-gpu', '--use-mock-keychain', '--password-store=basic', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
    '--hide-scrollbars', '--allow-file-access-from-files', '--force-device-scale-factor=2', `--window-size=${Math.ceil(width)},${Math.ceil(height)}`, `--screenshot=${out}`, pathToFileURL(page).href]);
  rmSync(profile, { recursive: true, force: true });
  return ok && existsSync(out);
}

function renderPng({ chrome, font, work, ansi, cols, title, out }) {
  const lines = ansiLines(ansi);
  const width = Math.ceil(cols * CELL_PX) + 2 * PAD + 42;
  return shootHtml({ chrome, work, html: pageHtml(windowHtml(lines, cols, title), font), width, height: windowHeight(lines) + 42, out });
}

function renderSheet({ chrome, font, work, rows, out }) {
  const items = rows.map((r) => ({ r, lines: ansiLines(r.ansi) }));
  const colWidth = (r) => Math.ceil(r.cols * CELL_PX) + 2 * PAD + 2;
  const body = items.map(({ r, lines }) => `<div class="cell"><div class="lab">${esc(`${r.surface} / ${r.mode} · ${r.verdict}`)}</div>${windowHtml(lines, r.cols, `${r.surface} · ${r.mode}`)}</div>`).join('');
  const width = 2 * Math.max(...items.map(({ r }) => colWidth(r))) + 60;
  let height = 40;
  for (let i = 0; i < items.length; i += 2) height += Math.max(...items.slice(i, i + 2).map(({ lines }) => windowHeight(lines) + 40)) + 20;
  return shootHtml({ chrome, work, html: pageHtml(body, font), width, height, out });
}

// --- cli -------------------------------------------------------------------------------------------------------------

const USAGE = `usage: node scripts/qa-muse-host.mjs --dry
       node scripts/qa-muse-host.mjs --live --out <dir> [--budget <n>] [--only <id>[,<id>]] [--work <dir>]
                                     [--route exec|tui] [--tui-args "<muse args>"] [--tui-quit "<command>"] [--no-foreign-context]
       node scripts/qa-muse-host.mjs --hud --out <dir> [--work <dir>]
       node scripts/qa-muse-host.mjs --rejudge <dir>
scenarios: ${SCENARIOS.map((s) => s.id).join(', ')}`;

class UsageError extends Error {}

export function parseArgs(argv) {
  const flags = { modes: [], mode: null, out: null, budget: DEFAULT_BUDGET, only: null, work: null, isolateState: true, route: 'exec', tuiArgs: [], tuiQuit: '/exit', rejudgeDir: null, noForeignContext: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const value = (allowDash = false) => { const v = argv[i + 1]; if (v === undefined || (!allowDash && v.startsWith('--'))) throw new UsageError(`${arg} needs a value`); i += 1; return v; };
    if (arg === '--dry' || arg === '--live' || arg === '--hud') flags.modes.push(arg.slice(2));
    else if (arg === '--out') flags.out = value();
    else if (arg === '--work') flags.work = value();
    else if (arg === '--budget') {
      const v = value();
      if (!/^[1-9]\d*$/.test(v)) throw new UsageError('--budget must be a positive whole number');
      flags.budget = Number(v);
    } else if (arg === '--only') flags.only = value().split(',').filter(Boolean);
    else if (arg === '--isolate-state') flags.isolateState = true;
    else if (arg === '--real-state') flags.isolateState = false;
    else if (arg === '--no-foreign-context') flags.noForeignContext = true;
    else if (arg === '--rejudge') { flags.modes.push('rejudge'); flags.rejudgeDir = value(); } else if (arg === '--route') {
      flags.route = value();
      if (flags.route !== 'exec' && flags.route !== 'tui') throw new UsageError('--route must be exec or tui');
    } else if (arg === '--tui-args') flags.tuiArgs = value(true).split(/\s+/).filter(Boolean);
    else if (arg === '--tui-quit') flags.tuiQuit = value(true);
    else throw new UsageError(`unknown option ${arg}`);
  }
  if (flags.modes.length !== 1) throw new UsageError('choose exactly one of --dry, --live, --hud, --rejudge <dir>');
  flags.mode = flags.modes[0];
  if (flags.mode !== 'dry' && flags.mode !== 'rejudge' && !flags.out) throw new UsageError(`--${flags.mode} needs --out <dir>`);
  if (flags.only) {
    const known = new Set(SCENARIOS.map((s) => s.id));
    const bad = flags.only.filter((id) => !known.has(id));
    if (bad.length || !flags.only.length) throw new UsageError(`unknown scenario ${bad.join(', ') || '(none given)'}`);
  }
  return flags;
}

export function dryReport() {
  return {
    product: PRODUCT,
    host: HOST,
    hostCommand: HOST_COMMAND,
    budget: DEFAULT_BUDGET,
    live: {
      usesRealHome: true,
      stateIsolatedByDefault: true,
      notes: [
        '--live starts the real muse as the signed-in account with the real HOME and uses model quota; no sign-in is typed for you.',
        'Muse writes its own session logs for these runs under the real data home (XDG_DATA_HOME/muse/sessions, by default ~/.local/share/muse/sessions); the script reads them and never deletes them, and saves only redacted excerpts.',
        '--trust-workspace (exec route) and a trust flag given with --tui-args may make Muse record trust for the temp workspace folders in its real config; the folders are deleted, the records may stay.',
        'LitMuse hook state (session records, stage records, liveness) goes to a state folder under the temp work folder (XDG_STATE_HOME); --real-state, which would write the real ~/.local/state/litmuse, is refused by --live.',
        'Everything the script writes itself goes under --out (redacted) or --work; a scenario passes only when the Muse session log holds an assistant message for the turn.',
        '--live refuses --real-state, and a --work folder that is not inside the system temp folder, before anything starts.',
        '--no-foreign-context adds muse exec\'s --no-foreign-personal-context, so ~/.claude and ~/.codex personal context is not loaded; Muse\'s own plugins and user skills stay, because its sign-in and the hook approvals live in the real HOME.',
        'The budget counts model turns: one per prompt sent. A scenario that needs more turns than are left ends NOT-RUN budget and starts no host. Run `--only bare-lit --budget 1` first to see whether the 402 is gone; a 402 ends every later scenario BLOCKED without a turn.',
      ],
    },
    hud: {
      command: 'node scripts/qa-muse-host.mjs --hud --out <dir>',
      note: 'every surface is drawn by the litmuse CLI in a private tmux server at 120x40 (no Muse, no model turn); Muse takes no plugin status line, footer or band, so there is nothing else to draw; the installer cards use the repo fake Muse in a throwaway home and are never answered',
      modes: HUD_MODES.map((m) => ({ id: m.id, cols: m.cols, depth: m.depth, env: Object.keys(m.env) })),
      surfaces: HUD_SURFACES.map((s) => ({ id: s.id, command: `litmuse ${s.args.join(' ')}`, needsHostTurn: s.hostTurn, needsHost: false, fakeHost: Boolean(s.fakeHost), below: s.below ?? null })),
    },
    routes: [
      { id: 'exec', default: true, hostCommand: HOST_COMMAND, note: 'one muse exec per prompt; a model turn the provider refuses (API error 402, billing) ends BLOCKED, with a note when the hooks had fired, and never PASSes' },
      { id: 'tui', default: false, hostCommand: TUI_COMMAND, note: 'the interactive muse in tmux at 120x40; reads the first screen before typing; a trust, approval, sign-in or permission prompt ends BLOCKED with no key sent' },
    ],
    scenarios: SCENARIOS.map((s) => ({
      id: s.id, kind: s.kind, turns: s.turns, command: s.command, cells: CELLS[s.id] ?? [],
      tuiCommand: `muse in tmux 120x40, cwd = the same temp workspace: ${s.steps.map((step) => `type "${step.prompt}" + Enter, wait for the screen to settle`).join('; then ')}; quit with --tui-quit`,
      proof: s.proof,
    })),
  };
}

async function main() {
  let flags;
  try { flags = parseArgs(process.argv.slice(2)); } catch (error) {
    if (!(error instanceof UsageError)) throw error;
    console.error(`qa-muse-host: ${error.message}\n${USAGE}`);
    return 2;
  }
  if (flags.mode === 'dry') { console.log(JSON.stringify(dryReport(), null, 2)); return 0; }
  try {
    if (flags.mode === 'rejudge') return await rejudge(flags);
    return flags.mode === 'live' ? await live(flags) : await hud(flags);
  } catch (error) {
    registry.reason = 'error';
    console.error(`qa-muse-host: ${error.message}`);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  main().then((code) => { process.exitCode = code; });
}
