import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sessionPath } from '../plugin/hooks/lib/common.mjs';
import { consentIsLive, readGoalRecord } from '../plugin/hooks/lib/goal.mjs';
import { proposeGoal } from '../plugin/skills/lit-plan/scripts/goal-propose.mjs';

// The answer words through the real hook scripts: `go` answers the plan question as `yes` does, `lit approve` runs
// exactly the list the user was shown (newest first on screen, parked order when it runs), `lit deny` counts what it
// cleared, and `lit cancel` closes the run it finds and says so in one line.

const HERE = dirname(fileURLToPath(import.meta.url));
const HOOKS = join(HERE, '..', 'plugin', 'hooks');
const PROPOSE = join(HERE, '..', 'plugin', 'skills', 'lit-plan', 'scripts', 'goal-propose.mjs');

function hook(name, payload, cwd) {
  const r = spawnSync(process.execPath, [join(HOOKS, `${name}.mjs`)], { input: JSON.stringify(payload), cwd, encoding: 'utf8', env: process.env, timeout: 60_000 });
  let ctx = '';
  try { ctx = JSON.parse(r.stdout).hookSpecificOutput.additionalContext; } catch { ctx = ''; }
  return { code: r.status, stdout: r.stdout, stderr: r.stderr, ctx };
}
let n = 0;
const prompt = (ws, sid, text, cwd = ws) => { n += 1; return hook('user-prompt-submit', { prompt: text, session_id: sid, turn_id: `t${n}`, cwd }, ws); };
const stop = (ws, sid) => hook('stop', { session_id: sid, turn_id: 'stop', cwd: ws }, ws);
const bash = (ws, sid, command) => hook('pre-tool-use', { tool_name: 'bash', tool_input: { command }, session_id: sid, cwd: ws }, ws);
const state = (ws, sid) => {
  try { return JSON.parse(readFileSync(sessionPath(ws, sid), 'utf8')); } catch { return null; }
};
const wrapUp = (ws, sid) => { stop(ws, sid); stop(ws, sid); return stop(ws, sid); };

const PLAN = '# Plan\n\nStatus: approved\n\n## Todos\n\n- [ ] 1. Build\n- [ ] 2. Docs\n';
function workspace({ git = false, shared = false, plan = PLAN } = {}) {
  const ws = realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-words-')));
  mkdirSync(join(ws, 'plans'));
  mkdirSync(join(ws, 'src'));
  writeFileSync(join(ws, 'src', 'a.mjs'), 'export const a = 1;\n');
  if (git) mkdirSync(join(ws, '.git'));
  const out = shared ? realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-words-out-'))) : null;
  writeFileSync(join(ws, 'plans', 'p.md'), out ? plan.replace('Status: approved\n', `Status: approved\nScope roots: ${out} (read)\n`) : plan);
  return shared ? { ws, out } : ws;
}

// --- go ------------------------------------------------------------------------------------------------------

test('go answers the plan question as yes does: the same record starts the run', () => {
  const ws = workspace();
  proposeGoal({ cwd: ws, planArg: 'plans/p.md', sessionId: 'go1' });
  const r = prompt(ws, 'go1', 'go');
  assert.match(r.ctx, /LIT IGNITED · start-work/);
  assert.match(r.ctx, /Plan: plans\/p\.md/);
  assert.equal(state(ws, 'go1').run.status, 'active');
  assert.equal(state(ws, 'go1').run.plan, 'plans/p.md');
  assert.equal(consentIsLive(readGoalRecord(ws, 'consent')), false, 'the question is used up');
});

test('go works after an interview answer cleared the lit-plan route, and after a compaction', () => {
  const ws = workspace();
  prompt(ws, 'go2', 'lit plan add a flag');
  prompt(ws, 'go2', 'the flag is called --fast');
  proposeGoal({ cwd: ws, planArg: 'plans/p.md', sessionId: 'go2' });
  hook('session-start', { hook_event_name: 'SessionStart', source: 'compact', session_id: 'go2', cwd: ws }, ws);
  assert.match(prompt(ws, 'go2', 'go').ctx, /LIT IGNITED · start-work/);
  assert.equal(state(ws, 'go2').run.plan, 'plans/p.md');
});

