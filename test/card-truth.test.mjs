// What the card says is what happened (hotfix E, backlog 9.206 to 9.209): one file edit is one tool record, the stage map
// never goes back to its first step while a goal is still open, a finished or stopped run is not shown as running on
// any surface, and the lit-loop's REVIEW and RECORD steps can be reached from the skill text.
import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildCard, renderCard } from '../lib/stage-card.mjs';
import { cardFacts } from '../lib/card-facts.mjs';
import { composeCard } from '../lib/framed-card.mjs';
import { writeGoalRecord } from '../plugin/hooks/lib/goal.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const HOOKS = join(ROOT, 'plugin', 'hooks');
const STAGE_SCRIPT = join(ROOT, 'plugin', 'skills', 'lit-loop', 'scripts', 'stage.mjs');

// A throwaway project with its own state home; every call runs the real hook or script as a child.
function box() {
  const ws = realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-truth-')));
  const state = join(ws, '.state');
  mkdirSync(state);
  const env = { ...process.env, XDG_STATE_HOME: state };
  delete env.NO_COLOR;
  delete env.HERDR_PANE_ID;
  mkdirSync(join(ws, 'src'));
  mkdirSync(join(ws, 'test'));
  mkdirSync(join(ws, 'plans'));
  const hook = (name, payload) => spawnSync(process.execPath, [join(HOOKS, `${name}.mjs`)], { input: JSON.stringify({ session_id: 's1', turn_id: `t${Math.random()}`, cwd: ws, ...payload }), cwd: ws, encoding: 'utf8', env });
  const stack = () => JSON.parse(readFileSync(join(ws, '.litmuse', 'workflow-stack', 's1.json'), 'utf8')).frames;
  const stage = () => stack().map((f) => `${f.skill}:${f.stage}`).join(' > ');
  const card = () => buildCard({ cwd: ws, session: 's1', env });
  const text = () => renderCard(card());
  const framed = () => {
    const c = card();
    const view = composeCard(c, cardFacts({ cwd: ws, card: c, env }), { width: 99, round: true, working: false, version: '1.2.3' });
    return view.grid(null).map((row) => row.map((cell) => cell?.ch ?? ' ').join('')).join('\n');
  };
  return { ws, env, hook, stack, stage, card, text, framed, done: () => rmSync(ws, { recursive: true, force: true }) };
}

// lit loop -> a test written (RED) -> a source file written (GREEN) -> the test run (VERIFY).
function loopToVerify(b) {
  b.hook('user-prompt-submit', { prompt: 'lit loop fix the parser' });
  b.hook('post-tool-use', { tool_name: 'write_file', tool_input: { path: 'test/a.test.mjs', content: 'x' } });
  b.hook('post-tool-use', { tool_name: 'write_file', tool_input: { path: 'src/a.mjs', content: 'x' } });
  b.hook('post-tool-use', { tool_name: 'bash', tool_input: { command: 'npm test' } });
}

