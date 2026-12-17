// The goal question carries an answer guide under it, so a first-time user knows what to type and what each answer does.
// Muse shows no hook text: every surface here is a model-written reply, so the guide is Markdown the model renders.
import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GOAL_ANSWERS, GOAL_STATUS, answerGuide, buildLoopConsent } from '../plugin/hooks/lib/goal.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const PLUGIN = join(HERE, '..', 'plugin');
const PROPOSE = join(PLUGIN, 'skills', 'lit-plan', 'scripts', 'goal-propose.mjs');
const env = { ...process.env, XDG_STATE_HOME: mkdtempSync(join(tmpdir(), 'litmuse-guide-state-')) };

function project(planText) {
  const ws = mkdtempSync(join(tmpdir(), 'litmuse-guide-'));
  writeFileSync(join(ws, 'package.json'), JSON.stringify({ scripts: { test: 'node -e "process.exit(1)"' } }));
  if (planText) {
    mkdirSync(join(ws, 'plans'));
    writeFileSync(join(ws, 'plans', 'flag.md'), planText);
  }
  return ws;
}
const propose = (ws, ...args) => spawnSync(process.execPath, [PROPOSE, ...args], { cwd: ws, encoding: 'utf8', env }).stdout;
const rowsOf = (guide) => guide.split('\n').filter((line) => /^> \| \*\*`/u.test(line)).map((line) => /`(\w+)`/u.exec(line)[1]);

test('the question suffix and the guide rows come from one option list per question', () => {
  assert.deepEqual(Object.keys(GOAL_ANSWERS), ['plan', 'start', 'offer', 'loop']);
  assert.ok(GOAL_STATUS.askedOffer.endsWith(`(${GOAL_ANSWERS.offer.answers.map(([word]) => word).join(' / ')})`));
  assert.ok(GOAL_STATUS.asked('c').endsWith(`(${GOAL_ANSWERS.plan.answers.map(([word]) => word).join(' / ')})`));
  assert.ok(GOAL_STATUS.askedStart.endsWith(`(${GOAL_ANSWERS.start.answers.map(([word]) => word).join(' / ')})`));
  assert.ok(GOAL_STATUS.loopAsked('c').endsWith(`(${GOAL_ANSWERS.loop.answers.map(([word]) => word).join(' / ')})`));
  assert.deepEqual(rowsOf(answerGuide('plan', 'c')), ['yes', 'edit', 'no']);
  assert.deepEqual(rowsOf(answerGuide('start')), ['yes', 'no']);
  assert.deepEqual(rowsOf(answerGuide('loop', 'c')), ['yes', 'no']);
});

test('the plan guide is a Markdown block quote: title, the goal, one row per answer and the type-alone line', () => {
  const guide = answerGuide('plan', 'Every row in plans/flag.md is ticked and `npm test` exits 0 [lit:0123abcd]');
  assert.equal(guide, [
    '> **▶ Answer: approve plan · start work · set goal**',
    '>',
    '> Goal: ``/goal Every row in plans/flag.md is ticked and `npm test` exits 0 [lit:0123abcd]``',
    '>',
    '> | Type | What happens |',
    '> |---|---|',
    '> | **`yes`** | Starts the work now and sets this goal |',
    "> | **`edit`** | Change the plan or the goal's check first, then you are asked again |",
    '> | **`no`** | Nothing starts and no goal is set |',
    '>',
    '> Type the word alone.',
  ].join('\n'));
  const start = answerGuide('start');
  assert.doesNotMatch(start, /Goal:/, 'a start-only question names no goal');
  assert.match(start, /^> \*\*▶ Answer: approve plan · start work\*\*$/mu);
  assert.match(start, /^> \| \*\*`yes`\*\* \| Starts the work now, with no goal \|$/mu);
  assert.match(answerGuide('loop', 'c'), /^> \*\*▶ Answer: set goal for this lit-loop\*\*$/mu);
});

test('goal-propose prints the unchanged question line, then the guide for the model to render under it', () => {
  const ws = project('# Flag\n\ngoal: native\n\n## Done when\n\n- check: `npm test`\n\n## Tasks\n\n- [ ] 1. Add the flag\n');
  const [first, blank, ...rest] = propose(ws, 'plans/flag.md').split('\n');
  assert.match(first, /^Approve plan, start work and set goal: \/goal Every row in plans\/flag\.md is ticked and `npm test` exits 0, or the latest reply starts with WAITING-ON-USER:, or after 30 turns \[lit:[0-9a-f]{8}\]\? \(yes \/ edit \/ no\)$/u);
  assert.equal(blank, '');
  assert.equal(rest.join('\n'), `${answerGuide('plan', first.slice(first.indexOf('/goal ') + 6, -'? (yes / edit / no)'.length))}\n`);
  const bare = project('# x\n- [ ] 1. a\n');
  assert.equal(propose(bare, 'plans/flag.md'), `Approve plan and start work? (yes / no)\nNo goal set: the plan has no \`## Done when\` block\n\n${answerGuide('start')}\n`);
  assert.equal(propose(bare, 'plans/missing.md'), 'No goal set: plans/missing.md cannot be read\n', 'no question, no guide');
});

