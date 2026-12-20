import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PLUGIN_DIR } from '../lib/bundle.mjs';
import { estimate, readLaunchAnswer } from '../plugin/skills/ultra-brainstorm/scripts/estimate.mjs';
import { spawnSync } from 'node:child_process';
import { detectRoute } from '../plugin/hooks/lib/routes.mjs';

const SKILL = readFileSync(join(PLUGIN_DIR, 'skills', 'ultra-brainstorm', 'SKILL.md'), 'utf8');

test('the estimator gives a measured range per count and refuses counts outside 10-900', () => {
  // Calibrated on Muse 1.4.23: every child's first model call carries ~33k tokens of host system and tool prompt, and a
  // Workflow child makes at least two calls (its answer, then submit_result).
  const e = estimate(100);
  assert.equal(e.line, '100 idea agents (effort minimal) + 4 reducers (effort low) + 1 judge (session effort) ≈ 3.8M–9.2M tokens');
  assert.deepEqual([e.low, e.high], [3_800_000, 9_230_000]);
  assert.ok(estimate(300).low > 3 * 3_500_000, 'scales with the agent count');
  assert.match(estimate(10).line, /≈ 0\.5M–1\.2M tokens$/u);
  assert.equal(estimate(9), null);
  assert.equal(estimate(901), null);
});

test('lit ultra and ultra-brainstorm route to the skill', () => {
  assert.equal(detectRoute('lit ultra names for a note tool').route, 'ultra-brainstorm');
  assert.equal(detectRoute('ultra-brainstorm names for a note tool').route, 'ultra-brainstorm');
});

test('a plain no to the launch question ends the skill at once; silence launches nothing', () => {
  assert.match(SKILL, /A plain `no` \(also `stop`, `cancel`, `아니`, `아니요`\), or a reply that opens with a refusal and names a number[^]*ends the skill at once with the reply "Nothing launched\." and no second question\./u);
  assert.match(SKILL, /Silence, "sure", "ok" or anything else is no answer: ask once more/u);
});

test('the launch answer is read the same whether typed or returned as the picked option label', () => {
  // request_user_input hands back the option label verbatim; a host may also add its own "(Recommended)" tag.
  for (const [answer, agents] of [['100', 100], ['100 (recommended minimum)', 100], ['(Recommended) 100 (recommended minimum)', 100], ['300명 (Recommended)', 300], ['300', 300], ['  250 agents ', 250], ['1,000', null]]) {
    const got = readLaunchAnswer(answer);
    if (agents === null) assert.equal(got.kind, 'too-many', answer);
    else assert.deepEqual(got, { kind: 'go', agents }, answer);
  }
  for (const answer of ['100 or 300?', '100-300', 'sure', 'ok', '', '9']) assert.equal(readLaunchAnswer(answer).kind, 'ask-again', answer);
  for (const answer of ['no', 'No.', 'stop', 'cancel', '아니', '아니요']) assert.equal(readLaunchAnswer(answer).kind, 'stop', answer);
  const script = join(PLUGIN_DIR, 'skills', 'ultra-brainstorm', 'scripts', 'estimate.mjs');
  const cli = spawnSync(process.execPath, [script, '--answer'], { input: '(Recommended) 100 (recommended minimum)\n', encoding: 'utf8' });
  assert.equal(cli.status, 0, cli.stderr);
  assert.deepEqual(JSON.parse(cli.stdout), { kind: 'go', agents: 100 });
  assert.match(SKILL, /estimate\.mjs --answer/u, 'the skill reads the answer through the script');
});

// Launching spends money, so only a bare count or an offered option's label launches. A number inside a sentence never does.
test('the launch answer is a bare count or an offered label: a refusal that names a number stops, anything else asks again', () => {
  for (const [answer, agents] of [['100.', 100], ['40 agents', 40], ['100명', 100], ['300 (recommended)', 300], ['  (Recommended) 100 (recommended minimum)  ', 100], ['300명 (Recommended)', 300], ['250 agent', 250], ['100개', 100]]) {
    assert.deepEqual(readLaunchAnswer(answer), { kind: 'go', agents }, answer);
  }
  assert.equal(readLaunchAnswer('1,000').kind, 'too-many');
  for (const answer of ['No, not 100 agents', 'no 100', "don't launch 100", 'cancel the 100', '아니요, 100명은 싫어요', '100명 하지 마', '취소해 100', 'NO, NOT 100', 'no problem, 100', 'No idea, 100?', 'nope 300', 'never 100']) {
    assert.equal(readLaunchAnswer(answer).kind, 'stop', answer);
  }
  for (const answer of ['100 is too many', '100명은 너무 많아', 'maybe 40', 'why 100', '100 or 300?', 'not sure', '-100', '1.5', '100%', '100k', '', '   ', 'Launch 100', 'yes, 100', 'sure, 100', 'about 100', '1,00', '1,,000', '100 100 agents', '100 (do not)']) {
    const kind = readLaunchAnswer(answer).kind;
    assert.ok(kind === 'ask-again' || kind === 'stop', `${JSON.stringify(answer)} must not launch (got ${kind})`);
  }
  for (const answer of ['100 is too many', '100명은 너무 많아', 'maybe 40', 'why 100', 'not sure', '-100', '1.5', '100%', '100k', '']) assert.equal(readLaunchAnswer(answer).kind, 'ask-again', answer);
  const sentence = spawnSync(process.execPath, [join(PLUGIN_DIR, 'skills', 'ultra-brainstorm', 'scripts', 'estimate.mjs'), '--answer'], { input: 'No, not 100 agents\n', encoding: 'utf8' });
  assert.deepEqual(JSON.parse(sentence.stdout), { kind: 'stop' }, 'the stdin route agrees');
  assert.match(SKILL, /A reply launches only when the whole reply is a count or an offered option's label/u);
});

test('the reply reaches the parser only as heredoc data: shell syntax in it never runs, and the argument form is refused', () => {
  const script = join(PLUGIN_DIR, 'skills', 'ultra-brainstorm', 'scripts', 'estimate.mjs');
  const dir = mkdtempSync(join(tmpdir(), 'litmuse-reply-'));
  const reply = '$(touch made-by-subst) `touch made-by-backtick` 100';
  const shell = spawnSync('/bin/sh', ['-c', `node "${script}" --answer <<'LIT_REPLY_END_9Q7'\n${reply}\nLIT_REPLY_END_9Q7\n`], { cwd: dir, encoding: 'utf8' });
  assert.equal(shell.status, 0, shell.stderr);
  assert.deepEqual(JSON.parse(shell.stdout), { kind: 'ask-again' }, 'a count inside other words launches nothing');
  assert.deepEqual(readdirSync(dir), [], 'nothing in the reply ran');
  for (const extra of [['--answer', '100'], ['--answer', '$(touch x)'], ['--reply']]) {
    const r = spawnSync(process.execPath, [script, ...extra], { input: '100\n', encoding: 'utf8' });
    assert.notEqual(r.status, 0, extra.join(' '));
    assert.equal(r.stdout, '');
  }
  assert.ok(SKILL.includes("<<'LIT_REPLY_END_9Q7'"), 'the skill names the fixed delimiter');
  assert.match(SKILL, /If any line of the reply equals `LIT_REPLY_END_9Q7`, do not run the command: treat the reply as `ask-again`\./u);
});
