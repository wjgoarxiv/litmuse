// C04 `litmuse sessions`: the live sessions of this project, newest first, with last seen, run and plan. Read-only.
import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT } from './helpers.mjs';
import { livenessDir, markLiveness, stageRoot, updateStage } from '../plugin/hooks/lib/stage.mjs';

const BIN = join(ROOT, 'bin', 'litmuse.mjs');

function world() {
  const h = realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-sessions-')));
  const cwd = join(h, 'proj');
  const other = join(h, 'other');
  mkdirSync(join(cwd, '.git'), { recursive: true });
  mkdirSync(join(other, '.git'), { recursive: true });
  const env = { PATH: process.env.PATH, HOME: h, XDG_DATA_HOME: join(h, 'd'), XDG_STATE_HOME: join(h, 's'), XDG_CONFIG_HOME: join(h, 'c') };
  return { h, cwd, other, env };
}

const mtimes = (dir) => readdirSync(dir).map((n) => `${n}:${statSync(join(dir, n)).mtimeMs}`).sort();

test('C04 three live sessions show newest first; an ended one and another project\'s are left out; nothing is written', () => {
  const w = world();
  const now = Date.now();
  const beat = (id, cwd, state, ago) => markLiveness({ session_id: id, cwd }, state, { env: w.env, now: now - ago });
  updateStage({ session_id: 'run-1', cwd: w.cwd }, (rec) => ({ ...rec, route: 'start-work', plan: 'plans/ship.md' }), w.env);
  beat('old-2', w.cwd, 'idle', 60_000);
  beat('run-1', w.cwd, 'alive', 5_000);
  beat('mid-3', w.cwd, 'alive', 20_000);
  beat('gone-4', w.cwd, 'ended', 1_000);
  beat('else-5', w.other, 'alive', 1_000);
  const before = [mtimes(stageRoot(w.env)), mtimes(livenessDir(w.env))];
  const r = spawnSync(process.execPath, [BIN, 'sessions'], { cwd: w.cwd, env: w.env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const rows = r.stdout.split('\n').filter((l) => /^\s+\S+\s+\d+[smhd] ago/.test(l));
  assert.deepEqual(rows.map((l) => l.trim().split(/\s+/)[0]), ['run-1', 'mid-3', 'old-2']);
  assert.match(rows[0], /start-work plans\/ship\.md/);
  assert.match(rows[2], /idle/);
  assert.doesNotMatch(r.stdout, /gone-4|else-5/);
  assert.deepEqual([mtimes(stageRoot(w.env)), mtimes(livenessDir(w.env))], before);
  const json = JSON.parse(spawnSync(process.execPath, [BIN, 'sessions', '--json'], { cwd: w.cwd, env: w.env, encoding: 'utf8' }).stdout);
  assert.equal(json.sessions.length, 3);
});

test('C04 no session: one plain line; sessions is in --help', () => {
  const w = world();
  const r = spawnSync(process.execPath, [BIN, 'sessions'], { cwd: w.cwd, env: w.env, encoding: 'utf8' });
  assert.equal(r.status, 0);
  assert.match(r.stdout, /No live LitMuse session in this project/);
  assert.match(spawnSync(process.execPath, [BIN, '--help'], { env: w.env, encoding: 'utf8' }).stdout, /\n  sessions\s+/);
});
