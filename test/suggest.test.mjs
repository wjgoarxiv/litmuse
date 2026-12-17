import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SUGGEST_RULES, firedRules, requestText } from '../plugin/hooks/lib/suggest.mjs';
import { NEAR_MISS_MAX, RECALL_MIN, readHeldout, sha256 } from '../scripts/routing-eval.mjs';

// Feature B: a prompt without `lit` gets a suggestion (fitting skills plus "none") or one compact catalog line, and
// a rule ships only when it clears the gate on the sealed held-out half of the routing fixture.
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FIX = join(ROOT, 'test', 'fixtures', 'routing-eval');
const STATE_HOME = mkdtempSync(join(tmpdir(), 'litmuse-suggest-state-'));
let n = 0;

function submit(text, extraEnv = {}) {
  const ws = realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-suggest-')));
  n += 1;
  const r = spawnSync(process.execPath, [join(ROOT, 'plugin', 'hooks', 'user-prompt-submit.mjs')], {
    input: JSON.stringify({ prompt: text, session_id: `s${n}`, turn_id: 't', cwd: ws }), cwd: ws, encoding: 'utf8',
    env: { ...process.env, XDG_STATE_HOME: STATE_HOME, ...extraEnv }, timeout: 30_000,
  });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout ? JSON.parse(r.stdout).hookSpecificOutput.additionalContext : '';
}

test('S-B-07 the held-out half is sealed: its bytes match heldout.sha256', () => {
  const pinned = readFileSync(join(FIX, 'heldout.sha256'), 'utf8').split(/\s+/)[0];
  assert.equal(sha256(readFileSync(join(FIX, 'heldout.json'))), pinned);
});

test('R10-6 S-B-07 the held-out half is scored once, outside npm test: the recorded score matches the sealed digest and every shipped rule passed', () => {
  const rec = JSON.parse(readFileSync(join(FIX, 'heldout-score.json'), 'utf8'));
  const pinned = readFileSync(join(FIX, 'heldout.sha256'), 'utf8').split(/\s+/)[0];
  assert.equal(rec.sha256, pinned, 'the record scores the sealed half');
  assert.equal(rec.shared_prompts, 0, 'dev and held-out share no prompt');
  assert.deepEqual(rec.rules.map((r) => r.id), SUGGEST_RULES.map((r) => r.id), 'exactly the shipped rules were scored');
  for (const r of rec.rules) {
    assert.ok(r.positives >= 5 && r.nearMisses >= 3, `${r.id} has too few cases to judge`);
    assert.ok(r.recall >= RECALL_MIN && r.nearMissFp <= NEAR_MISS_MAX && r.pass, `${r.id} recall ${r.recall} FP ${r.nearMissFp}`);
  }
});

test('R10-6 the dev loop never scores the held-out half', () => {
  assert.equal(JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).scripts['eval:routing'], 'node scripts/routing-eval.mjs dev');
  const src = readFileSync(new URL('./suggest.test.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /score\(/, 'no test scores a fixture half');
});

test('S-B-07 the eval refuses a tampered held-out file', () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-eval-')));
  mkdirSync(join(dir, 'fx'));
  copyFileSync(join(FIX, 'dev.json'), join(dir, 'fx', 'dev.json'));
  copyFileSync(join(FIX, 'heldout.sha256'), join(dir, 'fx', 'heldout.sha256'));
  writeFileSync(join(dir, 'fx', 'heldout.json'), `${readFileSync(join(FIX, 'heldout.json'), 'utf8')} `);
  assert.match(readHeldout(join(dir, 'fx')).error, /does not match heldout\.sha256/);
  assert.equal(readHeldout().error, undefined, 'the shipped half reads clean');
});

test('S-B-01 "plot this csv" gets a suggestion that names the skill, offers none, and loads nothing itself', () => {
  const ctx = submit('plot this csv', userCopies('lit-scientific-visualization'));
  assert.match(ctx, /LitMuse suggestion, not an instruction: this prompt may fit\n- lit-scientific-visualization: /);
  assert.match(ctx, /\n- none of these\n/);
  assert.match(ctx, /Decide yes or no for each from the request itself/);
});