test('E1 one file edit is one tool record in the ledger', () => {
  const b = box();
  try {
    b.hook('user-prompt-submit', { prompt: 'lit loop fix the parser' });
    b.hook('post-tool-use', { tool_name: 'write_file', tool_input: { path: 'src/a.mjs', content: 'x' } });
    b.hook('post-tool-use', { tool_name: 'edit_file', tool_input: { path: 'src/a.mjs', old: 'x', new: 'y' } });
    const lines = readFileSync(join(b.ws, '.litmuse', 'ledger', 's1.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
    assert.deepEqual(lines.filter((l) => l.event === 'PostToolUse').map((l) => l.tool), ['write_file', 'edit_file'], 'two edits, two records');
  } finally { b.done(); }
});

test('E2 the stage map keeps its last reached step through the stop, the goal answer and the goal being closed', () => {
  const b = box();
  try {
    loopToVerify(b);
    assert.equal(b.stage(), 'lit-loop:VERIFY');
    writeGoalRecord(b.ws, 'owner', { version: 1, condition: 'c [lit:0123abcd]', id: '0123abcd', plan: null, check: 'npm test', sessionId: 's1', closed: null });
    b.hook('stop', { last_assistant_message: 'every check passes' });
    assert.equal(b.stage(), 'lit-loop:VERIFY', 'after the stop');
    b.hook('user-prompt-submit', { prompt: 'yes' });
    assert.equal(b.stage(), 'lit-loop:VERIFY', 'after a yes');
    b.hook('post-tool-use', { tool_name: 'update_goal', tool_input: { status: 'complete' } });
    assert.equal(b.stage(), 'lit-loop:VERIFY', 'after the goal is closed');
  } finally { b.done(); }
});

test('E2 a start-work run with every row ticked stays on its work step until the run closes, then reads done', () => {
  const b = box();
  try {
    const plan = (mark) => writeFileSync(join(b.ws, 'plans', 'p.md'), `# P\n\nStatus: approved\n\n## Todos\n\n- [${mark}] 1. A\n- [${mark}] 2. B\n\n## Done when\n\ncheck: \`node check.mjs\`\n`);
    writeFileSync(join(b.ws, 'check.mjs'), 'process.exit(0);\n');
    plan(' ');
    b.hook('user-prompt-submit', { prompt: 'lit start plans/p.md' });
    plan('x');
    b.hook('post-tool-use', { tool_name: 'edit_file', tool_input: { path: 'plans/p.md' } });
    assert.deepEqual(b.stack().map((f) => [f.stage, f.n, f.total]), [['work', 2, 2]], 'every row ticked, goal not closed: the work step, never the first');
    b.hook('stop', { last_assistant_message: 'done' });
    assert.deepEqual(b.stack().map((f) => f.stage), ['done'], 'the closed run reads done');
  } finally { b.done(); }
});

test('9.206 after the Stop hook no thread row says running, in the plain card, the framed card and the record', () => {
  const b = box();
  try {
    loopToVerify(b);
    assert.match(b.text(), /└─ lit-loop VERIFY active .*running|└─ lit-loop VERIFY running/u, 'while tools are running the row says so');
    b.hook('stop', { last_assistant_message: 'done' });
    const rows = b.card().threads.rows;
    assert.equal(rows[0].status, 'idle');
    assert.doesNotMatch(b.text(), /running/u);
    assert.match(b.text(), /lit-loop VERIFY idle/u);
    const framed = b.framed();
    assert.match(framed, /lit-loop\s+VERIFY\s.*idle/u);
    assert.doesNotMatch(framed, /lit-loop[^\n]*running/u);
    b.hook('post-tool-use', { tool_name: 'bash', tool_input: { command: 'ls' } });
    assert.equal(b.card().threads.rows[0].status, 'active', 'the next tool call makes it live again');
  } finally { b.done(); }
});

test('E3 after a finished start-work run every surface tells the same story and nothing says running', () => {
  const b = box();
  try {
    writeFileSync(join(b.ws, 'plans', 'p.md'), '# P\n\nStatus: approved\n\n## Todos\n\n- [ ] 1. A\n\n## Done when\n\ncheck: `node check.mjs`\n');
    writeFileSync(join(b.ws, 'check.mjs'), 'process.exit(0);\n');
    b.hook('user-prompt-submit', { prompt: 'lit start plans/p.md' });
    writeFileSync(join(b.ws, 'plans', 'p.md'), '# P\n\nStatus: approved\n\n## Todos\n\n- [x] 1. A\n\n## Done when\n\ncheck: `node check.mjs`\n');
    b.hook('post-tool-use', { tool_name: 'edit_file', tool_input: { path: 'plans/p.md' } });
    b.hook('stop', { last_assistant_message: 'done' });
    const card = b.card();
    assert.equal(card.active, false, 'the run ended: no route is live');
    assert.equal(card.threads.rows[0].status, 'done');
    assert.doesNotMatch(b.text(), /running|work active|done active/u, b.text());
    assert.match(b.text(), /└─ start-work done ▉ 1\/1/u);
    assert.doesNotMatch(b.framed(), /running|LIVE/u);
    const record = JSON.parse(readFileSync(join(b.env.XDG_STATE_HOME, 'litmuse', 'stage', 's1.json'), 'utf8'));
    assert.equal(record.route, null);
  } finally { b.done(); }
});

test('9.206 REVIEW and RECORD can be reached: the lit-loop skill names a bundled script that moves the card', () => {
  const skill = readFileSync(join(ROOT, 'plugin', 'skills', 'lit-loop', 'SKILL.md'), 'utf8');
  assert.match(skill, /skills\/lit-loop\/scripts\/stage\.mjs|<skill-dir>\/scripts\/stage\.mjs/u, 'the skill text names the script');
  assert.match(skill, /REVIEW[^\n]*stage\.mjs|stage\.mjs[^\n]*REVIEW/u);
  assert.match(skill, /RECORD[^\n]*stage\.mjs|stage\.mjs[^\n]*RECORD/u);
  const b = box();
  try {
    loopToVerify(b);
    const run = (...args) => spawnSync(process.execPath, [STAGE_SCRIPT, ...args], { cwd: b.ws, encoding: 'utf8', env: b.env });
    const review = run('REVIEW', '--session', 's1');
    assert.equal(review.status, 0, review.stderr);
    assert.match(review.stdout, /WORKFLOW_STAGE: loop REVIEW/u);
    assert.equal(b.stage(), 'lit-loop:REVIEW');
    assert.equal(run('RECORD', '--session', 's1').status, 0);
    assert.equal(b.stage(), 'lit-loop:RECORD');
    assert.equal(run('NOPE', '--session', 's1').status, 64, 'an unknown stage lists the stages and exits 64');
    assert.equal(b.stage(), 'lit-loop:RECORD');
    assert.equal(run('REVIEW').status, 0, 'with no --session it follows the newest session of this folder');
    assert.equal(b.stage(), 'lit-loop:REVIEW');
  } finally { b.done(); }
});

test('C a run whose rows are all ticked (host killed before the closing Stop) gives way to the next plan', () => {
  const b = box();
  try {
    const plan = (name, mark) => writeFileSync(join(b.ws, 'plans', name), `# P\n\nStatus: approved\n\n## Todos\n\n- [${mark}] 1. A\n\n## Done when\n\ncheck: \`node check.mjs\`\n`);
    writeFileSync(join(b.ws, 'check.mjs'), 'process.exit(0);\n');
    plan('a.md', ' ');
    plan('b.md', ' ');
    b.hook('user-prompt-submit', { prompt: 'lit start plans/a.md' });
    plan('a.md', 'x');
    b.hook('post-tool-use', { tool_name: 'edit_file', tool_input: { path: 'plans/a.md' } });
    // No Stop: the host was killed. Reading (the card, a brief) never closes the run; only starting the next plan does.
    const sessionFile = join(b.env.XDG_STATE_HOME, 'litmuse', 'sessions');
    const runStatus = () => { const f = spawnSync('find', [sessionFile, '-name', 's1.json'], { encoding: 'utf8' }).stdout.trim(); return JSON.parse(readFileSync(f, 'utf8')).run.status; };
    b.card();
    b.hook('user-prompt-submit', { prompt: 'lit adhd' });
    assert.equal(runStatus(), 'active', 'a read path leaves the finished run as it was');
    const next = b.hook('user-prompt-submit', { prompt: 'lit start plans/b.md' });
    assert.match(JSON.parse(next.stdout).hookSpecificOutput.additionalContext, /LitMuse start-work run: plans\/b\.md\./u);
    const record = JSON.parse(readFileSync(join(b.env.XDG_STATE_HOME, 'litmuse', 'stage', 's1.json'), 'utf8'));
    assert.equal(record.plan, 'plans/b.md');
    const frames = b.stack();
    assert.deepEqual(frames.map((f) => [f.skill, f.ref?.plan, f.status]), [['start-work', 'plans/b.md', 'active']], 'the finished plan left the stack');
    const history = JSON.parse(readFileSync(join(b.ws, '.litmuse', 'workflow-stack', 's1.json'), 'utf8')).history.map((h) => h.event);
    assert.ok(history.includes('finished'), `the old run is recorded as finished: ${history}`);
  } finally { b.done(); }
});

// Review 2 (M2, M3): the real Stop hook decides what the thread row says. A Stop that blocks (the run goes on) leaves the
// session working; a Stop that lets the turn end leaves it idle, even after WAITING-ON-USER or inside the 30 s repeat window.
test('M2 a Stop that blocks leaves the run working: the row stays active, never idle', () => {
  const b = box();
  try {
    writeFileSync(join(b.ws, 'plans', 'p.md'), '# P\n\nStatus: approved\n\n## Todos\n\n- [ ] 1. A\n- [ ] 2. B\n\n## Done when\n\ncheck: `node check.mjs`\n');
    writeFileSync(join(b.ws, 'check.mjs'), 'process.exit(0);\n');
    b.hook('user-prompt-submit', { prompt: 'lit start plans/p.md' });
    b.hook('post-tool-use', { tool_name: 'bash', tool_input: { command: 'ls' } });
    const stop = b.hook('stop', { last_assistant_message: 'row 1 is done' });
    assert.equal(stop.status, 2, 'the Stop hook sends the run on to the next row');
    assert.match(stop.stderr, /Continue with row 1/u);
    assert.equal(b.card().threads.rows[0].status, 'active');
    assert.match(b.text(), /start-work work active/u);
    assert.doesNotMatch(b.text(), /start-work work idle/u);
  } finally { b.done(); }
});

test('M3 a turn that ends with WAITING-ON-USER, and a second turn with no tool call inside 30 s, both read idle', () => {
  const b = box();
  try {
    loopToVerify(b);
    const stop = b.hook('stop', { last_assistant_message: 'Which one do you want?\n\nWAITING-ON-USER: pick a or b' });
    assert.equal(stop.status, 0);
    assert.equal(b.card().waiting, true);
    assert.equal(b.card().threads.rows[0].status, 'idle', 'the stage record written for the wait is not newer than the idle mark');
    assert.doesNotMatch(b.text(), /running/u);
    assert.doesNotMatch(b.framed(), /lit-loop[^\n]*running/u);
  } finally { b.done(); }
  const c = box();
  try {
    loopToVerify(c);
    c.hook('stop', { last_assistant_message: 'done' });
    assert.equal(c.card().threads.rows[0].status, 'idle');
    c.hook('user-prompt-submit', { prompt: 'lit continue' });
    assert.equal(c.card().threads.rows[0].status, 'active', 'a new turn is working');
    c.hook('stop', { last_assistant_message: 'nothing more to do' });
    assert.equal(c.card().threads.rows[0].status, 'idle', 'a second Stop with no tool call in between is a stop too');
    assert.doesNotMatch(c.text(), /running/u);
  } finally { c.done(); }
});

// Review 2 (M4, M5).
test('M4 the stage script moves only a lit-loop frame: a start-work frame is left as it is and the run still finishes', () => {
  const b = box();
  try {
    writeFileSync(join(b.ws, 'plans', 'p.md'), '# P\n\nStatus: approved\n\n## Todos\n\n- [ ] 1. A\n\n## Done when\n\ncheck: `node check.mjs`\n');
    writeFileSync(join(b.ws, 'check.mjs'), 'process.exit(0);\n');
    b.hook('user-prompt-submit', { prompt: 'lit start plans/p.md' });
    const before = JSON.stringify(b.stack());
    const run = spawnSync(process.execPath, [STAGE_SCRIPT, 'REVIEW', '--session', 's1'], { cwd: b.ws, encoding: 'utf8', env: b.env });
    assert.equal(run.status, 0, run.stderr);
    assert.match(run.stdout, /nothing changed/u);
    assert.equal(JSON.stringify(b.stack()), before, 'the frame is untouched');
    writeFileSync(join(b.ws, 'plans', 'p.md'), '# P\n\nStatus: approved\n\n## Todos\n\n- [x] 1. A\n\n## Done when\n\ncheck: `node check.mjs`\n');
    b.hook('post-tool-use', { tool_name: 'edit_file', tool_input: { path: 'plans/p.md' } });
    b.hook('stop', { last_assistant_message: 'done' });
    assert.equal(b.stage(), 'start-work:done');
  } finally { b.done(); }
});

test('M5 after RECORD a test write starts the next criterion at RED', () => {
  const b = box();
  try {
    loopToVerify(b);
    const run = (stage) => spawnSync(process.execPath, [STAGE_SCRIPT, stage, '--session', 's1'], { cwd: b.ws, encoding: 'utf8', env: b.env });
    run('REVIEW');
    run('RECORD');
    assert.equal(b.stage(), 'lit-loop:RECORD');
    b.hook('post-tool-use', { tool_name: 'write_file', tool_input: { path: 'test/b.test.mjs', content: 'x' } });
    assert.equal(b.stage(), 'lit-loop:RED');
    b.hook('post-tool-use', { tool_name: 'write_file', tool_input: { path: 'src/b.mjs', content: 'x' } });
    assert.equal(b.stage(), 'lit-loop:GREEN');
  } finally { b.done(); }
});

// Review 2 / "After review", item C through the user's path: the start is typed as a prompt and runs through the real
// prompt hook. LitMuse keeps one run per session, so a start in another session never touches this one; a start in the
// same session replaces its run (the user's own act) and says so; a start that names no plan changes nothing.
function finishedRunWithFailingCheck(b) {
  const plan = (name, mark) => writeFileSync(join(b.ws, 'plans', name), `# P\n\nStatus: approved\n\n## Todos\n\n- [${mark}] 1. A\n\n## Done when\n\ncheck: \`node check.mjs\`\n`);
  // The check records each run, so a test can see that nothing ran it at the next start.
  writeFileSync(join(b.ws, 'check.mjs'), "import { appendFileSync } from 'node:fs';appendFileSync('check.ran', 'x');process.exit(1);\n");
  plan('a.md', ' ');
  plan('b.md', ' ');
  b.hook('user-prompt-submit', { session_id: 'A', prompt: 'lit start plans/a.md' });
  plan('a.md', 'x');
  b.hook('post-tool-use', { session_id: 'A', tool_name: 'edit_file', tool_input: { path: 'plans/a.md' } });
  b.hook('stop', { session_id: 'A', last_assistant_message: 'done' });
}
const sessionOf = (b, id) => JSON.parse(spawnSync('sh', ['-c', `cat "$(find "${b.env.XDG_STATE_HOME}" -path '*sessions*' -name ${id}.json)"`], { encoding: 'utf8' }).stdout);
const stackOf = (b, id) => JSON.parse(readFileSync(join(b.ws, '.litmuse', 'workflow-stack', `${id}.json`), 'utf8'));
const checkRuns = (b) => { try { return readFileSync(join(b.ws, 'check.ran'), 'utf8').length; } catch { return 0; } };

test('C a start in a new session leaves another session\'s finished run, its failing check and its stack alone', () => {
  const b = box();
  try {
    finishedRunWithFailingCheck(b);
    const ranBefore = checkRuns(b);
    assert.ok(ranBefore >= 1, 'the closing Stop ran the check once and it failed');
    const before = [JSON.stringify(sessionOf(b, 'A').run), JSON.stringify(stackOf(b, 'A')), readFileSync(join(b.env.XDG_STATE_HOME, 'litmuse', 'stage', 'A.json'), 'utf8')];
    const out = b.hook('user-prompt-submit', { session_id: 'B', prompt: 'lit start plans/b.md' });
    assert.match(JSON.parse(out.stdout).hookSpecificOutput.additionalContext, /LitMuse start-work run: plans\/b\.md\./u);
    assert.deepEqual([JSON.stringify(sessionOf(b, 'A').run), JSON.stringify(stackOf(b, 'A')), readFileSync(join(b.env.XDG_STATE_HOME, 'litmuse', 'stage', 'A.json'), 'utf8')], before);
    assert.equal(sessionOf(b, 'A').run.status, 'active');
    assert.equal(checkRuns(b), ranBefore, 'no check ran at the start');
  } finally { b.done(); }
});

test('C a start in the same session replaces its run, says why it was not finished (check failed), and runs no check', () => {
  const b = box();
  try {
    finishedRunWithFailingCheck(b);
    const ranBefore = checkRuns(b);
    const out = b.hook('user-prompt-submit', { session_id: 'A', prompt: 'lit start plans/b.md' });
    const context = JSON.parse(out.stdout).hookSpecificOutput.additionalContext;
    assert.match(context, /LitMuse start-work run: plans\/b\.md\./u);
    assert.match(context, /The earlier run on plans\/a\.md was replaced by this start, not finished: its `Done when` check `node check\.mjs` had failed; that check was not run now\./u);
    assert.doesNotMatch(context, /recorded as finished/u);
    assert.equal(sessionOf(b, 'A').run.plan, 'plans/b.md');
    assert.deepEqual(stackOf(b, 'A').frames.map((f) => f.ref?.plan), ['plans/b.md']);
    assert.equal(checkRuns(b), ranBefore, 'the start runs no check');
  } finally { b.done(); }
});

test('N1 only a readable plan with every row ticked and no failed check is called finished; a deleted plan is not', () => {
  const planText = (mark) => `# P\n\nStatus: approved\n\n## Todos\n\n- [${mark}] 1. A\n\n## Done when\n\ncheck: \`node check.mjs\`\n`;
  const start = (setup) => {
    const b = box();
    try {
      writeFileSync(join(b.ws, 'check.mjs'), 'process.exit(0);\n');
      writeFileSync(join(b.ws, 'plans', 'a.md'), planText(' '));
      writeFileSync(join(b.ws, 'plans', 'b.md'), planText(' '));
      b.hook('user-prompt-submit', { session_id: 'A', prompt: 'lit start plans/a.md' });
      setup(b);
      return JSON.parse(b.hook('user-prompt-submit', { session_id: 'A', prompt: 'lit start plans/b.md' }).stdout).hookSpecificOutput.additionalContext;
    } finally { b.done(); }
  };
  // The host died before the closing Stop: every row ticked, no check on record.
  assert.match(start((b) => writeFileSync(join(b.ws, 'plans', 'a.md'), planText('x'))), /The earlier run on plans\/a\.md ended with this start, recorded as finished; its `Done when` check was not run now\./u);
  const deleted = start((b) => rmSync(join(b.ws, 'plans', 'a.md')));
  assert.match(deleted, /The earlier run on plans\/a\.md was replaced by this start, not finished: its plan could not be read; its `Done when` check was not run now\./u);
  assert.doesNotMatch(deleted, /recorded as finished/u);
  assert.match(start(() => {}), /was replaced by this start, not finished: its rows were still open;/u);
});

test('N2 a start naming a plan that does not exist starts nothing, with no run, in a fresh session, in a lit-loop, and after a finished run', () => {
  const b = box();
  try {
    const stateFiles = () => spawnSync('sh', ['-c', `find "${b.env.XDG_STATE_HOME}" "${b.ws}/.litmuse" -type f 2>/dev/null | sort | xargs cat 2>/dev/null | md5`], { encoding: 'utf8' }).stdout;
    const note = (sid) => JSON.parse(b.hook('user-prompt-submit', { session_id: sid, prompt: 'lit start plans/no.md' }).stdout).hookSpecificOutput.additionalContext;
    // A fresh session: nothing is written at all.
    const empty = stateFiles();
    const fresh = note('F');
    assert.match(fresh, /plans\/no\.md was not found; nothing started/u);
    assert.doesNotMatch(fresh, /The typed command is the approval|LitMuse start-work run/u);
    assert.equal(stateFiles(), empty, 'no route, no stack frame, no run');
    // A live lit-loop frame stays as it is.
    b.hook('user-prompt-submit', { session_id: 'L', prompt: 'lit loop fix the parser' });
    const loopStack = JSON.stringify(stackOf(b, 'L'));
    const loopRoute = readFileSync(join(b.env.XDG_STATE_HOME, 'litmuse', 'stage', 'L.json'), 'utf8');
    assert.match(note('L'), /was not found; nothing started/u);
    assert.equal(JSON.stringify(stackOf(b, 'L')), loopStack);
    assert.equal(readFileSync(join(b.env.XDG_STATE_HOME, 'litmuse', 'stage', 'L.json'), 'utf8'), loopRoute);
  } finally { b.done(); }
  const c = box();
  try {
    writeFileSync(join(c.ws, 'plans', 'a.md'), '# P\n\nStatus: approved\n\n## Todos\n\n- [ ] 1. A\n');
    c.hook('user-prompt-submit', { session_id: 'D', prompt: 'lit start plans/a.md' });
    writeFileSync(join(c.ws, 'plans', 'a.md'), '# P\n\nStatus: approved\n\n## Todos\n\n- [x] 1. A\n');
    c.hook('post-tool-use', { session_id: 'D', tool_name: 'edit_file', tool_input: { path: 'plans/a.md' } });
    c.hook('stop', { session_id: 'D', last_assistant_message: 'done' });
    const before = JSON.stringify(stackOf(c, 'D'));
    c.hook('user-prompt-submit', { session_id: 'D', prompt: 'lit start plans/no.md' });
    assert.equal(JSON.stringify(stackOf(c, 'D')), before, 'the finished run row stays done');
  } finally { c.done(); }
});

test('C a start that names a plan that does not exist changes nothing: the live run, its stack and its stage record stay', () => {
  const b = box();
  try {
    finishedRunWithFailingCheck(b);
    const stageFile = join(b.env.XDG_STATE_HOME, 'litmuse', 'stage', 'A.json');
    const before = [JSON.stringify(sessionOf(b, 'A').run), JSON.stringify(stackOf(b, 'A')), JSON.parse(readFileSync(stageFile, 'utf8')).plan];
    const out = b.hook('user-prompt-submit', { session_id: 'A', prompt: 'lit start plans/nosuch.md' });
    const context = JSON.parse(out.stdout).hookSpecificOutput.additionalContext;
    assert.match(context, /plans\/nosuch\.md was not found; nothing started and the run on plans\/a\.md goes on/u);
    assert.doesNotMatch(context, /LitMuse start-work run: plans\/nosuch/u);
    assert.deepEqual([JSON.stringify(sessionOf(b, 'A').run), JSON.stringify(stackOf(b, 'A')), JSON.parse(readFileSync(stageFile, 'utf8')).plan], before);
    assert.ok(!JSON.stringify(stackOf(b, 'A').history).includes('"finished"'), 'nothing was closed');
  } finally { b.done(); }
});

// Review 3 (N3, N4): the refusal is narrow. It holds only when the start's own argument is a plan file that does not exist,
// and it leaves nothing armed that makes the Stop hook order other work.
test('N3 after a refused start the Stop hook is silent: a pending plan gate and a pending skill plan do not hold the turn', () => {
  for (const first of ['lit plan a parser', 'lit +viz +ui build a chart dashboard']) {
    const b = box();
    try {
      b.hook('user-prompt-submit', { prompt: first, turn_id: 't1' });
      const out = JSON.parse(b.hook('user-prompt-submit', { prompt: 'lit start plans/no.md', turn_id: 't2' }).stdout).hookSpecificOutput.additionalContext;
      assert.match(out, /plans\/no\.md was not found; nothing started/u);
      const stop = b.hook('stop', { turn_id: 't2', last_assistant_message: 'plans/no.md was not found, so nothing started.' });
      assert.equal(stop.status, 0, `${first}: ${stop.stderr}`);
      assert.equal(stop.stderr, '');
    } finally { b.done(); }
  }
});

test('N4 a start is refused only for the plan it names as its own argument; a path inside another path, or one a task mentions, starts as before', () => {
  const b = box();
  try {
    mkdirSync(join(b.ws, 'pkg', 'plans'), { recursive: true });
    writeFileSync(join(b.ws, 'pkg', 'plans', 'n.md'), '# P\n\n## Todos\n\n- [ ] 1. A\n');
    let n = 0;
    const start = (prompt) => JSON.parse(b.hook('user-prompt-submit', { session_id: `n4-${(n += 1)}`, prompt }).stdout).hookSpecificOutput.additionalContext;
    const own = start('lit start plans/gone.md');
    assert.match(own, /plans\/gone\.md was not found; nothing started/u);
    for (const prompt of ['lit start pkg/plans/n.md', 'lit start fixing the parser and save notes to plans/notes.md', 'lit start see plans/gone.md for the background']) {
      const context = start(prompt);
      assert.doesNotMatch(context, /was not found; nothing started/u, prompt);
      assert.match(context, /LitMuse start-work run: plans\/[a-z]+\.md\./u, prompt);
    }
    assert.match(start('lit start `plans/gone.md`.'), /was not found; nothing started/u, 'backticks and a closing full stop around the argument');
  } finally { b.done(); }
});

// Everything a refused start can leave behind, and that none of it orders work afterwards. The prompt hook's early return
// writes at most three things into the session record: this turn's id, the plan-gate stamp (`stopHeldFor`, set to this turn)
// and the skill plan's `skipTurn` (set to this turn). It writes nothing else:
//   session record  route, run, pause marks, goal asks: kept as they were (only turnId / stopHeldFor / skillPlan.skipTurn move)
//   plan gate       `stopHeldFor` = this turn, so the lit-plan gate lets the turn end
//   skill plan      `skipTurn` = this turn, so the companion check skips that one turn only
//   workflow stack  untouched (no frame started, closed or moved)
//   stage record    untouched (no route end or start, no plan)
//   liveness stamp  untouched (only tool hooks and Stop write it)
//   goal records, ledger, suggestion marks: not written by this path
test('N3 every state a refused start leaves behind is inert: stack and stage record untouched, and the Stop hook stays silent', () => {
  const planText = (mark) => `# P\n\nStatus: approved\n\n## Todos\n\n- [${mark}] 1. A\n\n## Done when\n\ncheck: \`node check.mjs\`\n`;
  const scenarios = {
    fresh: () => {},
    'plan gate pending': (b) => b.hook('user-prompt-submit', { prompt: 'lit plan a parser', turn_id: 't1' }),
    'skill plan pending': (b) => b.hook('user-prompt-submit', { prompt: 'lit +viz +ui build a chart dashboard', turn_id: 't1' }),
    'loop with a test written': (b) => {
      b.hook('user-prompt-submit', { prompt: 'lit loop fix the parser', turn_id: 't1' });
      b.hook('post-tool-use', { tool_name: 'write_file', tool_input: { path: 'test/a.test.mjs', content: 'x' } });
    },
    'paused loop': (b) => {
      b.hook('user-prompt-submit', { prompt: 'lit loop fix the parser', turn_id: 't1' });
      b.hook('user-prompt-submit', { prompt: 'stop here', turn_id: 't1b' });
    },
    'finished run': (b) => {
      writeFileSync(join(b.ws, 'check.mjs'), 'process.exit(0);\n');
      writeFileSync(join(b.ws, 'plans', 'a.md'), planText(' '));
      b.hook('user-prompt-submit', { prompt: 'lit start plans/a.md', turn_id: 't1' });
      writeFileSync(join(b.ws, 'plans', 'a.md'), planText('x'));
      b.hook('post-tool-use', { tool_name: 'edit_file', tool_input: { path: 'plans/a.md' } });
      b.hook('stop', { turn_id: 't1', last_assistant_message: 'done' });
    },
  };
  const read = (file) => { try { return readFileSync(file, 'utf8'); } catch { return null; } };
  for (const [name, setup] of Object.entries(scenarios)) {
    const b = box();
    try {
      setup(b);
      const stackFile = join(b.ws, '.litmuse', 'workflow-stack', 's1.json');
      const stageFile = join(b.env.XDG_STATE_HOME, 'litmuse', 'stage', 's1.json');
      const liveFile = join(b.env.XDG_STATE_HOME, 'litmuse', 'stage', 'liveness', 's1.json');
      const sessions = () => spawnSync('sh', ['-c', `cat "$(find "${b.env.XDG_STATE_HOME}" -path '*sessions*' -name s1.json 2>/dev/null)" 2>/dev/null`], { encoding: 'utf8' }).stdout;
      const before = { stack: read(stackFile), stage: read(stageFile), live: read(liveFile), session: sessions() ? JSON.parse(sessions()) : null };
      const out = JSON.parse(b.hook('user-prompt-submit', { prompt: 'lit start plans/no.md', turn_id: 't2' }).stdout).hookSpecificOutput.additionalContext;
      assert.match(out, /plans\/no\.md was not found; nothing started/u, name);
      assert.equal(read(stackFile), before.stack, `${name}: stack untouched`);
      assert.equal(read(stageFile), before.stage, `${name}: stage record untouched`);
      assert.equal(read(liveFile), before.live, `${name}: liveness stamp untouched`);
      const after = sessions() ? JSON.parse(sessions()) : null;
      assert.equal(after === null, before.session === null, `${name}: no session record appears or vanishes`);
      if (after) {
        const strip = ({ turnId, stopHeldFor, skillPlan, ...rest }) => ({ ...rest, skillPlan: skillPlan ? { ...skillPlan, skipTurn: 0 } : undefined });
        assert.deepEqual(strip(after), strip(before.session), `${name}: only the turn id, the gate stamp and the skill-plan stamp move`);
        if (after.skillPlan) assert.equal(after.skillPlan.skipTurn, 't2', `${name}: skill plan held for this turn`);
      }
      const stop = b.hook('stop', { turn_id: 't2', last_assistant_message: 'plans/no.md was not found, so nothing started.' });
      assert.equal(stop.status, 0, `${name}: ${stop.stderr}`);
      assert.equal(stop.stderr, '', name);
    } finally { b.done(); }
  }
});

// Review 3 (N5, N6).
test('N5 the held mark covers the refused turn only: a pending skill plan is checked again on the next turn', () => {
  const ask = (refuse) => {
    const b = box();
    try {
      b.hook('user-prompt-submit', { prompt: 'lit +viz +ui build a chart dashboard', turn_id: 't1' });
      if (refuse) {
        b.hook('user-prompt-submit', { prompt: 'lit start plans/no.md', turn_id: 't2' });
        const stop = b.hook('stop', { turn_id: 't2', last_assistant_message: 'plans/no.md was not found.' });
        assert.equal(stop.status, 0, `the refused turn ends: ${stop.stderr}`);
      }
      b.hook('user-prompt-submit', { prompt: 'lit continue', turn_id: 't3' });
      return b.hook('stop', { turn_id: 't3', last_assistant_message: 'working on it' });
    } finally { b.done(); }
  };
  const control = ask(false);
  assert.equal(control.status, 2, 'without a refused start the next stop asks for the planned skills');
  assert.match(control.stderr, /LitMuse skill plan/u);
  const refused = ask(true);
  assert.equal(refused.status, 2, 'with a refused start in between it asks just the same');
  assert.match(refused.stderr, /LitMuse skill plan/u);
});

test('N6 a run with a parked step is not called finished when the next plan replaces it', () => {
  const b = box();
  try {
    const plan = (name, mark) => writeFileSync(join(b.ws, 'plans', name), `# P\n\nStatus: approved\n\n## Todos\n\n- [${mark}] 1. A\n`);
    plan('a.md', ' ');
    plan('b.md', ' ');
    b.hook('user-prompt-submit', { prompt: 'lit start plans/a.md' });
    assert.equal(b.hook('pre-tool-use', { tool_name: 'bash', tool_input: { command: 'git push origin main' } }).status, 2, 'the guard parks the push');
    plan('a.md', 'x');
    const context = JSON.parse(b.hook('user-prompt-submit', { prompt: 'lit start plans/b.md' }).stdout).hookSpecificOutput.additionalContext;
    assert.match(context, /The earlier run on plans\/a\.md was replaced by this start, not finished: a step the guard parked was still waiting for your answer; its `Done when` check was not run now\./u);
    assert.doesNotMatch(context, /recorded as finished/u);
  } finally { b.done(); }
});

// 9.427: `lit start order-page` names the open plan plans/<date>-order-page.md, as its path would.
test('a start that names an open plan by its name alone starts that plan; other words start as before', () => {
  const plan = '# P\n\nStatus: approved\n\n## Todos\n\n- [ ] 1. A\n';
  const start = (files, prompt) => {
    const b = box();
    try {
      for (const [name, text] of Object.entries(files)) writeFileSync(join(b.ws, 'plans', name), text);
      const out = JSON.parse(b.hook('user-prompt-submit', { session_id: 'N', prompt }).stdout).hookSpecificOutput.additionalContext;
      let run = null;
      try { run = sessionOf(b, 'N').run ?? null; } catch { /* nothing was written */ }
      return { out, run };
    } finally { b.done(); }
  };
  const two = { 'a.md': plan, '2027-01-01-order-page.md': plan };
  for (const prompt of ['lit start order-page', '/start-work order-page', 'lit start order-page.md', 'lit start `2027-01-01-order-page`', 'lit start plans/2027-01-01-order-page']) {
    const { out, run } = start(two, prompt);
    assert.match(out, /Plan: plans\/2027-01-01-order-page\.md\. The typed command is the approval/u, prompt);
    assert.equal(run?.plan, 'plans/2027-01-01-order-page.md', prompt);
    assert.equal(run.approved, true, prompt);
  }
  assert.equal(start({ ...two, 'order-page.md': plan }, 'lit start order-page').run?.plan, 'plans/order-page.md', 'the full name wins');
  const both = start({ ...two, '2027-01-02-order-page.md': plan }, 'lit start order-page');
  assert.match(both.out, /more than one open plan is named order-page: plans\/2027-01-01-order-page\.md, plans\/2027-01-02-order-page\.md; nothing started/u);
  assert.equal(both.run, null);
  // A task in words, or a word no open plan has for a name, is a task as before.
  for (const prompt of ['lit start order-page tests first', 'lit start checkout']) {
    const { out, run } = start(two, prompt);
    assert.doesNotMatch(out, /The typed command is the approval|nothing started/u, prompt);
    assert.equal(run, null, prompt);
  }
});
