// `lit now` and the plain questions behind it ("현재 상황은?", "What should I do now?"). Every phrase goes through the
// real prompt hook, because a matcher that is right on its own can still be shadowed there. The question may change
// nothing: no run, no route, no waiting approval, and it is no reason for the Stop hook to ask for old work.
import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isStatusQuestion, statusRoute } from '../plugin/hooks/lib/status-question.mjs';
import { proposeGoal } from '../plugin/skills/lit-plan/scripts/goal-propose.mjs';
import { buildLoopConsent, readGoalRecord, writeGoalRecord } from '../plugin/hooks/lib/goal.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PLUGIN = join(ROOT, 'plugin');
const ANSWER = join(PLUGIN, 'context', 'lit-now.md');
const PHRASES = JSON.parse(readFileSync(join(ROOT, 'test', 'fixtures', 'now-phrases.json'), 'utf8'));
const TEMP = realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-now-')));
process.on('exit', () => rmSync(TEMP, { recursive: true, force: true, maxRetries: 3 }));
const STATE = join(TEMP, 'state');
const STORE = join(TEMP, 'sessions');
const INSTALLED = '/Users/someone/.local/share/muse/plugins/cache/litmuse/litmuse/99.99.99';
const HERE = /where this session stands/;
const CARD = /rewind\.mjs" --lang/;
const PLAN = '# P\n\n## Todos\n\n- [ ] 1. Make the test pass\n\n## Done when\n\ncheck: `npm test`\n';

let count = 0;
const session = () => `01a2ab82-${(count += 1).toString(16).padStart(4, '0')}-7f81-966d-45aeab41b7dc`;
function project() {
  const ws = mkdtempSync(join(TEMP, 'ws-'));
  mkdirSync(join(ws, '.git'));
  mkdirSync(join(ws, 'plans'));
  writeFileSync(join(ws, 'package.json'), JSON.stringify({ scripts: { test: 'node -e "process.exit(1)"' } }));
  writeFileSync(join(ws, 'plans', 'p.md'), PLAN);
  return ws;
}
function hook(name, payload, ws, extra = {}) {
  const r = spawnSync(process.execPath, [join(PLUGIN, 'hooks', `${name}.mjs`)], {
    input: JSON.stringify({ cwd: ws, ...payload }), cwd: ws, encoding: 'utf8',
    env: { ...process.env, XDG_STATE_HOME: STATE, LITMUSE_SESSION_STORE: STORE, ...extra },
  });
  const context = r.stdout.trim() ? JSON.parse(r.stdout).hookSpecificOutput?.additionalContext ?? '' : '';
  return { code: r.status, stderr: r.stderr, context };
}
let turns = 0;
const ask = (ws, prompt, sid, turn = `t${(turns += 1)}`) => hook('user-prompt-submit', { hook_event_name: 'UserPromptSubmit', prompt, session_id: sid, turn_id: turn }, ws).context;
const stop = (ws, sid, turn, reply = 'It stands here. Nothing for you to do.') => hook('stop', { hook_event_name: 'Stop', session_id: sid, turn_id: turn, last_assistant_message: reply }, ws);

// Muse's own session log, in the shapes 1.5.5 writes.
const typed = (prompt) => [
  { payload_type: 'runtime.user_intent.accepted', payload: { refill_blocks: [{ kind: 'text', text: prompt }] } },
  { payload_type: 'runtime.session', payload: { kind: 'run', event: { kind: 'started', prompt } } },
];
const slash = (prompt) => [
  { payload_type: 'command.invoked', payload: { kind: 'command_invoked', record: { command: 'custom' } } },
  { payload_type: 'runtime.session', payload: { kind: 'run', event: { kind: 'started', prompt } } },
];
const builtin = (command) => [{ payload_type: 'command.invoked', payload: { kind: 'command_invoked', record: { command } } }];
const compaction = [{ payload_type: 'runtime.session', payload: { kind: 'run', event: { kind: 'context_compaction_installed' } } }];
const OPENED = [{ payload_type: 'session.started', payload: { kind: 'session_started', previous_session_stream: null } }];
function logged(records, { raw = '' } = {}) {
  const sid = session();
  const day = new Date(Number.parseInt(sid.slice(0, 8) + sid.slice(9, 13), 16)).toISOString().slice(0, 10).split('-');
  const dir = join(STORE, ...day, sid);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'session.jsonl'), records.flat().map((r) => `${JSON.stringify(r)}\n`).join('') + raw);
  return sid;
}
const worked = () => logged([OPENED, typed('fix the login')]);
const fresh = () => logged([OPENED]);

