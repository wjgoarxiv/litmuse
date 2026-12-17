// X08 on the card: `status --card` and `evidence` show the litgoal autoloop count the Stop brake writes (n/8) and the
// minutes left in its 30-minute window. The state is built by the brake itself: three held stops.
import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildCard } from '../lib/stage-card.mjs';
import { cardText } from '../lib/card-view.mjs';
import { buildEvidence, evidenceLines } from '../lib/evidence.mjs';

const HOOKS = join(dirname(fileURLToPath(import.meta.url)), '..', 'plugin', 'hooks');
const SGR = /\u001b\[[0-9;]*[A-Za-z]/gu;

function heldThreeTimes() {
  const ws = realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-autoloop-')));
  mkdirSync(join(ws, '.litmuse', 'goals'), { recursive: true });
  const record = join(ws, '.litmuse', 'goals', 'demo.json');
  const crit = (id) => ({ id, text: `${id} works`, status: 'open', attempt: 1, evidence: [] });
  const goal = { slug: 'demo', objective: 'demo works', criteria: [crit('c1'), crit('c2')], status: 'active', session_id: 'g1', blockers: [], verdict: null };
  const env = { ...process.env, HOME: ws, XDG_DATA_HOME: join(ws, 'd'), XDG_STATE_HOME: join(ws, 's'), LITMUSE_SESSION_STORE: join(ws, 'none') };
  const hook = (name, payload) => spawnSync(process.execPath, [join(HOOKS, `${name}.mjs`)], { input: JSON.stringify({ cwd: ws, session_id: 'g1', ...payload }), cwd: ws, encoding: 'utf8', env });
  writeFileSync(record, JSON.stringify({ ...goal, updated: '2026-12-16T00:00:00Z' }));
  hook('user-prompt-submit', { prompt: 'lit goal demo works', turn_id: 't1' });
  for (let i = 0; i < 3; i += 1) {
    writeFileSync(record, JSON.stringify({ ...goal, updated: `2026-12-16T00:00:0${i}Z` }));
    assert.equal(hook('stop', { turn_id: `s${i}` }).status, 2, `stop ${i} is held`);
  }
  const loop = JSON.parse(readFileSync(join(ws, '.litmuse', 'goals', 'demo.autoloop.json'), 'utf8'));
  assert.equal(loop.n, 3, 'the brake wrote three holds');
  return { ws, env };
}

test('X08: status --card shows the autoloop count n/8 and the minutes left', () => {
  const { ws, env } = heldThreeTimes();
  const card = buildCard({ cwd: ws, env });
  assert.equal(card.goal.autoloop.n, 3);
  assert.equal(card.goal.autoloop.max, 8);
  const plain = cardText(card, { env: { ...env, NO_COLOR: '1' }, stream: { isTTY: false }, cwd: ws, version: '1.1.0' });
  assert.match(plain, /autoloop 3\/8, (29|30) min left/);
  const framed = cardText(card, { env: { ...env, COLORTERM: 'truecolor', TERM: 'xterm-256color', LITMUSE_CARD: 'framed' }, stream: { isTTY: true, columns: 120, rows: 60 }, cwd: ws, version: '1.1.0' });
  assert.match(framed.replace(SGR, ''), /3\/8/);
});

test('X08: evidence reads the counter the brake writes, not a field the record never sets', () => {
  const { ws, env } = heldThreeTimes();
  const data = buildEvidence({ cwd: ws, env });
  assert.equal(data.gates.autoloop.n, 3);
  assert.equal(data.gates.autoloop.max, 8);
  assert.match(evidenceLines(data, { tab: 'gates' }).join('\n'), /autoloop: demo \(3\/8, (29|30) min left\)/);
});