test('S-B-02 a Korean request fires the same rule', () => {
  assert.match(submit('이 csv 파일 플롯 그려줘', userCopies('lit-scientific-visualization')), /- lit-scientific-visualization: /);
});

test('R04 a prompt with no fitting rule gets nothing added, not even a catalog line', () => {
  assert.equal(submit('thanks'), '');
  assert.equal(submit('hello there, how are you', userCopies('lit-docx')), '');
});

test('R05 without lit a core skill is never suggested; only an installed extra is', () => {
  for (const prompt of ['the build fails after the merge, debug why', 'review this pull request for bugs', 'squash these commits']) {
    assert.ok(firedRules(prompt).length, `${prompt} still fires its scored rule`);
    assert.equal(submit(prompt, userCopies()), '', prompt);
  }
  assert.match(submit('plot this csv', userCopies('lit-scientific-visualization')), /- lit-scientific-visualization: /);
});

test('P2B-6 a fired suggestion leaves one record in the session\'s stage file; a catalog line, a lit prompt and a slash prompt leave none', () => {
  const stageOf = (id) => {
    try { return JSON.parse(readFileSync(join(STATE_HOME, 'litmuse', 'stage', `${id}.json`), 'utf8')); } catch { return null; }
  };
  const ctx = submit('plot this csv', userCopies('lit-scientific-visualization'));
  assert.match(ctx, /LitMuse suggestion/);
  const rec = stageOf(`s${n}`);
  assert.deepEqual(rec?.suggested?.rules, ['lit-scientific-visualization']);
  assert.equal(typeof rec.suggested.at, 'number');
  assert.equal(rec.route, null, 'it is a record of a note, not a route');
  const latest = (() => { try { return JSON.parse(readFileSync(join(STATE_HOME, 'litmuse', 'stage', 'latest.json'), 'utf8')); } catch { return {}; } })();
  assert.ok(!Object.values(latest).some((v) => v.session === `s${n}`), 'a suggestion does not make this the session the card follows');
  for (const text of ['thanks', 'lit plot this csv', '/help plot this csv']) {
    submit(text);
    assert.equal(stageOf(`s${n}`)?.suggested, undefined, text);
  }
});

test('S-B-04 lit prompts and slash commands never get a suggestion', () => {
  assert.doesNotMatch(submit('lit plot this csv'), /LitMuse suggestion/);
  assert.doesNotMatch(submit('/help plot this csv'), /LitMuse suggestion|LitMuse skills/);
});

test('S-B-05 text inside fences, inline code and host notifications is not the request', () => {
  assert.deepEqual(firedRules('```\nplot results.csv\n```\nok'), []);
  assert.deepEqual(firedRules('<task-notification>review the diff</task-notification> thanks'), []);
  assert.equal(requestText('a `b` c').includes('b'), false);
});

test('B2 relayed teammate and session text is not the request: one helper strips it, and a relayed-only prompt gets no note', async () => {
  const { stripRelayed } = await import('../plugin/hooks/lib/suggest.mjs');
  assert.equal(stripRelayed('a <teammate-message id="1">review the diff</teammate-message> b').includes('review'), false);
  assert.equal(stripRelayed('<cross-session-message from="s">x</cross-session-message>').trim(), '');
  assert.equal(stripRelayed('<teammate-message>unclosed review the diff').trim(), '', 'an open block runs to the end');
});

