// A5: a plan says who runs each row. `Orchestration: single lane` for a plan the main session runs alone; a plan that
// delegates or runs rows together carries the dependency matrix and a `## Orchestration` section with seven parts.
// `check-plan.mjs --check` enforces both; a plan written before the rule, with no delegation, still passes.
import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { checkPlan } from '../plugin/skills/lit-plan/scripts/check-plan.mjs';

const SCRIPT = fileURLToPath(new URL('../plugin/skills/lit-plan/scripts/check-plan.mjs', import.meta.url));
const SKILLS = fileURLToPath(new URL('../plugin/skills/', import.meta.url));

const ROW = (n, extra = '') => `- [ ] ${n}. Do part ${n}\n  What to do: change it${extra}\n  Files: src/${n}.mjs\n  References: none\n  Tests: test/${n}.test.mjs\n  Acceptance: passes\n  QA scenario: none: data only\n  Depends on: -\n  Commit: no\n`;
const MATRIX = (lines) => ['| Row | Needs first | Same lane as | Runs with | Who must act besides the model |', '| --- | --- | --- | --- | --- |', ...lines].join('\n');
const PARTS = {
  Executors: ['| Row | Executor | Why | Fallback |', '| --- | --- | --- | --- |', '| 1 | main session | owns the checkout | - |', '| 2 | litmuse/lit-executor | independent module | main session |'].join('\n'),
  Isolation: 'Row 2 works in its own worktree and scratch folder.',
  Concurrency: 'Two rows at once, queued per repository.',
  'Hand-back': 'Row 2 writes `.litmuse/evidence/p/task-2.md` and replies with that path.',
  Watchdog: '20 minutes of silence, one wake-up message, then the main session takes the row over.',
  'Courier rows': 'none',
  'Guard notes': 'No commit, push or environment dump in a lane; plain shell commands only.',
};
const ORCH = (parts = PARTS) => ['## Orchestration', ...Object.entries(parts).flatMap(([name, body]) => [`### ${name}`, body])].join('\n');
const PLAN = ({ execution = 'Orchestration: single lane', rows = [ROW(1), ROW(2)], orch = '' } = {}) => [
  '# P', '', 'Status: approved', '', '## TL;DR (for humans)', 'x', '## Scope', 'x', '## Bootstrap', 'x',
  '## Verification strategy', 'x', '## Execution strategy', execution, orch, '## Todos', ...rows,
  '## Final verification wave', '- [ ] F1. Audit', '## Commit strategy', 'x', '## Success criteria', 'x', '## DoneClaim', 'x', '',
].join('\n');
const DELEGATED = [ROW(1), ROW(2, '\n  TASK: implement part 2 in src/2.mjs; DELIVERABLE: the module; SCOPE: src/2.mjs; VERIFY: node --test test/2.test.mjs')];
const FULL = (over = {}) => PLAN({
  execution: MATRIX(['| 1 | - | main checkout | 2 | none |', '| 2 | - | worktree w2 | 1 | none |']),
  rows: DELEGATED, orch: ORCH(), ...over,
});
const problems = (text) => checkPlan(text).problems.join('\n');

test('A5 a plan from before the rule, with no delegation, still passes; so does a single-lane plan', () => {
  assert.equal(checkPlan(PLAN({ execution: 'Waves: one.' })).ok, true, problems(PLAN({ execution: 'Waves: one.' })));
  assert.equal(checkPlan(PLAN()).ok, true, problems(PLAN()));
});