const walk = (dir) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }) : []).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]));
// Every record of the project and of LitMuse, except the question's own mark.
const snapshot = (ws) => Object.fromEntries([...walk(ws), ...walk(STATE)].filter((f) => !f.endsWith('.status-turn')).sort().map((f) => [relative(TEMP, f), readFileSync(f, 'utf8')]));
const typical = (text) => Buffer.byteLength(text.replaceAll(PLUGIN, INSTALLED));

test('a plain question gets a short note with no banner, for every phrase of the family list', () => {
  const ws = project();
  const sid = worked();
  for (const prompt of PHRASES.plain_fires) {
    const context = ask(ws, prompt, sid);
    assert.match(context, HERE, prompt);
    assert.doesNotMatch(context, /LIT IGNITED|read_skill|SKILL\.md/, prompt);
    assert.ok(context.includes(ANSWER), 'names the answer file by its installed path');
    assert.ok(typical(context) < 700, `${typical(context)} bytes`);
  }
});

test('any other prompt gets nothing from it, and a prompt it does not know costs nothing', () => {
  const ws = project();
  for (const prompt of PHRASES.plain_stays_silent) {
    const context = ask(ws, prompt, worked());
    assert.doesNotMatch(context, HERE, prompt);
    assert.doesNotMatch(context, /has done nothing yet/, prompt);
  }
  assert.equal(ask(project(), 'HTTP status 500 이 나와요', worked()), '');
});

test('the whole prompt is read: quoted, fenced, relayed or longer text is silent', () => {
  for (const prompt of ['"현재 상황은?"', '> 현재 상황은?', '```\n현재 상황은?\n```', '내가 뭐하면 돼? `npm test`',
    '<task-notification>현재 상황은?</task-notification>', '<system-reminder>ETA?</system-reminder>',
    '기다려', '기다리면 돼', '지금은', '해야 할 일', 'wait', '알려줘', '한글로', 'ELI5', '', '???', '지금', '이제 나는?',
    '현재 상황은? 그리고 README 고쳐줘', 'etage', 'status codes', 'progress bar', '다음 단계는 배포야', '할 일 정리해줘', '현재 상황 '.repeat(60)]) {
    assert.equal(isStatusQuestion(prompt), false, JSON.stringify(prompt));
  }
  assert.equal(isStatusQuestion(undefined), false);
  const ws = project();
  assert.equal(ask(ws, '<system-reminder>ETA?</system-reminder>', worked()), '');
});

test('close variants outside the list fire too, and a long repetitive prompt stays quick', () => {
  for (const prompt of ['지금 상황이 어때?', '이제 내가 뭘 해야 돼?', '제가 뭘 하면 될까요?', '언제쯤 끝나요?', '얼마나 더 걸려?', '남은 일은 뭐야?', '진행률은?',
    '이제 뭐해야 하는 지 알려줄래?', '현재 상황 정리해줘', '할 일 알려줘', 'what do I need to do now?', 'how much longer?', 'Where are we now?', 'What’s left?', 'should I wait?']) {
    assert.equal(isStatusQuestion(prompt), true, prompt);
  }
  const from = performance.now();
  isStatusQuestion('지금 내가 '.repeat(25));
  isStatusQuestion(`${'지금 내가 '.repeat(5000)}x`);
  assert.ok(performance.now() - from < 200);
});

test('lit now carries the banner once and the answer text; more words after it are an ordinary lit task', () => {
  const ws = project();
  const sid = worked();
  const answer = readFileSync(ANSWER, 'utf8').trim();
  for (const prompt of [...PHRASES.route_fires, '/lit-now', '/lit-now in English', '/litmuse:lit-now', '/lit now', 'LIT now', 'LitMuse route request: now in English\n\nThis is the `lit now` view.']) {
    const context = ask(ws, prompt, sid);
    assert.equal(context.split('🔥 **LIT IGNITED · lit-now** 🔥').length, 2, prompt);
    assert.ok(context.includes(answer), prompt);
    assert.doesNotMatch(context, /read_skill|rewind\.mjs|SKILL\.md/, prompt);
    assert.ok(Buffer.byteLength(context) < 6000);
  }
  for (const prompt of PHRASES.route_does_not_fire) {
    const context = ask(ws, prompt, worked());
    assert.doesNotMatch(context, HERE, prompt);
    assert.doesNotMatch(context, /LIT IGNITED · lit-now/, prompt);
    if (prompt.startsWith('lit ')) assert.match(context, /LIT IGNITED · lit-loop/, prompt);
  }
  for (const prompt of ['lit nowhere', 'lit 지금 고쳐줘', 'lit now `x`', '/lit-now-x', '/lit-status', undefined]) assert.equal(statusRoute(prompt), null, String(prompt));
});

