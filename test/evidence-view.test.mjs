// X28 Evidence view (`litmuse evidence [--tab criteria|lanes|gates] [--json]`): read-only three-tab view of
// criteria & evidence, helper lanes, and gates.
import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { ROOT } from './helpers.mjs';
import { sessionPath } from '../plugin/hooks/lib/common.mjs';
import { stageFile, latestFile, workspaceHash } from '../plugin/hooks/lib/stage.mjs';
import { evidenceLines } from '../lib/evidence.mjs';

const BIN = join(ROOT, 'bin', 'litmuse.mjs');
const NOW = Date.UTC(2026, 11, 16, 12, 0, 0);

function world() {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-evidence-')));
  const cwd = join(home, 'proj');
  mkdirSync(cwd, { recursive: true });
  const env = {
    PATH: process.env.PATH,
    HOME: home,
    XDG_DATA_HOME: join(home, 'd'),
    XDG_STATE_HOME: join(home, 's'),
    XDG_CONFIG_HOME: join(home, 'c'),
    LANG: 'en_US.UTF-8',
    LC_ALL: 'en_US.UTF-8',
    TERM: 'dumb',
  };
  const run = (...args) => spawnSync(process.execPath, [BIN, 'evidence', ...args], { cwd, env, encoding: 'utf8', input: '' });
  return { home, cwd, env, run };
}

test('X28 empty workspace reports all three tabs cleanly with exit 0', () => {
  const w = world();
  const r = w.run();
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Criteria and evidence/i);
  assert.match(r.stdout, /\(empty\)/);
  assert.match(r.stdout, /Lanes/i);
  assert.match(r.stdout, /Gates:\n {2}\(empty\)/);
  const j = w.run('--json');
  assert.equal(j.status, 0);
  const data = JSON.parse(j.stdout);
  assert.equal(data.criteria.length, 0);
  assert.equal(data.lanes.length, 0);
});

test('X28 renders goal criteria with evidence, quiet lanes, and receipt gate outcomes; read-only (mtimes unchanged)', () => {
  const w = world();
  const goalDir = join(w.cwd, '.litmuse', 'goals');
  const receiptDir = join(w.cwd, '.litmuse', 'receipts');
  mkdirSync(goalDir, { recursive: true });
  mkdirSync(receiptDir, { recursive: true });
  const goalPath = join(goalDir, 'ship.json');
  writeFileSync(goalPath, JSON.stringify({
    slug: 'ship',
    status: 'active',
    objective: 'Ship v1.1.0\u0007',
    criteria: [
      { id: 'c1', text: 'Tests pass\u0001', status: 'pass', evidence: '.litmuse/evidence/t1.log' },
      { id: 'c2', text: 'Docs updated', status: 'pass', evidence: '.litmuse/evidence/t2.log' },
      { id: 'c3', text: 'QA checked', status: 'open' },
    ],
  }));
  const sf = stageFile(w.cwd, 'sess-ev', w.env);
  mkdirSync(join(w.env.XDG_STATE_HOME, 'litmuse', 'stage'), { recursive: true });
  writeFileSync(sf, JSON.stringify({
    version: 1,
    session: 'sess-ev',
    cwd: w.cwd,
    workspace: workspaceHash(w.cwd),
    route: 'lit-loop',
    updated: NOW,
    lanes: [
      { id: 'l1', type: 'litmuse/lit-executor', status: 'running', startedAt: Date.now() - 12 * 60_000 },
      { id: 'l2', type: 'litmuse/lit-verifier', status: 'done', startedAt: Date.now() - 5 * 60_000, endedAt: Date.now() - 2 * 60_000 },
    ],
  }));
  writeFileSync(latestFile(w.env), JSON.stringify({ [workspaceHash(w.cwd)]: { session: 'sess-ev', updated: NOW } }));
  const receiptPath = join(receiptDir, 'sess-ev.jsonl');
  writeFileSync(receiptPath, `${JSON.stringify({ ts: new Date(NOW).toISOString(), gate: 'receipt', mode: 'shadow', message: 'code changed after the last passing check' })}\n`);
  const probeFile = sessionPath(w.cwd, 'sess-ev', w.env).replace(/\.json$/, '.receipts.json');
  mkdirSync(dirname(probeFile), { recursive: true });
  writeFileSync(probeFile, JSON.stringify({ uiEdit: 1 }));

  const mtimesBefore = [goalPath, sf, receiptPath, probeFile].map((p) => statSync(p).mtimeMs);
  const r = w.run();
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /c1.*pass.*\.litmuse\/evidence\/t1\.log/);
  assert.match(r.stdout, /Ship v1\.1\.0/);
  assert.match(r.stdout, /Tests pass/);
  assert.doesNotMatch(r.stdout.replace(/[\n\r]/gu, ''), /[\u0000-\u001f\u007f-\u009f]/u, 'goal text reaches the terminal with control bytes removed');
  assert.match(r.stdout, /c2.*pass.*\.litmuse\/evidence\/t2\.log/);
  assert.match(r.stdout, /c3.*open/);
  assert.match(r.stdout, /lit-executor.*quiet for 12m/);
  assert.match(r.stdout, /lit-verifier.*done/);
  assert.match(r.stdout, /receipt.*shadow.*code changed/);
  assert.match(r.stdout, /interface probe: waiting/);

  const tab1 = w.run('--tab', 'criteria');
  assert.equal(tab1.status, 0);
  assert.match(tab1.stdout, /c1/);
  assert.doesNotMatch(tab1.stdout, /lit-executor/);

  const mtimesAfter = [goalPath, sf, receiptPath, probeFile].map((p) => statSync(p).mtimeMs);
  assert.deepEqual(mtimesAfter, mtimesBefore, 'must never modify state files');
});

test('X28 every printed field is clipped: criterion id and status, lane type and status, receipt detail, plan file and slugs', () => {
  const data = {
    goal: { slug: 'ship\u0001x', objective: '' },
    criteria: [{ id: 'c1\u0002', status: 'pass\u0003', text: 'ok', evidence: null }],
    lanes: [{ id: 'l1', type: 'lit-executor\u0004', status: 'running\u0005', elapsedMs: 60_000, quietMs: 0, stalled: false }],
    gates: {
      receipt: { mode: 'shadow', verifyNudge: false, last: { message: 'boom\u0006 detail' } },
      probe: null,
      plan: { file: 'plans/x\u0007.md', done: 1, total: 2 },
      autoloop: { slug: 'loop\u0008', n: 2, max: 8, leftMin: 12 },
    },
  };
  const text = evidenceLines(data).join('\n');
  assert.doesNotMatch(text.replace(/[\n\r]/gu, ''), /[\u0000-\u001f\u007f-\u009f]/u, 'no control bytes reach any printed field');
  assert.match(text, /c1\s+pass\s+ok/);
  assert.match(text, /lit-executor\s+running/);
  assert.match(text, /boom detail/);
  assert.match(text, /plans\/x \.md/);
  assert.match(text, /loop \(2\/8, 12 min left\)/);
  assert.match(text, /\(ship x\)/);
});
