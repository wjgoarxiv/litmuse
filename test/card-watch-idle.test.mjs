// `litmuse status --card --watch` is the one timer in the product. It must not spin on a slow disk, and it must not walk
// to the folder root again on every tick for a root that cannot change while it runs.
import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs, { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { EventEmitter } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { READ_MS, watchCard } from '../lib/card-view.mjs';
import { buildCard } from '../lib/stage-card.mjs';
import { gitBranch } from '../lib/card-facts.mjs';

const NOW = Date.UTC(2026, 10, 25);
const IDLE = {
  active: false, route: null, kind: 'ignite', session: 's', activeMs: 0, updated: NOW, now: NOW, noColor: true,
  plan: null, lanes: [], goal: null, threads: { rows: [], omitted: 0 },
};

// A terminal and a process that only record; setTimeout is replaced by a recorder, so nothing waits and the delay
// the card asked for is what the test reads.
function rig(t, { cost }) {
  const delays = [];
  t.mock.method(globalThis, 'setTimeout', (fn, ms) => { delays.push(ms); return delays.length; });
  t.mock.method(globalThis, 'clearTimeout', () => {});
  let clock = 1_000_000;
  const out = Object.assign(new EventEmitter(), { isTTY: true, columns: 120, rows: 40, write() { return true; } });
  const proc = new EventEmitter();
  let reads = 0;
  const done = watchCard({
    env: { NO_COLOR: '1', LITMUSE_NO_UPDATE_CHECK: '1' },
    out,
    input: null,
    proc,
    version: '0.0.0',
    now: () => clock,
    read: () => { reads += 1; clock += cost; return IDLE; },
  });
  return { delays, proc, done, reads: () => reads };
}

test('a fast read keeps the one-second rhythm', (t) => {
  const r = rig(t, { cost: 0 });
  assert.equal(r.delays[0], READ_MS);
  r.proc.emit('SIGTERM');
});

test('a slow read pushes the next read out to about four times what it cost', async (t) => {
  const r = rig(t, { cost: 800 });
  assert.ok(r.delays[0] >= 4 * 800 - 800, `the next tick was asked for in ${r.delays[0]} ms`);
  assert.equal(r.reads(), 1);
  r.proc.emit('SIGTERM');
  await r.done;
});

// Counts the `.git` probes the folder walks make, through the live bindings of the built-in module.
function countGitProbes(t, fn) {
  const real = fs.existsSync;
  let probes = 0;
  t.mock.method(fs, 'existsSync', (p) => { if (String(p).endsWith('.git')) probes += 1; return real(p); });
  syncBuiltinESMExports();
  try {
    fn();
  } finally {
    t.mock.restoreAll();
    syncBuiltinESMExports();
  }
  return probes;
}

test('the folder walks for the project root and the branch are not repeated on every tick', (t) => {
  let deep = mkdtempSync(join(tmpdir(), 'litmuse-idle-walk-'));
  for (const part of ['a', 'b', 'c', 'd', 'e', 'f']) deep = join(deep, part);
  mkdirSync(deep, { recursive: true });
  const env = { HOME: deep, XDG_STATE_HOME: join(deep, '.state'), XDG_DATA_HOME: join(deep, '.data'), XDG_CONFIG_HOME: join(deep, '.config'), LITMUSE_NO_UPDATE_CHECK: '1' };
  const once = countGitProbes(t, () => buildCard({ cwd: deep, env, now: Date.now() }));
  assert.ok(once > 0, 'the walk is observed at all');
  const ten = countGitProbes(t, () => { for (let i = 0; i < 10; i += 1) buildCard({ cwd: deep, env, now: Date.now() }); });
  assert.ok(ten <= once * 2, `${ten} probes in ten ticks against ${once} in one`);
});

test('the branch is still read fresh from HEAD every time', () => {
  const repo = mkdtempSync(join(tmpdir(), 'litmuse-idle-branch-'));
  mkdirSync(join(repo, '.git'));
  writeFileSync(join(repo, '.git', 'HEAD'), 'ref: refs/heads/one\n');
  assert.equal(gitBranch(repo), 'one');
  writeFileSync(join(repo, '.git', 'HEAD'), 'ref: refs/heads/two\n');
  assert.equal(gitBranch(repo), 'two');
});
