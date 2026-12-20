// The install dial keeps one user-level default for the automatic handoff percent (`autoHandoffDefault` in LitMuse's
// config.json). Precedence: a project's own `lit-handoff auto ...` (an explicit off too), then the user default, then off.
// Every reader goes through plugin/hooks/lib/auto-handoff.mjs, so the Stop hook, the card, `config` and doctor agree.
import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { autoHandoffState, readAutoHandoff } from '../plugin/hooks/lib/auto-handoff.mjs';
import { doctor } from '../lib/doctor.mjs';
import { install } from '../lib/install.mjs';
import { cardFacts } from '../lib/card-facts.mjs';
import { collect, sandbox } from './helpers.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const HOOKS = join(ROOT, 'plugin', 'hooks');
const BIN = join(ROOT, 'bin', 'litmuse.mjs');
const SESSION = '0193a1b2-c3d4-7abc-8def-0123456789ab';

// A private data home, a project folder and Muse's session log for one session.
function world(userConfig) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-dial-')));
  const ws = join(base, 'work');
  const env = { ...process.env, HOME: base, XDG_DATA_HOME: join(base, 'data'), XDG_STATE_HOME: join(base, 'state'), XDG_CONFIG_HOME: join(base, 'config') };
  delete env.LITMUSE_SESSION_STORE;
  const made = new Date(Number.parseInt('0193a1b2c3d4', 16)).toISOString().slice(0, 10).split('-');
  const log = join(env.XDG_DATA_HOME, 'muse', 'sessions', ...made, SESSION);
  const catalog = join(env.XDG_DATA_HOME, 'muse', 'model-catalog');
  for (const dir of [log, catalog, join(ws, 'plans'), join(env.XDG_DATA_HOME, 'litmuse')]) mkdirSync(dir, { recursive: true });
  writeFileSync(join(catalog, 'p.json'), JSON.stringify({ rows: [{ visibility: 'visible', context_limit: 1000 }] }));
  const config = join(env.XDG_DATA_HOME, 'litmuse', 'config.json');
  if (userConfig !== undefined) writeFileSync(config, typeof userConfig === 'string' ? userConfig : `${JSON.stringify(userConfig)}\n`);
  const rows = [];
  const fill = (tokens) => {
    rows.push({ payload_type: 'runtime.session', payload: { kind: 'run', event: { kind: 'model_completed', estimated_prompt_tokens: tokens } } });
    writeFileSync(join(log, 'session.jsonl'), rows.map((r) => JSON.stringify(r)).join('\n'));
  };
  const hook = (name, payload) => {
    const r = spawnSync(process.execPath, [join(HOOKS, `${name}.mjs`)], { input: JSON.stringify({ cwd: ws, session_id: SESSION, ...payload }), cwd: ws, encoding: 'utf8', env, timeout: 60_000 });
    let ctx = '';
    try { ctx = JSON.parse(r.stdout).hookSpecificOutput.additionalContext; } catch { ctx = ''; }
    return { code: r.status, stderr: r.stderr, ctx };
  };
  let turns = 0;
  const prompt = (text) => hook('user-prompt-submit', { prompt: text, turn_id: `t${turns += 1}` });
  const stop = () => hook('stop', { turn_id: `s${turns += 1}` });
  const cli = (...args) => spawnSync(process.execPath, [BIN, ...args], { cwd: ws, env, encoding: 'utf8', input: '' });
  return { base, ws, env, config, fill, hook, prompt, stop, cli, project: join(ws, '.litmuse', 'handoff', 'auto.json') };
}

const read = (w) => autoHandoffState({ cwd: w.ws }, w.env);

test('nothing set: off, from the product default', () => {
  const w = world();
  assert.deepEqual(read(w), { state: 'off', source: 'default' });
  assert.equal(readAutoHandoff({ cwd: w.ws }, w.env), null);
});

test('the user default turns it on in a project that has no setting of its own', () => {
  const w = world({ autoHandoffDefault: 70 });
  assert.deepEqual(read(w), { state: 'on', percent: 70, compact: false, source: 'user' });
  assert.deepEqual(readAutoHandoff({ cwd: w.ws }, w.env), { percent: 70, compact: false, source: 'user' });
  assert.deepEqual(readAutoHandoff({ cwd: w.ws }, w.env)?.percent, 70, 'the card, the status reader and the Stop hook read this one');
});