const OFFER_PLAN = '# Flag\n\n## Done when\n\n- check: `npm test`\n\n## Tasks\n\n- [ ] 1. Add the flag\n';
const answersOf = (guide) => guide.split('\n').filter((line) => /^> \| \*\*`/u.test(line)).map((line) => /`([^`]+)`/u.exec(line)[1]);

test('a plan with a failing Done-when check and no goal: native line offers yes goal as a second answer', () => {
  const ws = project(OFFER_PLAN);
  const [first, second, blank, ...rest] = propose(ws, 'plans/flag.md').split('\n');
  assert.equal(first, 'Approve plan and start work? (yes / yes goal / no)');
  assert.match(second, /^Goal on yes goal: \/goal Every row in plans\/flag\.md is ticked and `npm test` exits 0, or the latest reply starts with WAITING-ON-USER:, or after 30 turns \[lit:[0-9a-f]{8}\]$/u);
  assert.equal(blank, '');
  const guide = rest.join('\n');
  assert.deepEqual(answersOf(guide), ['yes', 'yes goal', 'no']);
  assert.match(guide, /^> \| \*\*`yes`\*\* \| Starts the work now, with no goal \|$/mu);
  assert.match(guide, /^> \| \*\*`yes goal`\*\* \| Starts the work now and sets this goal \|$/mu);
  assert.match(guide, /^> \| \*\*`no`\*\* \| Nothing starts and no goal is set \|$/mu);
  assert.ok(guide.includes(`> Goal: \`\`/goal ${second.slice('Goal on yes goal: /goal '.length)}\`\``), 'the guide names the offered goal');
});

test('no offer when the check is refused, already true, or the plan says goal: never: the question stays (yes / no)', () => {
  const refused = project(OFFER_PLAN.replace('`npm test`', '`rm -rf build`'));
  const [line, why] = propose(refused, 'plans/flag.md').split('\n');
  assert.equal(line, 'Approve plan and start work? (yes / no)');
  assert.match(why, /^No goal set: .*not an allowlisted test command/u);
  const passing = project(OFFER_PLAN.replace('- [ ]', '- [x]'));
  writeFileSync(join(passing, 'package.json'), JSON.stringify({ scripts: { test: 'node -e "process.exit(0)"' } }));
  const [passLine, passWhy] = propose(passing, 'plans/flag.md').split('\n');
  assert.equal(passLine, 'Approve plan and start work? (yes / no)');
  assert.match(passWhy, /^No goal set: the goal is already true/u);
  const never = project(`goal: never\n\n${OFFER_PLAN}`);
  assert.equal(propose(never, 'plans/flag.md').split('\n').slice(0, 2).join('\n'), 'Approve plan and start work? (yes / no)\nNo goal set: this plan is marked goal: never');
});

test('the lit-loop question carries its guide on both routes: hook context and goal-propose --loop', () => {
  const offer = buildLoopConsent({ cwd: '.', check: 'npm test', objective: 'fix it', falsifyNow: false });
  assert.equal(offer.guide, answerGuide('loop', offer.consent.condition));
  assert.equal(buildLoopConsent({ cwd: '.', check: 'rm -rf x', objective: 'o', falsifyNow: false }).guide, undefined);
  const ws = project();
  const r = spawnSync(process.execPath, [join(PLUGIN, 'hooks', 'user-prompt-submit.mjs')], {
    input: JSON.stringify({ cwd: ws, hook_event_name: 'UserPromptSubmit', prompt: 'lit loop fix the parser', session_id: 'G1', turn_id: 't' }), cwd: ws, encoding: 'utf8', env,
  });
  const ctx = JSON.parse(r.stdout).hookSpecificOutput.additionalContext;
  assert.match(ctx, /goal-propose\.mjs --loop --check "npm test" 'fix the parser'` once/u);
  assert.match(ctx, /descriptions in the user's language/u);
  mkdirSync(join(ws, 'scripts'));
  writeFileSync(join(ws, 'scripts', 'red.mjs'), 'process.exit(1);\n');
  const printed = propose(ws, '--loop', '--check', 'node scripts/red.mjs', 'fix', 'it');
  assert.match(printed, /^Set goal for this lit-loop: [^\n]+\? \(yes \/ no\)\n\n> \*\*▶ Answer: set goal for this lit-loop\*\*\n[\s\S]*> Type the word alone\.\n$/u);
});

test('the skills tell the model to render the guide under the question with the answer words in English', () => {
  for (const id of ['lit-plan', 'lit-loop']) {
    const body = readFileSync(join(PLUGIN, 'skills', id, 'SKILL.md'), 'utf8');
    assert.match(body, /answer guide/u, id);
    assert.match(body, /user's language/u, id);
  }
});

test('the approval dry run gives a check no more time than the Stop check that closes the run, and that fits the hook timeout', () => {
  const goal = readFileSync(join(PLUGIN, 'hooks', 'lib', 'goal.mjs'), 'utf8');
  const cap = Number(/FALSIFY_TIMEOUT_MS = ([\d_]+);/u.exec(goal)[1].replaceAll('_', ''));
  assert.match(readFileSync(join(PLUGIN, 'hooks', 'lib', 'autopilot.mjs'), 'utf8'), /const DONE_CHECK_MS = FALSIFY_TIMEOUT_MS;/u);
  const manifest = readFileSync(join(PLUGIN, '.muse-plugin', 'plugin.json'), 'utf8');
  assert.ok(manifest.includes('100'), 'the Stop timeout is 100 s');
  assert.ok(cap < 100_000, String(cap));
});
