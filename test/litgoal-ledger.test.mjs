// X09 the unknown register, X10 stale evidence, X08 the litgoal autoloop caps, X11 `litgoal native-worker`.
import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PLUGIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'plugin');
const CLI = join(PLUGIN, 'skills', 'litgoal', 'scripts', 'litgoal.mjs');
const CHECK = join(PLUGIN, 'skills', 'litgoal', 'scripts', 'check-goal.mjs');

function project() {
  const ws = realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-goal-')));
  mkdirSync(join(ws, '.litmuse', 'goals'), { recursive: true });
  mkdirSync(join(ws, 'ev'));
  for (const f of ['c1-a1-green.txt', 'c1-a1-surface.txt', 'c1-a1-cleanup.txt', 'c2-a1-green.txt', 'c2-a1-surface.txt', 'c2-a1-cleanup.txt']) writeFileSync(join(ws, 'ev', f), 'ok\n');
  writeFileSync(join(ws, 'report.md'), 'first\n');
  const record = join(ws, '.litmuse', 'goals', 'demo.json');
  const crit = (id) => ({ id, text: `${id} works`, status: 'open', attempt: 1, evidence: [] });
  writeFileSync(record, JSON.stringify({ slug: 'demo', objective: 'demo works', criteria: [crit('c1'), crit('c2')], status: 'active', session_id: 'g1', blockers: [], verdict: null, updated: '2026-12-16T00:00:00Z' }));
  const env = { ...process.env, HOME: ws, XDG_DATA_HOME: join(ws, 'd'), XDG_STATE_HOME: join(ws, 's'), LITMUSE_SESSION_STORE: join(ws, 'none') };
  const cli = (...args) => spawnSync(process.execPath, [CLI, ...args], { cwd: ws, encoding: 'utf8', env });
  const evidence = (id, ...more) => cli('record-evidence', '.litmuse/goals/demo.json', id, `ev/${id}-a1-green.txt`, `ev/${id}-a1-surface.txt`, `ev/${id}-a1-cleanup.txt`, ...more);
  const read = () => JSON.parse(readFileSync(record, 'utf8'));
  const hook = (name, payload) => spawnSync(process.execPath, [join(PLUGIN, 'hooks', `${name}.mjs`)], { input: JSON.stringify({ cwd: ws, session_id: 'g1', ...payload }), cwd: ws, encoding: 'utf8', env });
  return { ws, record, cli, evidence, read, hook, env };
}

test('X09 evidence passes criteria; an unknown needs a probe; an open critical unknown blocks completion', () => {
  const p = project();
  assert.equal(p.evidence('c1').status, 0);
  assert.equal(p.evidence('c2').status, 0);
  assert.match(p.cli('status', '.litmuse/goals/demo.json').stdout, /2\/2 pass/);
  const noProbe = p.cli('unknown', 'add', '.litmuse/goals/demo.json', '--kind', 'KU', '--critical', '--text', 'which db does prod use');
  assert.equal(noProbe.status, 1);
  assert.match(noProbe.stderr, /needs --probe/);
  assert.equal(p.cli('unknown', 'add', '.litmuse/goals/demo.json', '--kind', 'KU', '--critical', '--text', 'which db does prod use', '--probe', 'grep -r DATABASE_URL config').status, 0);
  assert.match(p.cli('status', '.litmuse/goals/demo.json').stdout, /u1 KU critical open: which db/);
  const done = p.read();
  writeFileSync(p.record, JSON.stringify({ ...done, status: 'done', verdict: { result: 'met' } }));
  const refused = spawnSync(process.execPath, [CHECK, '.litmuse/goals/demo.json'], { cwd: p.ws, encoding: 'utf8' });
  assert.equal(refused.status, 1, 'must never: done while a critical unknown is open');
  assert.match(refused.stderr, /open critical unknown u1/);
  writeFileSync(p.record, JSON.stringify(done));
  assert.equal(p.cli('unknown', 'resolve', '.litmuse/goals/demo.json', 'u1').status, 1, 'closing needs evidence');
  assert.equal(p.cli('unknown', 'resolve', '.litmuse/goals/demo.json', 'u1', '--evidence', 'report.md').status, 0);
  assert.doesNotMatch(p.cli('status', '.litmuse/goals/demo.json').stdout, /u1 KU critical open/);
});

test('X09 the Stop hold names an open critical unknown when every criterion passes', () => {
  const p = project();
  p.hook('user-prompt-submit', { prompt: 'lit goal demo works', turn_id: 't1' });
  p.evidence('c1');
  p.evidence('c2');
  p.cli('unknown', 'add', '.litmuse/goals/demo.json', '--kind', 'UK', '--critical', '--text', 'does the cache survive a restart', '--probe', 'npm test');
  const held = p.hook('stop', { turn_id: 's1' });
  assert.equal(held.status, 2);
  assert.match(held.stderr, /critical unknown u1: does the cache survive/);
});

