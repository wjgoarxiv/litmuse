// S16 the park notice: one OSC 9 terminal notice per parked step, from the watched card. It informs and approves nothing.
import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parkPings } from '../lib/park-ping.mjs';
import { recordParked, readStage, stageFile } from '../plugin/hooks/lib/stage.mjs';

const envOf = () => {
  const home = mkdtempSync(join(tmpdir(), 'litmuse-ping-'));
  return { HOME: home, XDG_DATA_HOME: join(home, 'd'), XDG_STATE_HOME: join(home, 's') };
};

test('S16 one notice per parked step, naming it and the words to type; control bytes become spaces', () => {
  const env = envOf();
  const card = { session: 's1', parked: [{ id: 's1', text: 'git push origin\u0007main' }] };
  const first = parkPings(card, env);
  assert.match(first, /^\u001b\]9;LIT waiting: git push origin main · type lit approve or lit deny\u0007$/u);
  assert.equal(parkPings(card, env), '', 'must never: the same step twice');
  assert.equal(card.parked.length, 1, 'the notice approves and removes nothing');
  assert.match(parkPings({ ...card, parked: [...card.parked, { id: 's2', text: 'npm publish' }] }, env), /npm publish/);
});

test('S16 off in config gives no notice; a record that cannot be written gives none either', () => {
  const env = envOf();
  mkdirSync(join(env.XDG_DATA_HOME, 'litmuse'), { recursive: true });
  writeFileSync(join(env.XDG_DATA_HOME, 'litmuse', 'config.json'), JSON.stringify({ parkPing: 'off' }));
  assert.equal(parkPings({ session: 's1', parked: [{ id: 's1', text: 'x' }] }, env), '');
  const ro = envOf();
  mkdirSync(join(ro.XDG_DATA_HOME, 'litmuse'), { recursive: true });
  chmodSync(join(ro.XDG_DATA_HOME, 'litmuse'), 0o555);
  assert.equal(parkPings({ session: 's1', parked: [{ id: 's1', text: 'x' }] }, ro), '');
  chmodSync(join(ro.XDG_DATA_HOME, 'litmuse'), 0o755);
});

test('S16 a parked step lands on the stage record the card reads, masked', () => {
  const env = envOf();
  const cwd = mkdtempSync(join(tmpdir(), 'litmuse-ping-ws-'));
  recordParked({ cwd, session_id: 'p1' }, { id: 's3', command: 'curl -H "Authorization: Bearer abcdefghijklmnop" x' }, env);
  const rec = readStage(stageFile(cwd, 'p1', env));
  assert.equal(rec.parked[0].id, 's3');
  assert.doesNotMatch(rec.parked[0].text, /abcdefghijklmnop/);
});