test('R5 a tag in the user\'s own words is kept: case matters, and only agent and session blocks run to the end unclosed', async () => {
  const { stripRelayed } = await import('../plugin/hooks/lib/suggest.mjs');
  const own = 'lit add a <Notification /> badge to the header and wire the bell';
  assert.equal(stripRelayed(own), own);
  assert.equal(stripRelayed('lit render <notification> in the list'), 'lit render <notification> in the list');
  assert.equal(stripRelayed('lit fix <system-reminder> parsing'), 'lit fix <system-reminder> parsing');
  assert.equal(stripRelayed('lit x <notification>relayed</notification> y').includes('relayed'), false, 'a closed block is still stripped');
  assert.equal(stripRelayed('<TEAMMATE-MESSAGE>x</TEAMMATE-MESSAGE> lit go'), '<TEAMMATE-MESSAGE>x</TEAMMATE-MESSAGE> lit go', 'the host writes lower case');
  assert.equal(stripRelayed('a <cross-session-message from="s">open to the end').trim(), 'a');
  assert.deepEqual(firedRules('<cross-session-message from="s">review the diff please</cross-session-message>'), []);
  assert.deepEqual(firedRules('<teammate-message>review this pull request</teammate-message>'), []);
  assert.equal(submit('<teammate-message from="lane">review this pull request for bugs</teammate-message>'), '', 'no suggestion and no catalog line');
  assert.equal(submit('<cross-session-message from="other">what next?</cross-session-message>'), '');
  assert.match(submit('<teammate-message>x</teammate-message> plot this csv', userCopies('lit-scientific-visualization')), /lit-scientific-visualization/, 'the user\'s own words still count');
});

// --- N-MU1 a moved skill's installed user copy is the id the model loads -------------------------------------

function userCopies(...ids) {
  const config = realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-suggest-config-')));
  for (const id of ids) {
    mkdirSync(join(config, 'muse', 'skills', id), { recursive: true });
    writeFileSync(join(config, 'muse', 'skills', id, 'SKILL.md'), `---\nname: ${id}\ndescription: test copy\n---\n`);
  }
  return { XDG_CONFIG_HOME: config };
}

test('N-MU1 the suggestion names the installed copy of a moved skill, and offers no stub', () => {
  const prompt = 'plot this csv as a scatter chart with error bars';
  assert.deepEqual(firedRules(prompt), ['lit-scientific-visualization']);
  const withCopy = submit(prompt, userCopies('lit-scientific-visualization'));
  assert.match(withCopy, /read_skill `lit-scientific-visualization`/);
  assert.doesNotMatch(withCopy, /plugin:litmuse:lit-scientific-visualization/);
  assert.equal(submit(prompt, userCopies()), '', 'QUIET-NO-LIT S1: no copy, nothing left to offer, no line at all');
});

test('QUIET-NO-LIT S1 without lit only loadable skills are offered; with lit a moved skill is still named', () => {
  const none = userCopies();
  for (const prompt of ['plot this csv', 'draw an architecture diagram of the services', 'make a slide deck from these notes']) {
    assert.equal(submit(prompt, none), '', prompt);
  }
  assert.equal(submit('plot this csv, the build fails after the merge and I need to debug why', none), '', 'R05: the core debugging rule is not offered');
  assert.match(submit('lit plot this csv', none), /lit-scientific-visualization/, 'the lit path still names the moved skill');
});

test('S-B-06 knowledge questions and near misses do not fire', () => {
  assert.deepEqual(firedRules('what is a flowchart'), []);
  assert.deepEqual(firedRules('PR 리뷰가 뭐야'), []);
  assert.deepEqual(firedRules('chart a course through the backlog'), []);
});

test('S-B-08 every suggestion line stays inside its byte budget', () => {
  const ctx = submit('plot this csv and draw an architecture diagram', userCopies('lit-scientific-visualization', 'lit-diagram-drawer'));
  assert.ok(Buffer.byteLength(ctx) <= 900, `${Buffer.byteLength(ctx)} B`);
  for (const line of ctx.split('\n').filter((l) => l.startsWith('- '))) assert.ok(Buffer.byteLength(line) <= 160, line);
});


test('R4-L an absolute path is not a slash command; a real slash command still is', async () => {
  const { hasSlash } = await import('../plugin/hooks/lib/suggest.mjs');
  for (const p of ['plot /Users/me/data.csv as a chart', 'read /tmp/x.log', 'diff /a/b /c/d']) assert.equal(hasSlash(p), false, p);
  for (const p of ['/review-work now', 'please run /lit-plan', '/start-work']) assert.equal(hasSlash(p), true, p);
});
