// C16 the litgoal writer: `create-goals` makes the record from a slug, an objective and criteria; `steer` records a
// structured decision (kind, directive, evidence, rationale) and refuses free text or a directive that weakens the goal.
import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PLUGIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'plugin');
const CLI = join(PLUGIN, 'skills', 'litgoal', 'scripts', 'litgoal.mjs');
const REC = '.litmuse/goals/csv-export.json';

function project() {
  const ws = realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-goalw-')));
  mkdirSync(join(ws, 'ev'));
  writeFileSync(join(ws, 'ev', 'why.txt'), 'review said so\n');
  const env = { PATH: process.env.PATH, HOME: ws, XDG_DATA_HOME: join(ws, 'd'), XDG_STATE_HOME: join(ws, 's') };
  const cli = (...args) => spawnSync(process.execPath, [CLI, ...args], { cwd: ws, encoding: 'utf8', env });
  const read = () => JSON.parse(readFileSync(join(ws, REC), 'utf8'));
  return { ws, cli, read };
}

test('C16 create-goals writes a valid record with c1..cN open; a second create for the slug is refused', () => {
  const p = project();
  const r = p.cli('create-goals', 'csv-export', '--objective', 'Users can export the table as CSV', '--criterion', 'export prints CSV', '--criterion', 'empty table prints a header');
  assert.equal(r.status, 0, r.stderr);
  const rec = p.read();
  assert.equal(rec.slug, 'csv-export');
  assert.deepEqual(rec.criteria.map((c) => [c.id, c.status, c.attempt]), [['c1', 'open', 1], ['c2', 'open', 1]]);
  assert.equal(rec.status, 'active');
  assert.match(p.cli('status', REC).stdout, /0\/2 pass/);
  const again = p.cli('create-goals', 'csv-export', '--objective', 'x', '--criterion', 'y');
  assert.equal(again.status, 1);
  assert.match(again.stderr, /already exists/);
  assert.equal(p.cli('create-goals', 'Bad Slug', '--objective', 'x', '--criterion', 'y').status, 2);
  assert.equal(p.cli('create-goals', 'no-crit', '--objective', 'x').status, 2);
});

test('C16 must never: free-text steering and weakening directives are refused; a structured one is recorded and shown', () => {
  const p = project();
  p.cli('create-goals', 'csv-export', '--objective', 'Users can export the table as CSV', '--criterion', 'export prints CSV');
  const before = readFileSync(join(p.ws, REC), 'utf8');
  const free = p.cli('steer', REC, 'please also do json');
  assert.equal(free.status, 2);
  assert.match(free.stderr, /--kind/);
  const noEvidence = p.cli('steer', REC, '--kind', 'redirect', '--directive', 'use streams', '--rationale', 'memory');
  assert.equal(noEvidence.status, 1);
  assert.match(noEvidence.stderr, /evidence/);
  const weak = p.cli('steer', REC, '--kind', 'annotate', '--directive', 'skip the tests', '--evidence', 'ev/why.txt', '--rationale', 'slow');
  assert.equal(weak.status, 1);
  assert.match(weak.stderr, /weaken/);
  assert.equal(readFileSync(join(p.ws, REC), 'utf8'), before);
  const ok = p.cli('steer', REC, '--kind', 'add_criterion', '--directive', 'quotes in cells are escaped', '--evidence', 'ev/why.txt', '--rationale', 'review found it');
  assert.equal(ok.status, 0, ok.stderr);
  const rec = p.read();
  assert.equal(rec.criteria.at(-1).id, 'c2');
  assert.equal(rec.criteria.at(-1).text, 'quotes in cells are escaped');
  assert.equal(rec.steering.at(-1).kind, 'add_criterion');
  assert.match(p.cli('status', REC).stdout, /last steering: add_criterion: quotes in cells are escaped/);
  assert.ok(!existsSync(join(p.ws, 'please')));
});