test('X10 a pass bound to an input file reads stale once the file changes; completion is refused naming it', () => {
  const p = project();
  p.evidence('c1', '--inputs', 'report.md');
  p.evidence('c2');
  assert.match(p.cli('status', '.litmuse/goals/demo.json').stdout, /2\/2 pass/);
  writeFileSync(join(p.ws, 'report.md'), 'changed\n');
  const status = p.cli('status', '.litmuse/goals/demo.json').stdout;
  assert.match(status, /c1 stale \(report\.md changed\)/);
  assert.match(status, /1\/2 pass/);
  writeFileSync(p.record, JSON.stringify({ ...p.read(), status: 'done', verdict: { result: 'met' } }));
  const refused = spawnSync(process.execPath, [CHECK, '.litmuse/goals/demo.json'], { cwd: p.ws, encoding: 'utf8' });
  assert.equal(refused.status, 1, 'must never: done over a changed input');
  assert.match(refused.stdout + refused.stderr, /stale input report\.md/);
});

test('X08 autoloop: at most 8 holds or 30 minutes; the counter is written before a hold; a pause ends that turn', () => {
  const p = project();
  p.hook('user-prompt-submit', { prompt: 'lit goal demo works', turn_id: 't1' });
  const loop = join(p.ws, '.litmuse', 'goals', 'demo.autoloop.json');
  let holds = 0;
  for (let i = 0; i < 9; i += 1) {
    // a changed record each time is progress, so only the autoloop cap can end the loop
    writeFileSync(p.record, JSON.stringify({ ...p.read(), updated: `2026-12-16T00:00:0${i}Z` }));
    const r = p.hook('stop', { turn_id: `s${i}` });
    if (r.status === 2) holds += 1;
    if (i === 0) assert.match(r.stderr, /next open criterion c1[^]*\(1\/8/);
  }
  assert.equal(holds, 8, 'the ninth stop is allowed');
  assert.equal(JSON.parse(readFileSync(loop, 'utf8')).n, 8);
  writeFileSync(loop, JSON.stringify({ goal: JSON.parse(readFileSync(loop, 'utf8')).goal, n: 1, firstAt: Date.now() - 31 * 60_000 }));
  writeFileSync(p.record, JSON.stringify({ ...p.read(), updated: '2026-12-16T00:01:00Z' }));
  assert.equal(p.hook('stop', { turn_id: 'late' }).status, 0, 'past 30 minutes');
  writeFileSync(loop, JSON.stringify({ goal: JSON.parse(readFileSync(loop, 'utf8')).goal, n: 1, firstAt: Date.now() }));
  chmodSync(loop, 0o444);
  writeFileSync(p.record, JSON.stringify({ ...p.read(), updated: '2026-12-16T00:02:00Z' }));
  assert.equal(p.hook('stop', { turn_id: 'ro' }).status, 0, 'must never: no hold when the counter cannot be written');
  chmodSync(loop, 0o644);
});

test('X11 native-worker: a dry run by default; refuses secrets, slash commands, and bg without --name', () => {
  const p = project();
  const fake = join(p.ws, 'fake-muse.mjs');
  writeFileSync(fake, "process.stdout.write('started ' + process.argv.slice(2).join(' '));\n");
  const env = { ...p.env, LITMUSE_MUSE_BIN: `${process.execPath} ${fake}` };
  const run = (...args) => spawnSync(process.execPath, [CLI, 'native-worker', ...args], { cwd: p.ws, encoding: 'utf8', env });
  const dry = run('--condition', 'tests pass');
  assert.equal(dry.status, 0);
  assert.match(dry.stdout, /^DRY_RUN: would launch native \/goal worker \(print\)\.[^]*muse exec/m);
  assert.doesNotMatch(dry.stdout, /started/);
  const live = run('--condition', 'tests pass', '--execute');
  assert.equal(live.status, 0, live.stderr);
  assert.match(live.stdout, /Native \/goal worker launched \(print\)\./);
  const secret = run('--condition', 'api_key=abc123 do x', '--execute');
  assert.equal(secret.status, 64, 'must never: secret-like text');
  assert.doesNotMatch(secret.stdout, /started/);
  assert.equal(run('--condition', '/clear then go').status, 64);
  assert.equal(run('--condition', 'two\nlines').status, 64);
  const bg = run('--condition', 'tests pass', '--mode', 'bg');
  assert.equal(bg.status, 64);
  assert.match(bg.stderr, /--name is required/);
});