test('a stored user "off" is off, and says it came from the user default', () => {
  const w = world({ autoHandoffDefault: 'off' });
  assert.deepEqual(read(w), { state: 'off', source: 'user' });
  assert.equal(readAutoHandoff({ cwd: w.ws }, w.env), null);
});

test('a project setting beats the user default, and an explicit project off beats it too', () => {
  const w = world({ autoHandoffDefault: 70 });
  assert.match(w.prompt('lit-handoff auto on 55').ctx, /on at 55%/);
  assert.deepEqual(read(w), { state: 'on', percent: 55, compact: false, source: 'project' });
  assert.match(w.prompt('lit-handoff auto off').ctx, /Automatic handoff is off for this project/);
  assert.ok(existsSync(w.project), 'an explicit off is kept as a choice, not as a missing file');
  assert.deepEqual(read(w), { state: 'off', source: 'project' });
  assert.equal(readAutoHandoff({ cwd: w.ws }, w.env), null);
  assert.match(w.prompt('lit-handoff auto status').ctx, /off for this project/);
  // The other project, which never typed anything, still follows the default.
  const other = mkdtempSync(join(tmpdir(), 'litmuse-dial-other-'));
  assert.equal(autoHandoffState({ cwd: other }, w.env).percent, 70);
});

test('the Stop hook follows the user default, a project off silences it, a project percent wins', () => {
  const w = world({ autoHandoffDefault: 70 });
  w.fill(650);
  assert.equal(w.stop().code, 0, 'below the default nothing happens');
  w.fill(720);
  const due = w.stop();
  assert.equal(due.code, 2);
  assert.match(due.stderr, /context is 72% full \(automatic handoff at 70%\)/);

  const off = world({ autoHandoffDefault: 70 });
  off.prompt('lit-handoff auto off');
  off.fill(900);
  assert.equal(off.stop().code, 0, 'an explicit project off wins over the default');

  const own = world({ autoHandoffDefault: 70 });
  own.prompt('lit-handoff auto on 90');
  own.fill(800);
  assert.equal(own.stop().code, 0, 'the project percent, not the default, decides');
  own.fill(920);
  assert.match(own.stop().stderr, /automatic handoff at 90%/);
});

test('status says where the value comes from', () => {
  const w = world({ autoHandoffDefault: 70 });
  assert.match(w.prompt('lit-handoff auto status').ctx, /on at 70%[^]*your default[^]*every project/);
  const none = world();
  assert.match(none.prompt('lit-handoff auto status').ctx, /is off for this project/);
  const user = world({ autoHandoffDefault: 'off' });
  assert.match(user.prompt('lit-handoff auto status').ctx, /off[^]*your default/);
  const mine = world();
  mine.prompt('lit-handoff auto on 60');
  assert.match(mine.prompt('lit-handoff auto status').ctx, /on at 60%[^]*this project/);
});

test('a user value that does not add up fails closed and is named, never guessed', () => {
  for (const bad of [150, 0, -3, 3.5, 'banana', '80', null, true, [60], {}]) {
    const w = world({ autoHandoffDefault: bad });
    assert.deepEqual(read(w), { state: 'invalid', source: 'user' }, JSON.stringify(bad));
    assert.deepEqual(readAutoHandoff({ cwd: w.ws }, w.env), { invalid: true, source: 'user' });
    w.fill(990);
    assert.equal(w.stop().code, 0, 'a bad default never fires a handoff');
    assert.match(w.prompt('lit-handoff auto status').ctx, /does not add up/);
  }
  const w = world({ autoHandoffDefault: 150 });
  w.prompt('lit-handoff auto on 60');
  assert.equal(read(w).percent, 60, 'a project setting still wins over a bad default');
});