test('A5 a delegating plan without the matrix or the section fails and names each', () => {
  const text = PLAN({ execution: 'Waves: one.', rows: DELEGATED });
  assert.equal(checkPlan(text).ok, false);
  assert.match(problems(text), /dependency matrix/);
  assert.match(problems(text), /## Orchestration/);
  const single = PLAN({ rows: DELEGATED });
  assert.match(problems(single), /single lane/, 'a single-lane line beside a delegated row is a contradiction');
});

test('A5 a full orchestration passes; a missing part fails and names it', () => {
  assert.equal(checkPlan(FULL()).ok, true, problems(FULL()));
  const { Watchdog, ...rest } = PARTS;
  const text = FULL({ orch: ORCH(rest) });
  assert.equal(checkPlan(text).ok, false);
  assert.match(problems(text), /### Watchdog/);
});

test('A5 rows that share a lane may not run together', () => {
  const text = FULL({ execution: MATRIX(['| 1 | - | main checkout | 2 | none |', '| 2 | - | main checkout | 1 | none |']) });
  assert.equal(checkPlan(text).ok, false);
  assert.match(problems(text), /rows 1 and 2 .*main checkout/);
});

test('A5 a delegated row needs a fallback, and an executor Muse lacks fails', () => {
  const noFallback = FULL({ orch: ORCH({ ...PARTS, Executors: PARTS.Executors.replace('| independent module | main session |', '| independent module | - |') }) });
  assert.match(problems(noFallback), /row 2 .*fallback/i);
  const lacking = FULL({ orch: ORCH({ ...PARTS, Executors: PARTS.Executors.replace('litmuse/lit-executor', 'Workflow fan-out') }) });
  assert.match(problems(lacking), /Workflow fan-out.*Muse/);
  const unknownAgent = FULL({ orch: ORCH({ ...PARTS, Executors: PARTS.Executors.replace('litmuse/lit-executor', 'litmuse/no-such-agent') }) });
  assert.match(problems(unknownAgent), /litmuse\/no-such-agent/);
  const user = FULL({ orch: ORCH({ ...PARTS, Executors: PARTS.Executors.replace('litmuse/lit-executor', 'the user') }) });
  assert.equal(checkPlan(user).ok, true, problems(user));
});

test('A5 a courier row needs its question, its answer file and what happens with no answer', () => {
  const table = (cells) => ['| Row | Question | Where to ask | Answer file | Meanwhile | If no answer |', '| --- | --- | --- | --- | --- | --- |', cells].join('\n');
  const good = FULL({ orch: ORCH({ ...PARTS, 'Courier rows': table('| 2 | Which port does the device use? | the lab tablet | .litmuse/evidence/p/port.txt | 1 | keep 8080 |') }) });
  assert.equal(checkPlan(good).ok, true, problems(good));
  const bad = FULL({ orch: ORCH({ ...PARTS, 'Courier rows': table('| 2 | Which port does the device use? | the lab tablet |  | 1 |  |') }) });
  assert.match(problems(bad), /courier row 2 .*answer file/i);
  assert.match(problems(bad), /courier row 2 .*if no answer/i);
});

test('A5 the CLI fails a delegating plan naming ## Orchestration and passes a single-lane plan', () => {
  const project = mkdtempSync(join(tmpdir(), 'litmuse-orch-'));
  mkdirSync(join(project, 'plans'));
  const run = (text) => {
    writeFileSync(join(project, 'plans', 'p.md'), text);
    return spawnSync(process.execPath, [SCRIPT, '--check', join(project, 'plans', 'p.md')], { cwd: project, encoding: 'utf8' });
  };
  const bad = run(PLAN({ execution: 'Waves: one.', rows: DELEGATED }));
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /## Orchestration/);
  assert.equal(run(PLAN()).status, 0);
});

test('A5 lit-plan, its template and review-work carry the orchestration rule', () => {
  const skill = readFileSync(join(SKILLS, 'lit-plan', 'SKILL.md'), 'utf8');
  for (const needle of ['Orchestration: single lane', '| Row | Needs first | Same lane as | Runs with | Who must act besides the model |', '### Executors', '### Courier rows', 'review-plan']) {
    assert.ok(skill.includes(needle), `lit-plan SKILL.md names ${needle}`);
  }
  const template = readFileSync(join(SKILLS, 'lit-plan', 'templates', 'plan.md'), 'utf8');
  assert.ok(template.includes('Orchestration: single lane'));
  assert.ok(template.includes('### Guard notes'));
  const review = readFileSync(join(SKILLS, 'review-work', 'SKILL.md'), 'utf8');
  assert.match(review, /orchestration/i);
  assert.ok(review.includes('review-plan'));
  const checklist = readFileSync(join(SKILLS, 'review-work', 'references', 'plan-review-checklist.md'), 'utf8');
  assert.match(checklist, /## Orchestration audit/);
  assert.match(checklist, /ITERATE/);
});