test('a detail word opens the board and an option the card, from a fresh and from a working session', () => {
  const ws = project();
  for (const start of [fresh, worked]) {
    for (const prompt of PHRASES.route_detail) {
      const sid = start();
      const context = ask(ws, prompt, sid);
      assert.match(context, /LIT IGNITED · lit-now/, prompt);
      assert.match(context, /rewind\.mjs" --detail --lang /, prompt);
      assert.ok(context.includes(`--session ${sid}`), prompt);
      assert.doesNotMatch(context, HERE, prompt);
    }
    for (const [prompt, flags] of [['lit now --here', '--here'], ['lit adhd --since 3d --max 5', '--since 3d --max 5'], ['/lit-now --here --en', '--here']]) {
      const context = ask(ws, prompt, start());
      assert.match(context, CARD, prompt);
      assert.doesNotMatch(context, /--detail/, prompt);
      assert.ok(context.includes(`${flags}\``), prompt);
    }
  }
  assert.doesNotMatch(ask(ws, '현재 상황 자세히 알려줘', worked()), CARD, 'a plain question stays about this session');
});

test('a new session shows the word on its card, and a working one keeps its record', () => {
  const ws = project();
  const sid = fresh();
  ask(ws, 'lit adhd', sid);
  const rec = walk(STATE).filter((f) => f.endsWith(`${sid}.json`) && f.includes('stage')).map((f) => JSON.parse(readFileSync(f, 'utf8')));
  assert.deepEqual(rec.map((r) => [r.route, r.keyword]), [['lit-adhd', 'now']]);
  const busy = worked();
  ask(ws, 'lit fix the typo in README.md', busy);
  const before = snapshot(ws);
  for (const prompt of ['lit adhd', 'lit now detail', 'lit now --here']) ask(ws, prompt, busy);
  assert.deepEqual(snapshot(ws), before);
});

test('a session that did nothing yet gets the card of all sessions', () => {
  const ws = project();
  const FRESH = {
    'only opened': [OPENED],
    'the question is already in the log': [OPENED, typed('lit now')],
    'after built-in commands': [OPENED, builtin('/model'), builtin('/clear')],
    'asked twice': [OPENED, slash('/lit-now in English'), typed('What’s next?')],
    'after the card and the board': [OPENED, typed('lit adhd'), typed('lit adhd 자세히'), slash('/litmuse:lit-adhd'), slash('/lit-status')],
    'a turn the host continued': [OPENED, typed('lit now'), [{ payload_type: 'runtime.session', payload: { kind: 'run', event: { kind: 'started', prompt: '' } } }]],
  };
  for (const [name, records] of Object.entries(FRESH)) {
    for (const prompt of ['lit now', '내가 뭐하면 돼?', '/lit-now']) {
      const sid = logged(records);
      const context = ask(ws, prompt, sid);
      assert.match(context, CARD, `${name}: ${prompt}`);
      assert.ok(context.includes(`--session ${sid}`));
      assert.doesNotMatch(context, HERE);
      assert.doesNotMatch(context, /read_skill|SKILL\.md/);
      assert.equal(/LIT IGNITED · lit-now/.test(context), prompt !== '내가 뭐하면 돼?');
      if (prompt === '내가 뭐하면 돼?') assert.ok(typical(context) < 700, `${typical(context)} bytes`);
    }
  }
});

test('work of any kind makes it this session’s answer, and so does a log that cannot tell', () => {
  const ws = project();
  const WORK = {
    'a task': [OPENED, typed('fix the login')],
    'work, then the question': [OPENED, typed('fix the login'), typed('lit now')],
    'a command that works': [OPENED, slash('/start-work plans/p.md')],
    'go after the card': [OPENED, typed('lit now'), typed('go')],
    'text sent into a running turn': [OPENED, typed('lit now'), [typed('and fix the login')[0]]],
    'a picture': [OPENED, [{ payload_type: 'runtime.user_intent.accepted', payload: { refill_blocks: [{ kind: 'image' }] } }]],
    'a compaction': [OPENED, compaction],
    'a fork of a session with work': [[{ payload_type: 'session.fork.turn', payload: { turn: { prompt: 'fix the login', answer: 'done' } } }]],
    'a task longer than one read': [OPENED, typed('고쳐줘 '.repeat(60_000))],
  };
  for (const [name, records] of Object.entries(WORK)) {
    for (const prompt of ['lit now', 'ETA?']) {
      const context = ask(ws, prompt, logged(records));
      assert.match(context, HERE, `${name}: ${prompt}`);
      assert.doesNotMatch(context, CARD, name);
    }
  }
  assert.match(ask(ws, 'lit now', session()), HERE, 'no log');
  assert.match(ask(ws, 'lit now', 'not-a-muse-id'), HERE, 'no Muse id');
  assert.match(ask(ws, 'lit now', logged([OPENED], { raw: 'x'.repeat(5 * 1024 * 1024) })), HERE, 'past the read limit');
  assert.match(ask(ws, 'lit now', logged([OPENED], { raw: '{broken\n' })), CARD, 'a broken line is skipped');
});

test('the card comes in the language the user is answered in', () => {
  const ws = project();
  for (const prompt of ['What should I do now?', 'lit now what should I do?', '/lit-now']) assert.match(ask(ws, prompt, fresh()), /--lang <ko when you answer this user in Korean, else en>/, prompt);
  for (const prompt of ['lit now in English', 'ETA? 영어로', '/lit-now english']) assert.match(ask(ws, prompt, fresh()), /--lang en /, prompt);
  for (const prompt of ['lit 지금', '내가 뭐하면 돼?', 'Current status? ko-KR', 'lit now in Korean']) assert.match(ask(ws, prompt, fresh()), /--lang ko /, prompt);
});

const QUESTIONS = ['내가 뭐하면 돼?', '기다려?', "What's next?", 'lit now', '/lit-now', 'lit adhd'];

test('a running start-work, its parked steps and a waiting answer stay as they were, and Stop still drives the run', () => {
  for (const question of QUESTIONS) {
    const ws = project();
    const sid = worked();
    assert.match(ask(ws, 'lit start plans/p.md', sid), /start-work/);
    const parked = hook('pre-tool-use', { hook_event_name: 'PreToolUse', session_id: sid, tool_name: 'bash', tool_input: { command: 'git push origin main' } }, ws);
    assert.equal(parked.code, 2, 'the asking run parks the push');
    const before = snapshot(ws);
    const context = ask(ws, question, sid, 'asked');
    assert.match(context, HERE);
    assert.match(context, /go on with/, 'the run goes on in the same turn');
    assert.deepEqual(snapshot(ws), before, question);
    const end = stop(ws, sid, 'asked');
    assert.equal(end.code, 2, question);
    assert.match(end.stderr, /Make the test pass|p\.md/);
    assert.match(ask(ws, 'lit deny', sid), /LIT CONTINUES · start-work/, 'the parked step still takes its answer');
  }
});

test('a plan question stays open: the answer to a status question does not close it, and yes still starts the plan', () => {
  for (const question of QUESTIONS) {
    const ws = project();
    const sid = worked();
    ask(ws, 'lit plan a flag', sid, 'plan');
    const { line } = proposeGoal({ cwd: ws, planArg: 'plans/p.md', sessionId: sid });
    stop(ws, sid, 'plan', line);
    assert.equal(readGoalRecord(ws, 'consent').shown, true);
    const before = snapshot(ws);
    ask(ws, question, sid, 'asked');
    const end = stop(ws, sid, 'asked', 'The plan is written.');
    assert.equal(end.code, 0, `${question}: ${end.stderr}`);
    const changed = Object.entries(snapshot(ws)).filter(([file, text]) => before[file] !== text && !file.includes('liveness')).map(([file]) => file);
    assert.deepEqual(changed, [], question);
    assert.match(ask(ws, 'yes', sid), /LIT IGNITED · start-work/, question);
  }
});

test('a planning turn that is still at work is not asked for its plan because of the question', () => {
  const ws = project();
  const sid = worked();
  rmSync(join(ws, 'plans', 'p.md'));
  ask(ws, 'lit plan a flag', sid, 'plan');
  ask(ws, 'lit now', sid, 'asked');
  assert.equal(stop(ws, sid, 'asked').code, 0);
  // A question sent into the running planning turn leaves that turn's own gate on.
  ask(ws, 'lit now', sid, 'plan');
  assert.equal(stop(ws, sid, 'plan').code, 2);
  // A plan written after the question makes it an ordinary planning turn again.
  ask(ws, 'lit now', sid, 'asked-2');
  writeFileSync(join(ws, 'plans', 'q.md'), PLAN);
  assert.match(stop(ws, sid, 'asked-2').stderr, /goal question/);
});

test('the skill plan and the check gate wait for the real work, unless the turn went on and changed code', () => {
  const ws = project();
  const sid = worked();
  ask(ws, 'lit +visual-qa fix the button in app.js', sid, 'work');
  const file = walk(STATE).find((f) => f.endsWith(`${sid}.json`) && f.includes('sessions'));
  assert.ok(JSON.parse(readFileSync(file, 'utf8')).skillPlan, 'the plan is recorded');
  ask(ws, 'ETA?', sid, 'asked');
  assert.equal(stop(ws, sid, 'asked').code, 0);
  ask(ws, 'ETA?', sid, 'asked-2');
  hook('post-tool-use', { hook_event_name: 'PostToolUse', session_id: sid, turn_id: 'asked-2', tool_name: 'write_file', tool_input: { path: join(ws, 'app.js') } }, ws);
  assert.match(stop(ws, sid, 'asked-2').stderr, /skill plan/);
});

test('a waiting lit-loop goal question still takes its yes', () => {
  for (const question of QUESTIONS) {
    const ws = project();
    const sid = worked();
    const { consent } = buildLoopConsent({ check: 'npm test', objective: 'make the test pass', sessionId: sid });
    writeGoalRecord(ws, 'consent', { ...consent, shown: true });
    ask(ws, question, sid, 'asked');
    assert.equal(stop(ws, sid, 'asked').code, 0, question);
    assert.match(ask(ws, 'yes', sid), /create_goal/, question);
  }
});

test('a workflow question survives it', () => {
  const ws = project();
  const sid = worked();
  ask(ws, 'lit workflow port the parser', sid);
  for (const question of QUESTIONS) ask(ws, question, sid);
  assert.match(ask(ws, 'yes', sid), /opted in to the workflow/);
});

test('neighbouring words keep their routes', () => {
  const ws = project();
  assert.match(ask(ws, 'lit handoff', worked()), /LIT IGNITED · lit-handoff/);
  assert.equal(ask(project(), '계속', worked()), '');
  const sid = worked();
  ask(ws, 'lit fix the typo in README.md', sid);
  for (const question of QUESTIONS) ask(ws, question, sid);
  assert.match(ask(ws, 'lit continue', sid), /LIT CONTINUES · lit-loop/, 'the route is still live');
});

test('why explains both ways of asking', () => {
  const why = (prompt) => spawnSync(process.execPath, [join(ROOT, 'bin', 'litmuse.mjs'), 'why', prompt], { encoding: 'utf8' }).stdout;
  assert.match(why('lit now'), /^route: lit-adhd \(the `lit now` answer\)$/m);
  assert.match(why('현재 상황은?'), /^route: none/m);
  assert.match(why('현재 상황은?'), /^rule: .*status question/m);
});

test('the answer text is short, stands alone and keeps its parts', () => {
  const text = readFileSync(ANSWER, 'utf8');
  assert.ok(Buffer.byteLength(text) < 5000, `${Buffer.byteLength(text)} bytes`);
  assert.doesNotMatch(text, /rewind|collector|SKILL\.md/);
  for (const part of [/ten cells/, /<<</, /What you do now/, /지금 할 일/, /nothing, you can wait/, /measured/, /[Rr]ead-only/, /commit ids/, /go on with/, /`lit now detail`/]) assert.match(text, part);
  for (const bar of text.match(/[█░]+/g)) assert.equal([...bar].length, 10, bar);
});

test('/lit-now is a command of the package and lit-adhd names it', () => {
  const manifest = JSON.parse(readFileSync(join(PLUGIN, '.muse-plugin', 'plugin.json'), 'utf8'));
  assert.ok(manifest.capabilities.commands.some((c) => c.path === 'commands/lit-now.md'));
  assert.match(readFileSync(join(PLUGIN, 'commands', 'lit-now.md'), 'utf8'), /\$ARGUMENTS/);
  const description = /^description: "(.*)"$/m.exec(readFileSync(join(PLUGIN, 'skills', 'lit-adhd', 'SKILL.md'), 'utf8'))[1];
  assert.match(description, /lit now/);
  assert.ok(Buffer.byteLength(description) <= 110);
});