test('a user file that is a link, too large, not JSON or not an object is ignored', () => {
  const link = world();
  const target = join(link.base, 'elsewhere.json');
  writeFileSync(target, JSON.stringify({ autoHandoffDefault: 70 }));
  symlinkSync(target, link.config);
  assert.deepEqual(read(link), { state: 'off', source: 'default' }, 'symlinked');
  const big = world(`${JSON.stringify({ autoHandoffDefault: 70, pad: 'x'.repeat(70_000) })}\n`);
  assert.deepEqual(read(big), { state: 'off', source: 'default' }, 'oversized');
  for (const [name, text] of [['not JSON', '{ nope'], ['an array', '[70]'], ['a number', '70'], ['null', 'null']]) {
    assert.deepEqual(read(world(text)), { state: 'off', source: 'default' }, name);
  }
  const dir = world();
  mkdirSync(dir.config);
  assert.deepEqual(read(dir), { state: 'off', source: 'default' }, 'a folder is not a file');
});

test('a malformed project file stays invalid and does not fall back to the user default', () => {
  const w = world({ autoHandoffDefault: 70 });
  mkdirSync(dirname(w.project), { recursive: true });
  writeFileSync(w.project, '{ nope');
  assert.deepEqual(read(w), { state: 'invalid', source: 'project' });
  w.fill(990);
  assert.equal(w.stop().code, 0);
});

test('the card gets the default through the same reader', () => {
  const w = world({ autoHandoffDefault: 70 });
  const facts = cardFacts({ cwd: w.ws, card: { session: null, active: false, route: null }, env: w.env });
  assert.equal(facts.handoff?.percent, 70);
  const off = world({ autoHandoffDefault: 70 });
  off.prompt('lit-handoff auto off');
  assert.equal(cardFacts({ cwd: off.ws, card: { session: null, active: false, route: null }, env: off.env }).handoff, null);
});

test('config autoHandoffDefault lists, saves and checks its value, and autoHandoff shows what is in force', () => {
  const w = world();
  assert.match(w.cli('config').stdout, /autoHandoffDefault\s+off\s+\(off, 1-99\)/);
  assert.equal(existsSync(w.config), false, 'listing writes nothing');
  const set = w.cli('config', 'autoHandoffDefault', '75');
  assert.equal(set.status, 0, set.stderr);
  assert.match(set.stdout, /^AUTOHANDOFFDEFAULT: 75/m);
  assert.equal(JSON.parse(readFileSync(w.config, 'utf8')).autoHandoffDefault, 75, 'a number, so the hook reads it');
  assert.match(w.cli('config').stdout, /autoHandoffDefault\s+75/);
  assert.match(w.cli('config').stdout, /^autoHandoff\s+75/m, 'the project key shows the value in force here');
  assert.equal(w.cli('config', 'autoHandoffDefault', 'off').status, 0);
  assert.equal(JSON.parse(readFileSync(w.config, 'utf8')).autoHandoffDefault, 'off');
  for (const bad of ['0', '100', 'x', '7.5', '']) {
    const r = w.cli('config', 'autoHandoffDefault', bad);
    assert.equal(r.status, 64, bad);
    assert.equal(JSON.parse(readFileSync(w.config, 'utf8')).autoHandoffDefault, 'off', 'a wrong value changes nothing');
  }
  w.cli('config', 'autoHandoffDefault', '75');
  assert.equal(w.cli('config', 'autoHandoff', 'off').status, 0);
  assert.match(w.cli('config').stdout, /^autoHandoff\s+off/m, 'a typed project off wins here');
  assert.match(w.cli('config').stdout, /autoHandoffDefault\s+75/);
});

test('doctor says what is in force and where it comes from', async () => {
  const w = world({ autoHandoffDefault: 70 });
  const { env } = sandbox();
  env.XDG_DATA_HOME = w.env.XDG_DATA_HOME;
  env.HOME = w.base;
  const keep = process.cwd();
  process.chdir(w.ws);
  try {
    await install({ env, flags: { yes: true, approve: true }, interactive: false, print: () => {} });
    const out = collect();
    await doctor({ env, flags: {}, print: out.print });
    const line = out.text().split('\n').find((l) => l.startsWith('INFO auto handoff: '));
    assert.ok(line, out.text());
    assert.match(line, /on at 70%/);
    assert.match(line, /your default/);
  } finally {
    process.chdir(keep);
  }
});
