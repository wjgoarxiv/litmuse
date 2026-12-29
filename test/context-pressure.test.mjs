// M03 `lit-handoff auto on <percent> [compact]`, off, status; M06 the context-pressure notice. Both read Muse's own
// session log (its estimate of the last prompt) and model catalog; a hook payload carries no usage.
import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOOKS = join(dirname(fileURLToPath(import.meta.url)), '..', 'plugin', 'hooks');
const SESSION = '0193a1b2-c3d4-7abc-8def-0123456789ab';

function world() {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-ctx-')));
  const ws = join(base, 'work');
  const env = { ...process.env, HOME: base, XDG_DATA_HOME: join(base, 'data'), XDG_STATE_HOME: join(base, 'state') };
  delete env.LITMUSE_SESSION_STORE;
  const made = new Date(Number.parseInt('0193a1b2c3d4', 16)).toISOString().slice(0, 10).split('-');
  const log = join(env.XDG_DATA_HOME, 'muse', 'sessions', ...made, SESSION);
  const catalog = join(env.XDG_DATA_HOME, 'muse', 'model-catalog');
  for (const dir of [log, catalog, join(ws, 'plans')]) mkdirSync(dir, { recursive: true });
  writeFileSync(join(catalog, 'p.json'), JSON.stringify({ rows: [{ visibility: 'visible', context_limit: 1000 }] }));
  const call = (tokens) => ({ payload_type: 'runtime.session', payload: { kind: 'run', event: { kind: 'model_completed', estimated_prompt_tokens: tokens } } });
  const rows = [];
  const add = (...more) => { rows.push(...more); writeFileSync(join(log, 'session.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n')); };
  const hook = (name, payload) => {
    const r = spawnSync(process.execPath, [join(HOOKS, `${name}.mjs`)], { input: JSON.stringify({ cwd: ws, session_id: SESSION, ...payload }), cwd: ws, encoding: 'utf8', env, timeout: 60_000 });
    let ctx = '';
    try { ctx = JSON.parse(r.stdout).hookSpecificOutput.additionalContext; } catch { ctx = ''; }
    return { code: r.status, stderr: r.stderr, ctx };
  };
  let turns = 0;
  const prompt = (text) => hook('user-prompt-submit', { prompt: text, turn_id: `t${turns += 1}` });
  const stop = () => hook('stop', { turn_id: `s${turns += 1}` });
  return { base, ws, env, call, add, hook, prompt, stop };
}

test('M03 `lit-handoff auto on` needs a percent; on/off/status answer in one line', () => {
  const w = world();
  assert.match(w.prompt('lit-handoff auto on').ctx, /needs a percent[^]*nothing changed/);
  assert.equal(existsSync(join(w.ws, '.litmuse', 'handoff', 'auto.json')), false, 'nothing was saved');
  assert.match(w.prompt('lit-handoff auto on 150').ctx, /needs a percent/);
  assert.match(w.prompt('lit-handoff auto on 60').ctx, /Automatic handoff is on at 60%/);
  assert.match(w.prompt('lit handoff auto status').ctx, /on at 60%/);
  assert.match(w.prompt('lit-handoff auto on 60 compact').ctx, /cannot start a compaction[^]*\/compact/);
  assert.match(w.prompt('lit-handoff auto off').ctx, /Automatic handoff is off/);
  assert.match(w.prompt('lit-handoff auto status').ctx, /is off/);
});

test('M03 at the percent the Stop hook asks for one handoff per crossing, and saves the snapshot', () => {
  const w = world();
  w.prompt('lit-handoff auto on 60');
  w.add(w.call(500));
  assert.equal(w.stop().code, 0, 'below the percent nothing happens');
  w.add(w.call(610));
  const due = w.stop();
  assert.equal(due.code, 2);
  assert.match(due.stderr, /context is 61% full \(automatic handoff at 60%\)/);
  assert.match(due.stderr, /\/compact/);
  assert.ok(existsSync(join(w.ws, '.litmuse', 'handoff', 'latest.md')), 'the snapshot was written');
  w.add(w.call(700));
  assert.equal(w.stop().code, 0, 'no second request for the same crossing');
});

test('M06 a host context-limit record raises the reread notice once; words in a prompt never do', () => {
  const w = world();
  assert.doesNotMatch(w.prompt('we hit the context limit yesterday, carry on').ctx, /reread/i, 'user words are not pressure');
  w.add({ payload_type: 'runtime.session', payload: { kind: 'run', event: { kind: 'model_failed', error: 'API error 400: prompt is too long for the context window' } } });
  assert.match(w.prompt('carry on').ctx, /Context pressure: Muse recorded[^]*HANDOFF\.md[^]*plan/);
  assert.doesNotMatch(w.prompt('and the next thing').ctx, /Context pressure/, 'said once per record');
  w.add({ payload_type: 'runtime.session', payload: { kind: 'message', role: 'assistant', text: 'the context limit is near' } });
  assert.doesNotMatch(w.prompt('one more').ctx, /Context pressure/, 'a message record is not a host record');
});

// `muse resume <id>` typed in another folder: the same session goes on there, and SessionStart says so.
test('a session resumed in another folder is not asked for a second handoff', () => {
  const w = world();
  mkdirSync(join(w.env.XDG_DATA_HOME, 'litmuse'), { recursive: true });
  writeFileSync(join(w.env.XDG_DATA_HOME, 'litmuse', 'config.json'), JSON.stringify({ autoHandoffDefault: 60 }));
  const [other, helper] = ['other', 'helper'].map((name) => join(w.base, name));
  for (const dir of [other, helper]) mkdirSync(dir);
  w.hook('session-start', { source: 'startup' });
  w.add(w.call(610));
  const due = w.stop();
  assert.equal(due.code, 2);
  assert.ok(due.stderr.includes(`\`session: ${SESSION}\``), 'the note says whose it is');
  w.hook('session-start', { source: 'startup', cwd: helper, agent_id: 'a1' });
  w.hook('session-start', { source: 'resume', cwd: other });
  w.add(w.call(700));
  assert.equal(w.hook('stop', { cwd: other, turn_id: 'o1' }).code, 0, 'asked before the move');
  w.hook('session-start', { source: 'resume' });
  assert.equal(w.stop().code, 0, 'nor after the way back');
});

test('a crossing in the folder a session moved to is asked once there', () => {
  const w = world();
  mkdirSync(join(w.env.XDG_DATA_HOME, 'litmuse'), { recursive: true });
  writeFileSync(join(w.env.XDG_DATA_HOME, 'litmuse', 'config.json'), JSON.stringify({ autoHandoffDefault: 60 }));
  const other = join(w.base, 'other');
  mkdirSync(other);
  w.hook('session-start', { source: 'startup' });
  w.hook('session-start', { source: 'resume', cwd: other });
  w.add(w.call(610));
  assert.equal(w.hook('stop', { cwd: other, turn_id: 'o1' }).code, 2);
  w.hook('session-start', { source: 'resume' });
  assert.equal(w.stop().code, 0, 'the crossing asked there counts back here');
});