test('go finds a question goal-propose asked from a nested checkout (workdir or a leading cd)', () => {
  for (const [sid, input] of [['go3a', (cmd) => ({ command: cmd, workdir: 'sub' })], ['go3b', (cmd) => ({ command: `cd sub && ${cmd}` })]]) {
    const ws = workspace({ git: true });
    mkdirSync(join(ws, 'sub', 'plans'), { recursive: true });
    writeFileSync(join(ws, 'sub', '.git'), 'gitdir: /elsewhere\n');
    writeFileSync(join(ws, 'sub', 'plans', 'n.md'), PLAN);
    proposeGoal({ cwd: join(ws, 'sub'), planArg: 'plans/n.md' });
    hook('post-tool-use', { tool_name: 'bash', tool_input: input(`node ${PROPOSE} plans/n.md`), session_id: sid, cwd: ws }, ws);
    const r = prompt(ws, sid, 'go');
    assert.match(r.ctx, /LIT IGNITED · start-work/, sid);
    assert.equal(state(ws, sid).run.plan, 'sub/plans/n.md', sid);
  }
});

test('a refused start keeps the question, so the same go works once the reason is gone', () => {
  const ws = workspace({ plan: PLAN.replaceAll('- [ ]', '- [x]') });
  proposeGoal({ cwd: ws, planArg: 'plans/p.md', sessionId: 'go4' });
  assert.match(prompt(ws, 'go4', 'go').ctx, /Work not started and no goal set: plans\/p\.md has no open row/);
  assert.ok(consentIsLive(readGoalRecord(ws, 'consent')), 'the refusal kept the question');
  writeFileSync(join(ws, 'plans', 'p.md'), PLAN);
  assert.match(prompt(ws, 'go4', 'go').ctx, /LIT IGNITED · start-work/);
});

test('go with nothing waiting gives one line naming the plan to type and starts nothing', () => {
  const ws = workspace();
  const r = prompt(ws, 'go5', 'go');
  assert.match(r.ctx, /LitMuse go: no plan is waiting for approval in this session; type `lit start plans\/p\.md` to start it\./);
  assert.equal(state(ws, 'go5')?.run ?? null, null, 'no run started');
  const empty = realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-words-empty-')));
  assert.match(prompt(empty, 'go6', 'go').ctx, /LitMuse go: no plan is waiting for approval in this session; write one with `lit plan <task>`/);
});

test('go never answers another session\'s question', () => {
  const ws = workspace();
  proposeGoal({ cwd: ws, planArg: 'plans/p.md', sessionId: 'someone-else' });
  prompt(ws, 'go7', 'go');
  assert.equal(state(ws, 'go7')?.run ?? null, null);
  assert.ok(consentIsLive(readGoalRecord(ws, 'consent')));
});

// --- lit approve ---------------------------------------------------------------------------------------------

test('lit approve shows the list newest first and runs it in parked order', () => {
  const { ws, out } = workspace({ shared: true });
  prompt(ws, 'ap1', 'lit start plans/p.md');
  bash(ws, 'ap1', `mkdir -p ${out}/dir`);
  bash(ws, 'ap1', `touch ${out}/dir/one.txt`);
  const inbox = wrapUp(ws, 'ap1').stderr;
  const lines = inbox.split('\n').filter((l) => /^\d+\. \[B\]/.test(l));
  assert.match(lines[0], /^1\. \[B\] `touch /, 'the newest step is listed first');
  assert.match(lines[1], /^2\. \[B\] `mkdir -p /);
  const r = prompt(ws, 'ap1', 'lit approve');
  assert.match(r.ctx, /ran 2 of 2 listed \[B\] steps/);
  assert.ok(existsSync(join(out, 'dir', 'one.txt')), 'mkdir ran before touch');
});

test('lit approve runs nothing when a step was parked after the shown list, and shows the list as it is now', () => {
  const { ws, out } = workspace({ shared: true });
  prompt(ws, 'ap2', 'lit start plans/p.md');
  bash(ws, 'ap2', `touch ${out}/shown.txt`);
  wrapUp(ws, 'ap2');
  bash(ws, 'ap2', `touch ${out}/late.txt`);
  const r = prompt(ws, 'ap2', 'lit approve');
  assert.match(r.ctx, /ran nothing: 1 \[B\] step was parked after the list you answered/);
  assert.match(r.ctx, /late\.txt/);
  assert.equal(existsSync(join(out, 'shown.txt')), false);
  assert.equal(existsSync(join(out, 'late.txt')), false);
  prompt(ws, 'ap2', 'lit approve');
  assert.ok(existsSync(join(out, 'shown.txt')) && existsSync(join(out, 'late.txt')), 'the redrawn list runs whole');
});

