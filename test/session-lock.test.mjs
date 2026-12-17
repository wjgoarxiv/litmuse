import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sessionPath } from '../plugin/hooks/lib/common.mjs';

// Parallel lanes park into their parent's one session record. Each PreToolUse is its own process that reads the
// record, adds a step and writes it back, so without a lock two lanes overwrite each other and a parked step is lost
// (or two steps get the same id). These tests run the real hook scripts as concurrent child processes.

const HOOKS = join(dirname(fileURLToPath(import.meta.url)), '..', 'plugin', 'hooks');
const ENV = { ...process.env };

function hookSync(name, payload, cwd) {
  return spawnSync(process.execPath, [join(HOOKS, `${name}.mjs`)], { input: JSON.stringify(payload), cwd, encoding: 'utf8', env: ENV, timeout: 60_000 });
}

function hookAsync(name, payload, cwd) {
  return new Promise((done) => {
    const child = spawn(process.execPath, [join(HOOKS, `${name}.mjs`)], { cwd, env: ENV, stdio: ['pipe', 'pipe', 'pipe'] });
    let stderr = '';
    child.stderr.on('data', (d) => { stderr += d; });
    child.on('close', (code) => done({ code, stderr }));
    child.stdin.end(JSON.stringify(payload));
  });
}

function workspace() {
  const ws = realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-lock-')));
  mkdirSync(join(ws, 'plans'));
  writeFileSync(join(ws, 'plans', 'p.md'), '# Plan\n\nStatus: approved\n\n## Todos\n\n- [ ] 1. Build\n- [ ] 2. Docs\n\n## Done when\n\ncheck: `node check.mjs`\n');
  writeFileSync(join(ws, 'check.mjs'), 'process.exit(0);\n');
  return ws;
}

const LANES = 12;

test('parallel lanes parking at once lose no step and never share an id', async () => {
  for (let round = 0; round < 3; round += 1) {
    const ws = workspace();
    const sid = `race${round}`;
    hookSync('user-prompt-submit', { prompt: 'lit start plans/p.md', session_id: sid, turn_id: 't1', cwd: ws }, ws);
    for (let i = 0; i < LANES; i += 1) {
      hookSync('subagent-start', { session_id: sid, agent_id: `lane${i}`, child_session_id: `${sid}kid${i}`, agent_type: 'litmuse/lit-executor', cwd: ws }, ws);
    }
    const results = await Promise.all(Array.from({ length: LANES }, (_, i) => hookAsync('pre-tool-use', {
      tool_name: 'bash', tool_input: { command: `git push origin lane${i}` }, session_id: `${sid}kid${i}`, cwd: ws,
    }, ws)));
    for (const r of results) assert.equal(r.code, 2, r.stderr);
    const run = JSON.parse(readFileSync(sessionPath(ws, sid), 'utf8')).run;
    const commands = run.parked.map((s) => s.command).sort();
    const want = Array.from({ length: LANES }, (_, i) => `git push origin lane${i}`).sort();
    assert.deepEqual(commands, want, `round ${round}: every lane's parked step is kept`);
    const ids = run.parked.map((s) => s.id);
    assert.equal(new Set(ids).size, ids.length, `round ${round}: ids are unique (${ids.join(', ')})`);
    assert.equal(run.seq, LANES, `round ${round}: the step counter counts every park`);
    assert.ok(!existsSync(`${sessionPath(ws, sid)}.lock`), 'no lock file is left behind');
  }
});

test('a lock left by a dead process is taken over, so parking still works', () => {
  const ws = workspace();
  hookSync('user-prompt-submit', { prompt: 'lit start plans/p.md', session_id: 'stale1', turn_id: 't1', cwd: ws }, ws);
  const file = sessionPath(ws, 'stale1');
  // A pid that cannot be alive, and a time far in the past.
  writeFileSync(`${file}.lock`, JSON.stringify({ pid: 2 ** 22 + 7, at: 1 }));
  const r = hookSync('pre-tool-use', { tool_name: 'bash', tool_input: { command: 'git push origin main' }, session_id: 'stale1', cwd: ws }, ws);
  assert.equal(r.status, 2, r.stderr);
  assert.equal(JSON.parse(readFileSync(file, 'utf8')).run.parked[0].command, 'git push origin main');
  assert.ok(!existsSync(`${file}.lock`), 'the taken-over lock is released');
});

test('a stale writer does not drop a step another lane parked after it read the record', () => {
  const ws = workspace();
  hookSync('user-prompt-submit', { prompt: 'lit start plans/p.md', session_id: 'fold1', turn_id: 't1', cwd: ws }, ws);
  hookSync('subagent-start', { session_id: 'fold1', agent_id: 'l1', child_session_id: 'fold1kid', agent_type: 'litmuse/lit-executor', cwd: ws }, ws);
  // The parent's PostToolUse-style writer reads the record before the lane parks and writes after it.
  const script = `
    import { readSession, writeSession } from ${JSON.stringify(join(HOOKS, 'lib', 'common.mjs'))};
    import { spawnSync } from 'node:child_process';
    const payload = { session_id: 'fold1', cwd: ${JSON.stringify(ws)} };
    const stale = readSession(payload);
    spawnSync(process.execPath, [${JSON.stringify(join(HOOKS, 'pre-tool-use.mjs'))}], { input: JSON.stringify({ tool_name: 'bash', tool_input: { command: 'git push origin lane' }, session_id: 'fold1kid', cwd: ${JSON.stringify(ws)} }), cwd: ${JSON.stringify(ws)} });
    writeSession(payload, { ...stale, skillsLoaded: ['x'] });
  `;
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', script], { cwd: ws, env: ENV, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const state = JSON.parse(readFileSync(sessionPath(ws, 'fold1'), 'utf8'));
  assert.deepEqual(state.skillsLoaded, ['x']);
  assert.deepEqual(state.run.parked.map((s) => s.command), ['git push origin lane']);
});
