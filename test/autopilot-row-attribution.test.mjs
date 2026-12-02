import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sessionPath } from '../plugin/hooks/lib/common.mjs';

// D-OC7 and D-B: a parked step belongs to the row the run is working on, and a row ticked while a step is still
// parked under it is sent back, with `lit skip-row N` able to take it.

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const HOOKS = join(ROOT, 'plugin', 'hooks');
const SKILLS = join(ROOT, 'plugin', 'skills');
const STATE_HOME = mkdtempSync(join(tmpdir(), 'litmuse-rows-state-'));
const ENV = { ...process.env, XDG_STATE_HOME: STATE_HOME };

function hook(name, payload, cwd) {
  const r = spawnSync(process.execPath, [join(HOOKS, `${name}.mjs`)], { input: JSON.stringify(payload), cwd, encoding: 'utf8', env: ENV, timeout: 60_000 });
  let ctx = '';
  try { ctx = JSON.parse(r.stdout).hookSpecificOutput.additionalContext; } catch { ctx = ''; }
  return { code: r.status, stderr: r.stderr, ctx };
}
let n = 0;
const prompt = (ws, sid, text) => { n += 1; return hook('user-prompt-submit', { prompt: text, session_id: sid, turn_id: `t${n}`, cwd: ws }, ws); };
const stop = (ws, sid) => hook('stop', { session_id: sid, turn_id: 'stop', cwd: ws }, ws);
const bash = (ws, sid, command) => hook('pre-tool-use', { tool_name: 'bash', tool_input: { command }, session_id: sid, cwd: ws }, ws);
const state = (ws, sid) => JSON.parse(readFileSync(sessionPath(ws, sid, ENV), 'utf8'));
const nextRow = (ws, sid) => bash(ws, sid, `node ${SKILLS}/start-work/scripts/next-row.mjs plans/p.md --json`);

function workspace(rows) {
  const ws = realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-rows-')));
  mkdirSync(join(ws, 'plans'));
  writeFileSync(join(ws, 'check.mjs'), 'process.exit(0);\n');
  writeFileSync(join(ws, 'plans', 'p.md'), `# Plan\n\nStatus: approved\n\n## Todos\n\n${rows}\n## Done when\n\ncheck: \`node check.mjs\`\n`);
  return ws;
}
const setRows = (ws, rows) => {
  const file = join(ws, 'plans', 'p.md');
  writeFileSync(file, readFileSync(file, 'utf8').replace(/## Todos\n\n[\s\S]*?(?=\n## Done when|$)/, `## Todos\n\n${rows}`));
};
const DEP = '- [ ] 1. Docs\n  Depends on: 2\n- [ ] 2. Build\n- [ ] 3. Ship\n';

test('D-OC7 a step parked after next-row printed row 2 is filed under row 2, not under the first open row', () => {
  const ws = workspace(DEP);
  prompt(ws, 'oc7a', 'lit start plans/p.md');
  assert.equal(nextRow(ws, 'oc7a').code, 0, 'the helper script runs');
  assert.equal(bash(ws, 'oc7a', 'git push origin row2').code, 2);
  assert.equal(state(ws, 'oc7a').run.parked[0].row, '2');
});

test('D-OC7 with no next-row call, or once the recorded row is ticked, the first open row is used', () => {
  const ws = workspace(DEP);
  prompt(ws, 'oc7b', 'lit start plans/p.md');
  bash(ws, 'oc7b', 'git push origin a');
  assert.equal(state(ws, 'oc7b').run.parked[0].row, '1', 'no record yet');
  nextRow(ws, 'oc7b');
  setRows(ws, '- [ ] 1. Docs\n  Depends on: 2\n- [x] 2. Build\n- [ ] 3. Ship\n');
  bash(ws, 'oc7b', 'git push origin b');
  assert.equal(state(ws, 'oc7b').run.parked[1].row, '1', 'row 2 is ticked, so the record is not used');
});

test('D-OC7 a write boundary is filed under the row being worked on too', () => {
  const ws = workspace(DEP);
  prompt(ws, 'oc7c', 'lit start plans/p.md');
  nextRow(ws, 'oc7c');
  const out = realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-rows-out-')));
  hook('pre-tool-use', { tool_name: 'write_file', tool_input: { path: join(out, 'x.txt'), content: 'x' }, session_id: 'oc7c', cwd: ws }, ws);
  assert.equal(state(ws, 'oc7c').run.paths[0]?.row, '2');
});

test('D-B a row ticked while a step is still parked under it is sent back to be unticked', () => {
  const ws = workspace('- [ ] 1. Deploy\n- [ ] 2. Docs\n');
  prompt(ws, 'db1', 'lit start plans/p.md');
  bash(ws, 'db1', 'git push origin main');
  assert.equal(state(ws, 'db1').run.parked[0].row, '1');
  setRows(ws, '- [x] 1. Deploy\n- [ ] 2. Docs\n');
  const r = stop(ws, 'db1');
  assert.equal(r.code, 2);
  assert.match(r.stderr, /row 1 \(Deploy\) is ticked, but a step parked under it is still waiting/);
  assert.match(r.stderr, /Untick it/);
});

test('D-B a ticked row with no parked step is not sent back', () => {
  const ws = workspace('- [x] 1. Deploy\n- [ ] 2. Docs\n');
  prompt(ws, 'db2', 'lit start plans/p.md');
  assert.doesNotMatch(stop(ws, 'db2').stderr, /is ticked, but a step parked/);
});

test('D-B lit skip-row N takes a ticked row that still has a parked step: it adds the note and drops the step', () => {
  const ws = workspace('- [ ] 1. Deploy\n- [ ] 2. Docs\n');
  prompt(ws, 'db3', 'lit start plans/p.md');
  bash(ws, 'db3', 'git push origin main');
  setRows(ws, '- [x] 1. Deploy\n- [ ] 2. Docs\n');
  assert.match(prompt(ws, 'db3', 'lit skip-row 1').ctx, /Skipped row 1/);
  const plan = readFileSync(join(ws, 'plans', 'p.md'), 'utf8');
  assert.match(plan, /- \[x\] 1\. Deploy\n {2}SKIPPED \(lit skip-row\):/);
  assert.equal(state(ws, 'db3').run.parked.length, 0);
  assert.doesNotMatch(stop(ws, 'db3').stderr, /is ticked, but a step parked/);
});