test('lit approve drops a step whose named file changed since it was parked, and names it', () => {
  const { ws, out } = workspace({ shared: true });
  prompt(ws, 'ap3', 'lit start plans/p.md');
  bash(ws, 'ap3', `cp src/a.mjs ${out}/copy.mjs`);
  bash(ws, 'ap3', `touch ${out}/ok.txt`);
  wrapUp(ws, 'ap3');
  writeFileSync(join(ws, 'src', 'a.mjs'), 'export const a = 2; // changed after parking\n');
  const r = prompt(ws, 'ap3', 'lit approve');
  assert.equal(existsSync(join(out, 'copy.mjs')), false, 'the stale copy did not run');
  assert.ok(existsSync(join(out, 'ok.txt')), 'the fresh step ran');
  assert.match(r.ctx, /dropped 1 stale step, not run, because a file it names changed after it was parked: `cp src\/a\.mjs .*copy\.mjs` \(`src\/a\.mjs`\)/);
  assert.equal(state(ws, 'ap3').run.parked.length, 0);
});

test('lit approve and lit approve x with no run open start nothing and say nothing is parked', () => {
  const ws = workspace();
  for (const [word, sid] of [['lit approve', 'ap4'], ['lit approve x', 'ap5']]) {
    const r = prompt(ws, sid, word);
    assert.match(r.ctx, new RegExp(`no start-work run is open in this session, so \`${word}\` ran nothing: nothing is parked\\.`), word);
    assert.doesNotMatch(r.ctx, /LIT IGNITED/, word);
    assert.equal(state(ws, sid)?.run ?? null, null, word);
  }
});

// --- lit deny ------------------------------------------------------------------------------------------------

test('lit deny says how many steps it cleared; with no run it clears 0 and starts nothing', () => {
  const ws = workspace();
  prompt(ws, 'dn1', 'lit start plans/p.md');
  bash(ws, 'dn1', 'git push origin a');
  bash(ws, 'dn1', 'git push origin b');
  assert.match(prompt(ws, 'dn1', 'lit deny').ctx, /Dropped 2 parked step/);
  const none = workspace();
  const r = prompt(none, 'dn2', 'lit deny');
  assert.match(r.ctx, /no start-work run is open in this session, so `lit deny` cleared 0 parked steps/);
  assert.doesNotMatch(r.ctx, /LIT IGNITED/);
  assert.equal(state(none, 'dn2')?.run ?? null, null);
});

// --- lit cancel ----------------------------------------------------------------------------------------------

test('lit cancel closes the run, clears the inbox, lifts the guard and says what it closed in one line', () => {
  const ws = workspace();
  prompt(ws, 'cn1', 'lit start plans/p.md');
  bash(ws, 'cn1', 'git push origin main');
  const r = prompt(ws, 'cn1', 'lit cancel');
  assert.match(r.ctx, /LitMuse start-work cancelled the run of `plans\/p\.md`: its guard is off and 1 parked step was cleared, none ran\./);
  const s = state(ws, 'cn1');
  assert.equal(s.run.status, 'cancelled');
  assert.deepEqual(s.run.parked, []);
  assert.equal(bash(ws, 'cn1', 'git push origin main').code, 0, 'the guard is off on the next call');
});

test('lit cancel from a nested folder closes the run the project holds (git root and plain folder)', () => {
  for (const git of [true, false]) {
    const ws = workspace({ git });
    mkdirSync(join(ws, 'deep', 'er'), { recursive: true });
    const sid = git ? 'cn2g' : 'cn2p';
    prompt(ws, sid, 'lit start plans/p.md');
    const r = prompt(ws, sid, 'lit cancel', join(ws, 'deep', 'er'));
    assert.match(r.ctx, /cancelled the run of `plans\/p\.md`/, `git=${git}`);
    assert.equal(state(ws, sid).run.status, 'cancelled', `git=${git}`);
  }
});

test('lit cancel with nothing open says where it looked and starts no loop', () => {
  const ws = workspace();
  const r = prompt(ws, 'cn3', 'lit cancel');
  assert.match(r.ctx, /LitMuse start-work: no run is open in this session \(looked in .* and the folders above it\), so nothing was closed\./);
  assert.doesNotMatch(r.ctx, /LIT IGNITED/);
});

test('lit cancel drops a goal the yes armed but the model has not set yet', () => {
  const ws = workspace({ plan: `${PLAN}\ngoal: native\n\n## Done when\n\n- check: \`node check.mjs\`\n` });
  writeFileSync(join(ws, 'check.mjs'), 'process.exit(1);\n');
  const { consent } = proposeGoal({ cwd: ws, planArg: 'plans/p.md', sessionId: 'cn4' });
  assert.match(prompt(ws, 'cn4', 'yes').ctx, /call create_goal/);
  assert.equal(readGoalRecord(ws, 'intent').condition, consent.condition);
  prompt(ws, 'cn4', 'lit cancel');
  assert.equal(readGoalRecord(ws, 'intent'), null);
  assert.equal(hook('pre-tool-use', { tool_name: 'create_goal', tool_input: { objective: consent.condition }, session_id: 'cn4', cwd: ws }, ws).code, 2, 'the armed goal can no longer be set');
});
