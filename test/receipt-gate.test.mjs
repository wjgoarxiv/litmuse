// Q01 receipt gate (off, shadow, enforce; default shadow) and Q02 verifyNudge (on, off; default off), read at Stop from
// LitMuse's own record of code edits and check runs.
import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sessionPath } from '../plugin/hooks/lib/common.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const HOOKS = join(ROOT, 'plugin', 'hooks');

function world(config = {}) {
  const ws = realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-receipt-')));
  const env = { ...process.env, HOME: ws, XDG_DATA_HOME: join(ws, 'd'), XDG_STATE_HOME: join(ws, 's'), LITMUSE_SESSION_STORE: join(ws, 'none') };
  mkdirSync(join(ws, 'd', 'litmuse'), { recursive: true });
  writeFileSync(join(ws, 'd', 'litmuse', 'config.json'), JSON.stringify(config));
  writeFileSync(join(ws, 'package.json'), JSON.stringify({ scripts: { test: 'node --test' } }));
  let n = 0;
  const hook = (name, payload) => spawnSync(process.execPath, [join(HOOKS, `${name}.mjs`)], { input: JSON.stringify({ cwd: ws, session_id: 'r1', ...payload }), cwd: ws, encoding: 'utf8', env, timeout: 60_000 });
  return {
    ws, env,
    prompt: (text) => hook('user-prompt-submit', { prompt: text, turn_id: `p${n += 1}` }),
    edit: (path) => hook('post-tool-use', { tool_name: 'write_file', tool_input: { path, content: 'x\n' } }),
    check: (command, ok = true) => hook(ok ? 'post-tool-use' : 'post-tool-use-failure', { tool_name: 'bash', tool_input: { command }, ...(ok ? {} : { error: 'exit 1' }) }),
    stop: () => hook('stop', { turn_id: `s${n += 1}` }),
  };
}

test('Q01 shadow: a lit-loop code edit with no passing check after it logs a warning naming the check; the turn ends', () => {
  const w = world();
  w.prompt('lit fix the parser');
  w.edit('src/a.ts');
  const r = w.stop();
  assert.equal(r.status, 0);
  const log = join(w.ws, '.litmuse', 'receipts', 'r1.jsonl');
  assert.match(readFileSync(log, 'utf8'), /"mode":"shadow"[^]*npm test/);
});

test('Q01 enforce: held until the check passes; a failing check is held at most twice per prompt', () => {
  const w = world({ receiptGate: 'enforce' });
  w.prompt('lit fix the parser');
  w.edit('src/a.ts');
  const held = w.stop();
  assert.equal(held.status, 2);
  assert.match(held.stderr, /run `npm test`/);
  w.check('npm test');
  assert.equal(w.stop().status, 0, 'a passing check after the edit lets the turn end');
  w.prompt('lit also fix the lexer');
  w.edit('src/b.ts');
  w.check('npm test', false);
  assert.equal(w.stop().status, 2);
  assert.equal(w.stop().status, 2);
  const third = w.stop();
  assert.equal(third.status, 0, 'must never: no third hold for one prompt');
  assert.match(third.stdout, /receipt gate gave up/);
});

test('Q01 silent for a README-only edit, with the gate off, or when its state is unreadable', () => {
  const doc = world({ receiptGate: 'enforce' });
  doc.prompt('lit fix the readme');
  doc.edit('README.md');
  assert.equal(doc.stop().status, 0);
  const off = world({ receiptGate: 'off' });
  off.prompt('lit fix the parser');
  off.edit('src/a.ts');
  assert.equal(off.stop().status, 0);
  assert.equal(existsSync(join(off.ws, '.litmuse', 'receipts')), false);
  const broken = world({ receiptGate: 'enforce' });
  broken.prompt('lit fix the parser');
  broken.edit('src/a.ts');
  writeFileSync(sessionPath(broken.ws, 'r1', broken.env).replace(/\.json$/, '.receipts.json'), '{not json');
  assert.equal(broken.stop().status, 0, 'must never: unreadable state lets the stop through');
});

test('Q02 verifyNudge: a code edit with no check since holds the turn once; the same edit is never nudged twice', () => {
  const w = world({ verifyNudge: 'on', receiptGate: 'off' });
  w.prompt('fix the parser');
  w.edit('src/a.ts');
  const held = w.stop();
  assert.equal(held.status, 2);
  assert.match(held.stderr, /no check ran since/);
  assert.equal(w.stop().status, 0, 'same edit, no second nudge');
  w.edit('src/b.ts');
  w.check('npm test', false);
  assert.equal(w.stop().status, 0, 'a failing check also counts as a check that ran');
  const quiet = world({ receiptGate: 'off' });
  quiet.prompt('fix the parser');
  quiet.edit('src/a.ts');
  assert.equal(quiet.stop().status, 0, 'off by default');
});

test('Q01 Q02 `litmuse config` shows and sets both keys', () => {
  const w = world();
  const cli = (...args) => spawnSync(process.execPath, [join(ROOT, 'bin', 'litmuse.mjs'), 'config', ...args], { cwd: w.ws, env: w.env, encoding: 'utf8' });
  assert.match(cli().stdout, /receiptGate\s+shadow[^]*verifyNudge\s+off/);
  assert.equal(cli('receiptGate', 'enforce').status, 0);
  assert.equal(cli('verifyNudge', 'on').status, 0);
  assert.equal(cli('receiptGate', 'loud').status, 64);
  assert.deepEqual(JSON.parse(readFileSync(join(w.ws, 'd', 'litmuse', 'config.json'), 'utf8')), { receiptGate: 'enforce', verifyNudge: 'on' });
});

test('Q03 interface probe gate: an interface edit holds the lit turn until a probe passes or the reply names a limitation', () => {
  const w = world({ receiptGate: 'off' });
  w.prompt('lit fix the bug in the markup');
  w.edit('index.html');
  const held = w.stop();
  assert.equal(held.status, 2);
  assert.match(held.stderr, /Interface limitation:/);
  w.check('npx playwright test');
  const passed = w.stop();
  assert.equal(passed.status, 0, passed.stderr);
  const out = world({ receiptGate: 'off' });
  out.prompt('lit fix the bug in the markup');
  out.edit('index.html');
  const way = spawnSync(process.execPath, [join(HOOKS, 'stop.mjs')], { input: JSON.stringify({ cwd: out.ws, session_id: 'r1', turn_id: 'x', last_assistant_message: 'Done.\nInterface limitation: no browser in this sandbox' }), cwd: out.ws, encoding: 'utf8', env: out.env });
  assert.equal(way.status, 0);
  assert.match(way.stdout, /Interface limitation/);
});

test('Q03 must never: a backend-only edit is not held, and no turn is held a third time', () => {
  const back = world({ receiptGate: 'off' });
  back.prompt('lit fix the api');
  back.edit('app/server/api.ts');
  assert.equal(back.stop().status, 0);
  const w = world({ receiptGate: 'off' });
  w.prompt('lit fix the bug in the markup');
  w.edit('src/App.tsx');
  w.check('npx playwright test', false);
  assert.equal(w.stop().status, 2);
  assert.equal(w.stop().status, 2);
  const third = w.stop();
  assert.equal(third.status, 0);
  assert.match(third.stdout, /interface probe/);
});
