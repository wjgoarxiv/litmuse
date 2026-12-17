import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync, readFileSync, existsSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sessionPath } from '../plugin/hooks/lib/common.mjs';
import { nextStepPath } from '../plugin/lib/rewind/next-step.mjs';

const HOOKS = join(dirname(fileURLToPath(import.meta.url)), '..', 'plugin', 'hooks');
const STATE_HOME = mkdtempSync(join(tmpdir(), 'litmuse-stop-state-'));
const ENV = { ...process.env, XDG_STATE_HOME: STATE_HOME };
delete ENV.LITMUSE_GOAL_HOLD;

function hook(name, payload, cwd, env = ENV) {
  const r = spawnSync(process.execPath, [join(HOOKS, `${name}.mjs`)], { input: JSON.stringify(payload), cwd, encoding: 'utf8', env });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

const workspace = () => mkdtempSync(join(tmpdir(), 'litmuse-stop-'));
let n = 0;
const stop = (ws, sid, extra = {}) => { n += 1; return hook('stop', { session_id: sid, turn_id: `t${n}`, cwd: ws, ...extra }, ws); };
const prompt = (ws, sid, text) => { n += 1; return hook('user-prompt-submit', { prompt: text, session_id: sid, turn_id: `p${n}`, cwd: ws }, ws); };

const PLAN = (status, rows) => `# Plan\n\nStatus: ${status}\n\n${rows}\n`;
const OPEN = '- [x] 1. Scaffold\n- [ ] 2. Wire the cache\n- [ ] 3. Docs\n- [ ] F1. Plan compliance\n';
function plan(ws, body, name = 'cache.md') {
  mkdirSync(join(ws, 'plans'), { recursive: true });
  writeFileSync(join(ws, 'plans', name), body);
}
function startWork(ws, sid) {
  plan(ws, PLAN('approved', OPEN));
  prompt(ws, sid, 'lit start plans/cache.md');
}

test('start-work: open rows hold the Stop and name the next row', () => {
  const ws = workspace();
  startWork(ws, 'w1');
  const r = stop(ws, 'w1');
  assert.equal(r.code, 2);
  assert.match(r.stderr, /start-work/);
  assert.match(r.stderr, /plans\/cache\.md/);
  assert.match(r.stderr, /3 open rows/);
  assert.match(r.stderr, /row 2/);
});

test('start-work: only F rows open still holds, naming F1', () => {
  const ws = workspace();
  plan(ws, PLAN('approved', '- [x] 1. Done\n- [ ] F1. Plan compliance\n- [ ] F2. Quality\n'));
  prompt(ws, 'w2', 'lit start plans/cache.md');
  const r = stop(ws, 'w2');
  assert.equal(r.code, 2);
  assert.match(r.stderr, /row F1/);
});

test('start-work: two nudges without a ticked row, then one inbox, then the turn ends', () => {
  const ws = workspace();
  startWork(ws, 'w3');
  for (let i = 0; i < 2; i += 1) assert.equal(stop(ws, 'w3').code, 2, `nudge ${i + 1}`);
  const inbox = stop(ws, 'w3');
  assert.equal(inbox.code, 2);
  assert.match(inbox.stderr, /WAITING-ON-USER:/);
  assert.equal(stop(ws, 'w3').code, 0, 'fourth stop ends the turn');
  assert.equal(stop(ws, 'w3').code, 0, 'stays quiet');
});

test('start-work: a ticked row resets the hold counter', () => {
  const ws = workspace();
  startWork(ws, 'w4');
  stop(ws, 'w4'); stop(ws, 'w4'); stop(ws, 'w4');
  plan(ws, PLAN('approved', '- [x] 1. Scaffold\n- [x] 2. Wire the cache\n- [ ] 3. Docs\n- [ ] F1. Plan compliance\n'));
  const r = stop(ws, 'w4');
  assert.equal(r.code, 2);
  assert.match(r.stderr, /2 open rows/);
});

test('start-work: no hold on an unapproved plan started without naming it', () => {
  for (const status of ['awaiting approval', 'assumptions unconfirmed']) {
    const ws = workspace();
    plan(ws, PLAN(status, OPEN));
    prompt(ws, 'w5', 'lit start');
    assert.equal(stop(ws, 'w5').code, 0, status);
  }
});

test('start-work: a fully ticked plan with no Done-when check closes itself once, then is quiet', () => {
  const ws = workspace();
  plan(ws, PLAN('approved', '- [x] 1. Done\n- [x] F1. Plan compliance\n'));
  prompt(ws, 'w6', 'lit start plans/cache.md');
  const r = stop(ws, 'w6');
  assert.equal(r.code, 2, 'the completion line is relayed through the model');
  assert.match(r.stderr, /plans\/cache\.md is complete: every row is ticked\./);
  assert.equal(stop(ws, 'w6').code, 0);
});

// --- A3 / B5 each planned skill is loaded or skipped, checked once at Stop ----------------------------------

const DECK_VIZ = '이 데이터를 예쁜 그래프와 피피티로 표현하고 싶어 lit';
const noCopies = () => ({ ...ENV, HOME: mkdtempSync(join(tmpdir(), 'litmuse-stop-home-')), XDG_CONFIG_HOME: mkdtempSync(join(tmpdir(), 'litmuse-stop-cfg-')) });
const at = (ws, sid, name, payload, env) => hook(name, { session_id: sid, cwd: ws, ...payload }, ws, env);
const readSkill = (ws, sid, id, env) => at(ws, sid, 'post-tool-use', { hook_event_name: 'PostToolUse', tool_name: 'read_skill', tool_input: { id } }, env);

test('A3 Stop blocks once naming each planned companion neither loaded nor skipped, then passes', () => {
  const ws = workspace();
  const env = noCopies();
  at(ws, 'k1', 'user-prompt-submit', { prompt: DECK_VIZ, turn_id: 'k1-t1' }, env);
  const r = at(ws, 'k1', 'stop', { turn_id: 'k1-t1' }, env);
  assert.equal(r.code, 2);
  assert.match(r.stderr, /lit-pptx/);
  assert.match(r.stderr, /lit-scientific-visualization/);
  assert.doesNotMatch(r.stderr, /lit-loop[,.;]/, 'the primary loads at activation and is not checked');
  assert.match(r.stderr, /SKIP <skill>: <reason>/);
  assert.equal(at(ws, 'k1', 'stop', { turn_id: 'k1-t1' }, env).code, 0, 'once, never a loop');
});

test('A3 a loaded or skipped companion passes; SKIP lines come from the reply text', () => {
  const ws = workspace();
  const env = noCopies();
  at(ws, 'k2', 'user-prompt-submit', { prompt: DECK_VIZ, turn_id: 'k2-t1' }, env);
  readSkill(ws, 'k2', 'plugin:litmuse:lit-pptx', env);
  const r = at(ws, 'k2', 'stop', { turn_id: 'k2-t1', last_assistant_message: 'Done.\nSKIP lit-scientific-visualization: the user asked for a deck only' }, env);
  assert.equal(r.code, 0, r.stderr);
});

test('A3 a turn that ends on a question passes and the plan carries to the answer', () => {
  const ws = workspace();
  const env = noCopies();
  at(ws, 'k3', 'user-prompt-submit', { prompt: DECK_VIZ, turn_id: 'k3-t1' }, env);
  assert.equal(at(ws, 'k3', 'stop', { turn_id: 'k3-t1', last_assistant_message: 'Which sheet holds the data?' }, env).code, 0);
  at(ws, 'k3', 'user-prompt-submit', { prompt: 'the second sheet', turn_id: 'k3-t2' }, env);
  const r = at(ws, 'k3', 'stop', { turn_id: 'k3-t2', last_assistant_message: 'Here is the deck.' }, env);
  assert.equal(r.code, 2);
  assert.match(r.stderr, /lit-pptx/);
});

test('B5 an installed copy counts only when that copy was loaded, not the stub', () => {
  const ws = workspace();
  const env = noCopies();
  mkdirSync(join(env.XDG_CONFIG_HOME, 'muse', 'skills', 'lit-pptx'), { recursive: true });
  writeFileSync(join(env.XDG_CONFIG_HOME, 'muse', 'skills', 'lit-pptx', 'SKILL.md'), '---\nname: lit-pptx\n---\n');
  at(ws, 'k4', 'user-prompt-submit', { prompt: DECK_VIZ, turn_id: 'k4-t1' }, env);
  readSkill(ws, 'k4', 'plugin:litmuse:lit-pptx', env);
  readSkill(ws, 'k4', 'plugin:litmuse:lit-scientific-visualization', env);
  const r = at(ws, 'k4', 'stop', { turn_id: 'k4-t1' }, env);
  assert.equal(r.code, 2);
  assert.match(r.stderr, /lit-pptx/);
  assert.doesNotMatch(r.stderr, /lit-scientific-visualization/, 'a stub load counts for a skill with no copy');
  const ws2 = workspace();
  at(ws2, 'k5', 'user-prompt-submit', { prompt: DECK_VIZ, turn_id: 'k5-t1' }, env);
  readSkill(ws2, 'k5', 'lit-pptx', env);
  readSkill(ws2, 'k5', 'plugin:litmuse:lit-scientific-visualization', env);
  assert.equal(at(ws2, 'k5', 'stop', { turn_id: 'k5-t1' }, env).code, 0);
});

test('B9 start-work: the closing line is one sentence; it names up to three set-aside steps, above three the count and the ledger', () => {
  for (const [count, sid] of [[2, 'w9a'], [5, 'w9b']]) {
    const ws = workspace();
    plan(ws, PLAN('approved', '- [ ] 1. Build\n'));
    prompt(ws, sid, 'lit start plans/cache.md');
    for (let i = 0; i < count; i += 1) hook('pre-tool-use', { tool_name: 'bash', tool_input: { command: `cat $Q${i}` }, session_id: sid, cwd: ws }, ws);
    plan(ws, PLAN('approved', '- [x] 1. Build\n'));
    const r = stop(ws, sid);
    const line = r.stderr.trim().split('\n').at(-1);
    assert.match(line, /^plans\/cache\.md is complete: every row is ticked/);
    assert.equal((line.match(/\. /g) ?? []).length, 0, 'one sentence');
    assert.ok(line.endsWith('.'));
    if (count === 2) assert.match(line, /, and 2 set-aside steps were not run \(`cat \$Q0`; `cat \$Q1`\)\.$/);
    else {
      assert.match(line, /, and 5 set-aside steps were not run \(listed in \.litmuse\/ledger\/w9b\.jsonl\)\.$/);
      assert.doesNotMatch(line, /cat \$Q/);
      assert.match(readFileSync(join(ws, '.litmuse', 'ledger', 'w9b.jsonl'), 'utf8'), /cat \$Q4/);
    }
  }
});

test('start-work: a ledger note does not end an autopilot run; the run drives on to its inbox', () => {
  const ws = workspace();
  startWork(ws, 'w7');
  mkdirSync(join(ws, '.litmuse', 'ledger'), { recursive: true });
  writeFileSync(join(ws, '.litmuse', 'ledger', 'w7.jsonl'), `${JSON.stringify({ kind: 'note', text: 'PAUSED at row 2: needs approval to install pytest' })}\n`);
  assert.equal(stop(ws, 'w7').code, 2);
});

test('start-work: a pause word in the last prompt releases the Stop', () => {
  const ws = workspace();
  startWork(ws, 'w8');
  assert.equal(stop(ws, 'w8', { prompt: '잠깐 멈춰, stop' }).code, 0);
});

test('non-work routes are never held on open plan rows', () => {
  const ws = workspace();
  plan(ws, PLAN('approved', OPEN));
  prompt(ws, 'n1', 'lit review');
  assert.equal(stop(ws, 'n1').code, 0);
  prompt(ws, 'n2', 'thanks');
  assert.equal(stop(ws, 'n2').code, 0);
});

test('fail-open on an unreadable plan', () => {
  const ws = workspace();
  startWork(ws, 'x1');
  mkdirSync(join(ws, 'plans', 'dir.md'));
  writeFileSync(join(ws, 'plans', 'cache.md'), Buffer.from([0xff, 0xfe, 0x00, 0x01]));
  assert.equal(stop(ws, 'x1').code, 0);
});

function goal(ws, slug, body) {
  mkdirSync(join(ws, '.litmuse', 'goals'), { recursive: true });
  writeFileSync(join(ws, '.litmuse', 'goals', `${slug}.json`), typeof body === 'string' ? body : JSON.stringify(body));
}
const GOAL = (sid, extra = {}) => ({
  objective: 'ship it', status: 'active', session_id: sid, updated: '2026-10-20T09:00:00Z',
  criteria: [{ id: 'c1', text: 'tests pass', status: 'pass' }, { id: 'c2', text: 'cli prints help', status: 'open' }],
  ...extra,
});

test('litgoal: an open criterion holds a lit-loop turn once per turn', () => {
  const ws = workspace();
  prompt(ws, 'g1', 'lit fix the bug');
  goal(ws, 'ship', GOAL('g1'));
  const first = hook('stop', { session_id: 'g1', turn_id: 'tg', cwd: ws }, ws);
  assert.equal(first.code, 2);
  assert.match(first.stderr, /\.litmuse\/goals\/ship\.json/);
  assert.match(first.stderr, /1\/2/);
  assert.match(first.stderr, /c2/);
  assert.match(first.stderr, /cli prints help/);
  assert.equal(hook('stop', { session_id: 'g1', turn_id: 'tg', cwd: ws }, ws).code, 0, 'once per turn');
  assert.equal(hook('stop', { session_id: 'g1', turn_id: 'tg2', cwd: ws }, ws).code, 2, 'next turn holds again');
});

test('litgoal: bounded by 3 holds while updated is unchanged', () => {
  const ws = workspace();
  prompt(ws, 'g2', 'lit fix the bug');
  goal(ws, 'ship', GOAL('g2'));
  for (let i = 0; i < 3; i += 1) assert.equal(stop(ws, 'g2').code, 2);
  assert.equal(stop(ws, 'g2').code, 0);
});

test('litgoal: no hold for done goals, other sessions, hold:false, the kill switch or all-pass criteria', () => {
  const ws = workspace();
  prompt(ws, 'g3', 'lit fix the bug');
  for (const body of [GOAL('g3', { status: 'done' }), GOAL('other'), GOAL('g3', { hold: false }),
    GOAL('g3', { criteria: [{ id: 'c1', text: 'a', status: 'pass' }] })]) {
    goal(ws, 'ship', body);
    assert.equal(stop(ws, 'g3').code, 0);
  }
  goal(ws, 'ship', GOAL('g3'));
  assert.equal(hook('stop', { session_id: 'g3', turn_id: 'k', cwd: ws }, ws, { ...ENV, LITMUSE_GOAL_HOLD: '0' }).code, 0);
});

test('litgoal: a corrupt record fails open; a non-work route is not held', () => {
  const ws = workspace();
  prompt(ws, 'g4', 'lit fix the bug');
  goal(ws, 'ship', '{not json');
  assert.equal(stop(ws, 'g4').code, 0);
  const ws2 = workspace();
  prompt(ws2, 'g5', 'lit review');
  goal(ws2, 'ship', GOAL('g5'));
  assert.equal(stop(ws2, 'g5').code, 0);
});

test('lit-plan gate is unchanged: held once, even with open plan rows and a goal', () => {
  const ws = workspace();
  prompt(ws, 'l1', 'lit plan a cache');
  goal(ws, 'ship', GOAL('l1'));
  const a = hook('stop', { session_id: 'l1', turn_id: 'tl', cwd: ws }, ws);
  assert.equal(a.code, 2);
  assert.match(a.stderr, /lit-plan gate/);
  assert.equal(hook('stop', { session_id: 'l1', turn_id: 'tl', cwd: ws }, ws).code, 0);
  assert.ok(sessionPath(ws, 'l1', ENV));
});

test('lit-plan: a saved plan arms `go` for this session for 2 hours', () => {
  const ws = workspace();
  prompt(ws, 'go1', 'lit plan a cache');
  plan(ws, PLAN('approved', OPEN));
  assert.equal(stop(ws, 'go1').code, 0, 'a written plan ends the planning turn');
  const record = nextStepPath(ws, 'go1');
  assert.deepEqual(JSON.parse(readFileSync(record, 'utf8')).target, { plan: 'plans/cache.md' });
  assert.match(prompt(ws, 'other', 'go').stdout, /LitMuse go: no plan is waiting/, 'another session gets nothing');
  const started = prompt(ws, 'go1', 'go');
  assert.match(started.stdout, /LIT IGNITED · start-work/);
  assert.match(started.stdout, /Plan: plans\/cache\.md/);
  assert.equal(existsSync(record), false, 'the record is spent');
});

test('lit-plan: a `go` 90 minutes after the plan still starts it', () => {
  const ws = workspace();
  prompt(ws, 'go4', 'lit plan a cache');
  plan(ws, PLAN('approved', OPEN));
  stop(ws, 'go4');
  const record = nextStepPath(ws, 'go4');
  const old = JSON.parse(readFileSync(record, 'utf8'));
  writeFileSync(record, JSON.stringify({ ...old, at: new Date(Date.now() - 90 * 60_000).toISOString() }));
  assert.match(prompt(ws, 'go4', 'go').stdout, /LIT IGNITED · start-work/);
});

test('lit-plan: a stale record or an odd plan name starts nothing', () => {
  const ws = workspace();
  prompt(ws, 'go2', 'lit plan a cache');
  plan(ws, PLAN('approved', OPEN));
  stop(ws, 'go2');
  const record = nextStepPath(ws, 'go2');
  const old = JSON.parse(readFileSync(record, 'utf8'));
  writeFileSync(record, JSON.stringify({ ...old, at: new Date(Date.now() - 121 * 60_000).toISOString() }));
  assert.match(prompt(ws, 'go2', 'go').stdout, /LitMuse go: no plan is waiting/, '121 minutes is too late');
  const ws2 = workspace();
  prompt(ws2, 'go3', 'lit plan a cache');
  plan(ws2, PLAN('approved', OPEN), 'my plan.md');
  stop(ws2, 'go3');
  assert.equal(existsSync(nextStepPath(ws2, 'go3')), false, 'a name outside plans/<slug>.md is never recorded');
});

test('lit-plan: the go record is never written through a linked .litmuse', () => {
  const ws = workspace();
  const elsewhere = workspace();
  symlinkSync(elsewhere, join(ws, '.litmuse'));
  prompt(ws, 'go4', 'lit plan a cache');
  plan(ws, PLAN('approved', OPEN));
  assert.equal(stop(ws, 'go4').code, 0);
  assert.equal(existsSync(join(elsewhere, 'adhd')), false);
});

// The Stop payload may not carry the prompt, so the prompt hook records a pause flag in the route state.
test('start-work: a lit prompt with a pause word releases the next Stop through the route state', () => {
  const ws = workspace();
  startWork(ws, 'w9');
  prompt(ws, 'w9', 'lit start plans/cache.md pause here please');
  assert.equal(stop(ws, 'w9').code, 0);
  prompt(ws, 'w9', 'lit start plans/cache.md go on');
  assert.equal(stop(ws, 'w9').code, 2);
});

test('the no-plan hold asks for the approval question, so obeying it meets no second hold', () => {
  const ws = workspace();
  prompt(ws, 'np1', 'lit plan a cache layer');
  const hold = stop(ws, 'np1').stderr;
  assert.match(hold, /no plan file yet/);
  assert.match(hold, /goal-propose\.mjs/);
  assert.doesNotMatch(hold, /point the user to \/start-work/);
});

// --- sibling cross-check (2026-12-16) ------------------------------------------------------------------------

test('a pause word releases the skill plan check and the owned-goal check for that turn only', () => {
  const ws = workspace();
  const env = noCopies();
  at(ws, 'pw1', 'user-prompt-submit', { prompt: DECK_VIZ, turn_id: 'pw1-t1' }, env);
  assert.equal(at(ws, 'pw1', 'stop', { turn_id: 'pw1-t1', last_assistant_message: 'Which sheet?' }, env).code, 0);
  for (const word of ['stop here', '잠깐 멈춰', 'pause']) {
    at(ws, 'pw1', 'user-prompt-submit', { prompt: word, turn_id: 'pw1-' + word }, env);
    const r = at(ws, 'pw1', 'stop', { turn_id: 'pw1-' + word, last_assistant_message: 'Stopped.' }, env);
    assert.equal(r.code, 0, word + ': ' + r.stderr);
  }
  at(ws, 'pw1', 'user-prompt-submit', { prompt: 'use the second sheet', turn_id: 'pw1-t3' }, env);
  assert.equal(at(ws, 'pw1', 'stop', { turn_id: 'pw1-t3', last_assistant_message: 'Done.' }, env).code, 2, 'the check is back');

  const g = workspace();
  plan(g, PLAN('approved', '- [x] 1. Done\n'));
  mkdirSync(join(g, '.litmuse', 'goal'), { recursive: true });
  writeFileSync(join(g, '.litmuse', 'goal', 'owner.json'), JSON.stringify({ version: 1, id: '0123abcd', plan: 'plans/cache.md', check: 'npm test', sessionId: 'pw2', closed: null }));
  prompt(g, 'pw2', 'lit review the cache');
  prompt(g, 'pw2', 'stop here');
  assert.equal(stop(g, 'pw2').code, 0);
  prompt(g, 'pw2', 'stop the timer when the tab closes');
  assert.match(stop(g, 'pw2').stderr, /LitMuse goal check/, 'a task that only starts with the word is no pause');
});

test('a planning turn that ends on a question is not asked for a plan file', () => {
  const ws = workspace();
  prompt(ws, 'pq1', 'lit plan a cache layer');
  assert.equal(stop(ws, 'pq1', { last_assistant_message: 'One thing first.\n\nShould the cache survive a restart?' }).code, 0);
  assert.match(stop(ws, 'pq1', { last_assistant_message: 'I looked around.' }).stderr, /no plan file yet/);
});

test('a yes answers the plan question only when a closing reply showed it', () => {
  const PROPOSE = join(HOOKS, '..', 'skills', 'lit-plan', 'scripts', 'goal-propose.mjs');
  const planned = (sid, reply) => {
    const ws = workspace();
    prompt(ws, sid, 'lit plan a cache');
    plan(ws, PLAN('awaiting approval', OPEN));
    spawnSync(process.execPath, [PROPOSE, 'plans/cache.md'], { cwd: ws, encoding: 'utf8', env: ENV });
    at(ws, sid, 'post-tool-use', { hook_event_name: 'PostToolUse', tool_name: 'bash', tool_input: { command: 'node ' + PROPOSE + ' plans/cache.md' } });
    stop(ws, sid, reply ? { last_assistant_message: reply } : {});
    return prompt(ws, sid, 'yes').stdout;
  };
  assert.doesNotMatch(planned('sh1', 'The plan is saved. Shall I also remove the old cache folder?'), /LIT IGNITED|Approval not recorded/);
  assert.match(planned('sh2', 'Saved.\n\nApprove plan and start work? (yes / no)'), /LIT IGNITED · start-work/);
  assert.match(planned('sh3', '계획을 저장했습니다. 승인할까요? yes / no'), /LIT IGNITED · start-work/);
  assert.match(planned('sh4', null), /LIT IGNITED · start-work/, 'a host that sends no reply text keeps the old reading');
});
