import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { sessionPath, writeSession } from '../plugin/hooks/lib/common.mjs';
import { zeroTouchShell } from '../plugin/hooks/lib/zero-touch.mjs';

// The guard trusts a script that is older than the run. A clock that is set back makes a script the run has just written
// look older, so from then on every script the run starts is read, also after the clock has caught up. The real hooks run
// with a preload that moves their `Date`; the files keep the real time.
const HOOKS = fileURLToPath(new URL('../plugin/hooks/', import.meta.url));
const PUSH = "import { spawnSync } from 'node:child_process';\nspawnSync('git', ['push']);\n";
const MINUTE = 60_000;

function started(t, ahead, autonomy = 'zero-touch') {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'lmu-clock-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const root = join(base, 'project');
  const home = join(base, 'home');
  for (const dir of [join(root, 'plans'), home, join(base, 'data', 'litmuse')]) mkdirSync(dir, { recursive: true });
  writeFileSync(join(root, 'plans', 'p.md'), '# P\n\nStatus: approved\n\n## Todos\n\n- [ ] 1. First\n');
  writeFileSync(join(root, 'old.mjs'), PUSH);
  writeFileSync(join(root, '.gitignore'), 'plans/\n.litmuse/\n');
  const git = (...args) => execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...args], { cwd: root });
  git('init', '-q', '-b', 'main');
  git('add', '-A');
  git('commit', '-q', '-m', 'base');
  writeFileSync(join(base, 'data', 'litmuse', 'config.json'), `${JSON.stringify({ autonomy })}\n`);
  const clock = join(base, 'clock.mjs');
  writeFileSync(clock, 'const real = Date; const by = Number(process.env.TEST_CLOCK_BY);\nglobalThis.Date = class extends real { constructor(...a) { super(...(a.length ? a : [real.now() + by])); } static now() { return real.now() + by; } };\n');
  const env = { ...process.env, HOME: home, USERPROFILE: home, XDG_DATA_HOME: join(base, 'data'), XDG_STATE_HOME: join(base, 'state'), XDG_CONFIG_HOME: join(home, '.config'), XDG_CACHE_HOME: join(home, '.cache'), NODE_OPTIONS: `--import ${pathToFileURL(clock)}` };
  const hook = (by, name, payload) => spawnSync(process.execPath, [join(HOOKS, `${name}.mjs`)], { cwd: root, env: { ...env, TEST_CLOCK_BY: String(by) }, encoding: 'utf8', input: JSON.stringify({ session_id: 'clock', cwd: root, ...payload }) });
  const state = () => JSON.parse(readFileSync(sessionPath(root, 'clock', env), 'utf8'));
  const record = () => state().run;
  const save = (next) => {
    const before = process.env.XDG_STATE_HOME;
    process.env.XDG_STATE_HOME = env.XDG_STATE_HOME;
    try { writeSession({ session_id: 'clock', cwd: root }, next); } finally { process.env.XDG_STATE_HOME = before; }
  };
  hook(ahead, 'user-prompt-submit', { prompt: 'lit start plans/p.md', turn_id: 't1' });
  assert.equal(record().autonomy, autonomy);
  return {
    root, env, state, record, save,
    put: (name) => writeFileSync(join(root, name), PUSH),
    bash: (by, command) => hook(by, 'pre-tool-use', { tool_name: 'bash', tool_input: { command } }).status,
    write: (by, path) => hook(by, 'pre-tool-use', { tool_name: 'write_file', tool_input: { path, content: PUSH } }).status,
  };
}

test('a script written while the clock is behind is read, not trusted by its age', (t) => {
  const p = started(t, MINUTE);
  p.put('a.mjs');
  assert.equal(p.bash(0, 'node a.mjs'), 2);
});

for (const autonomy of ['zero-touch', 'ask']) {
  test(`it stays read after the clock has passed the start again, when a file tool saw the clock behind (${autonomy})`, (t) => {
    const p = started(t, MINUTE, autonomy);
    assert.equal(p.write(0, 'a.mjs'), 0);
    p.put('a.mjs');
    assert.equal(p.bash(2 * MINUTE, 'node a.mjs'), 2);
  });
}

test('a hook that read the run record before the clock was noted does not take the note away', (t) => {
  const p = started(t, MINUTE);
  const stale = p.state();
  assert.equal(p.bash(0, 'git status'), 0);
  assert.equal(p.record().clockBack, true);
  p.save(stale);
  assert.equal(p.record().clockBack, true);
});

test('with a steady clock a script from before the run is still trusted, and nothing is recorded', (t) => {
  const p = started(t, 0);
  assert.equal(p.bash(0, 'node old.mjs'), 0);
  assert.equal(p.record().clockBack, undefined);
});

test('after the clock was set back nothing counts as made by the run, so a folder the restore point leaves out stays', (t) => {
  const p = started(t, 0);
  const since = Date.now();
  spawnSync('sleep', ['0.05']);
  mkdirSync(join(p.root, 'data', 'raw'), { recursive: true });
  const judge = (clockBack) => zeroTouchShell('rm -rf data/raw', { cwd: p.root, root: p.root, env: p.env, since, clockBack, charter: [], leftOut: ['data'], largeIn: [] });
  assert.equal(judge(false), null);
  assert.match(judge(true) ?? 'ran', /restore point/u);
});

test("a start time that cannot be read makes nothing the run's own: no delete, no trusted script", (t) => {
  const p = started(t, 0);
  mkdirSync(join(p.root, 'data', 'raw'), { recursive: true });
  for (const since of [undefined, null, Number.NaN]) {
    assert.match(zeroTouchShell('rm -rf data/raw', { cwd: p.root, root: p.root, env: p.env, since, charter: [], leftOut: ['data'], largeIn: [] }) ?? 'ran', /restore point/u, String(since));
  }
  const state = p.state();
  state.run.startedAt = null;
  state.run.checkpoint.left_out = ['data'];
  p.save(state);
  assert.equal(p.bash(0, 'rm -rf data/raw'), 2);
  assert.equal(p.bash(0, 'node old.mjs'), 2);
});
