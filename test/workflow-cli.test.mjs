// C12 `litmuse workflow-check` (report-only readiness of the Muse gates LitMuse workflows need) and
// `litmuse workflow-stage <family> <stage>` (the model's refinement of the stage record the card reads).
import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { FAKE_MUSE, ROOT, sandbox, setMuseState } from './helpers.mjs';
import { readStack } from '../plugin/hooks/lib/workflow-stack.mjs';

const BIN = join(ROOT, 'bin', 'litmuse.mjs');
const HOOKS = JSON.parse(readFileSync(join(ROOT, 'plugin', '.muse-plugin', 'plugin.json'), 'utf8')).capabilities.hooks.map((h) => `litmuse:hook:${h.id}`);
const AGENTS = readdirSync(join(ROOT, 'plugin', 'agents')).filter((n) => n.endsWith('.md')).map((n) => `litmuse:agent_definition:litmuse/${n.slice(0, -3)}`);

function world() {
  const s = sandbox();
  const cwd = join(realpathSync(s.home), 'proj');
  mkdirSync(join(cwd, '.git'), { recursive: true });
  const run = (...args) => spawnSync(process.execPath, [BIN, ...args], { cwd, env: s.env, encoding: 'utf8', input: '' });
  return { ...s, cwd, run };
}

test('C12 must never: all gates on passes, exit 0, and Muse settings are not touched', () => {
  const w = world();
  setMuseState(w.env, { installed: true, source: join(ROOT, 'plugin'), approved: [...HOOKS, ...AGENTS] });
  const settings = join(w.env.XDG_CONFIG_HOME, 'muse', 'settings.json');
  const r = w.run('workflow-check');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /^WORKFLOW_CHECK_PASS/m);
  for (const gate of ['plugin', 'hooks', 'agents']) assert.match(r.stdout, new RegExp(`^${gate}=pass`, 'm'));
  assert.match(r.stdout, /goal=litgoal/);
  assert.equal(existsSync(settings), false, 'the check approves nothing');
  const json = JSON.parse(w.run('workflow-check', '--json').stdout);
  assert.equal(json.pass, true);
  assert.deepEqual(json.missing, []);
});

test('C12 unapproved agents fail the check and name what is missing', () => {
  const w = world();
  setMuseState(w.env, { installed: true, source: join(ROOT, 'plugin'), approved: HOOKS });
  const r = w.run('workflow-check');
  assert.equal(r.status, 1);
  assert.match(r.stdout, /^WORKFLOW_CHECK_FAIL/m);
  assert.match(r.stdout, /^agents=fail/m);
  assert.match(r.stdout, /^missing=agents/m);
  const none = world();
  const off = none.run('workflow-check');
  assert.match(off.stdout, /^plugin=fail/m);
  assert.ok(FAKE_MUSE);
});

test('C12 workflow-stage loop RED moves this session\'s card map; NOPE lists the loop stages and exits 64', () => {
  const w = world();
  const r = w.run('workflow-stage', 'loop', 'RED', '--n', '2', '--total', '5', '--unit', 'iteration', '--verdict', 'qa=pass', '--session', 'sess-1');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /^WORKFLOW_STAGE: loop RED 2\/5/m);
  const frame = readStack(w.cwd, 'sess-1').frames.at(-1);
  assert.equal(frame.family, 'loop');
  assert.equal(frame.stage, 'RED');
  assert.equal(frame.n, 2);
  assert.equal(frame.total, 5);
  assert.equal(frame.verdicts.qa, 'pass');
  const bad = w.run('workflow-stage', 'loop', 'NOPE', '--session', 'sess-1');
  assert.equal(bad.status, 64);
  assert.match(bad.stdout, /PIN, RED, GREEN, VERIFY, REVIEW, RECORD/);
  const fam = w.run('workflow-stage', 'nope', 'x', '--session', 'sess-1');
  assert.equal(fam.status, 64);
  assert.match(fam.stdout, /main, research, loop/);
});

test('C12 must never: the stage record keeps family, stage and counts, never a path, prompt or command', () => {
  const w = world();
  w.run('workflow-stage', 'main', 'work', '--n', '1', '--total', '3', '--session', 's2');
  const raw = readFileSync(join(w.cwd, '.litmuse', 'workflow-stack', 's2.json'), 'utf8');
  assert.doesNotMatch(raw, new RegExp(w.home.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.doesNotMatch(raw, /workflow-stage|--n/);
  const noSession = w.run('workflow-stage', 'main', 'work');
  assert.equal(noSession.status, 2, 'without --session and with no known session it stops');
  assert.match(noSession.stdout, /--session/);
});

test('C12 both verbs are in --help', () => {
  const r = world().run('--help');
  assert.match(r.stdout, /\n  workflow-check\s+/);
  assert.match(r.stdout, /\n  workflow-stage\s+/);
});
