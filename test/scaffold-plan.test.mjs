// Q09 the lit-plan draft generator and X25 its no-overwrite rule: a plain re-run over its own output is a no-op, `--reset`
// replaces only an untouched draft, a hand-edited plan needs `--reset --force`, and one slug has one writer at a time.
import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', 'plugin', 'skills', 'lit-plan', 'scripts', 'scaffold-plan.mjs');

function project() {
  const ws = realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-scaffold-')));
  const run = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { cwd: ws, encoding: 'utf8', env: { ...process.env, HOME: ws } });
  return { ws, run, plan: join(ws, 'plans', 'add-login.md') };
}

test('Q09 the generator writes plans/<slug>.md from the template; a re-run over its own output changes nothing', () => {
  const p = project();
  const first = p.run('add-login');
  assert.equal(first.status, 0, first.stderr);
  const text = readFileSync(p.plan, 'utf8');
  assert.match(text, /^# add-login - Work Plan/m);
  assert.match(text, /^- \[ \] 1\. /m);
  assert.match(text, /^## Done when/m);
  const again = p.run('add-login');
  assert.equal(again.status, 0);
  assert.match(again.stdout, /unchanged/);
  assert.equal(readFileSync(p.plan, 'utf8'), text);
  assert.equal(p.run('Bad Slug!').status, 2);
});

test('X25 must never: a hand-edited plan is not overwritten without --reset --force', () => {
  const p = project();
  p.run('add-login');
  writeFileSync(p.plan, `${readFileSync(p.plan, 'utf8')}\nA hand-written note.\n`);
  const edited = readFileSync(p.plan, 'utf8');
  const plain = p.run('add-login');
  assert.equal(plain.status, 1);
  assert.match(plain.stderr, /hand-edited[^]*--reset --force/);
  const reset = p.run('add-login', '--reset');
  assert.equal(reset.status, 1);
  assert.equal(readFileSync(p.plan, 'utf8'), edited, 'file unchanged');
  assert.equal(p.run('add-login', '--reset', '--force').status, 0);
  assert.doesNotMatch(readFileSync(p.plan, 'utf8'), /hand-written/);
});

test('Q09 the planning turn may run the generator with a slug and its flags, and nothing chained to it', () => {
  const ws = realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-scaffold-guard-')));
  const env = { ...process.env, HOME: ws, XDG_DATA_HOME: join(ws, 'd'), XDG_STATE_HOME: join(ws, 's'), LITMUSE_SESSION_STORE: join(ws, 'none') };
  const hook = (name, payload) => spawnSync(process.execPath, [join(dirname(SCRIPT), '..', '..', '..', 'hooks', `${name}.mjs`)], { input: JSON.stringify({ cwd: ws, session_id: 'q9', ...payload }), cwd: ws, encoding: 'utf8', env });
  hook('user-prompt-submit', { prompt: 'lit plan a login', turn_id: 't1' });
  const bash = (command) => hook('pre-tool-use', { tool_name: 'bash', tool_input: { command } }).status;
  assert.equal(bash(`node ${SCRIPT} add-login`), 0);
  assert.equal(bash(`node ${SCRIPT} add-login --reset --force`), 0);
  assert.equal(bash(`node ${SCRIPT} add-login; rm -rf x`), 2);
  assert.equal(bash('node other.mjs add-login'), 2);
});

test('X25 a plan written by hand (no generator record) counts as hand-edited; a live lock reports busy', () => {
  const p = project();
  mkdirSync(join(p.ws, 'plans'));
  writeFileSync(p.plan, '# mine\n- [ ] 1. do it\n');
  assert.equal(p.run('add-login').status, 1);
  assert.equal(readFileSync(p.plan, 'utf8'), '# mine\n- [ ] 1. do it\n');
  writeFileSync(join(p.ws, 'plans', '.add-login.lock'), String(Date.now()));
  const busy = p.run('add-login', '--reset', '--force');
  assert.equal(busy.status, 3);
  assert.match(busy.stderr, /busy/);
  assert.equal(readFileSync(p.plan, 'utf8'), '# mine\n- [ ] 1. do it\n');
});
