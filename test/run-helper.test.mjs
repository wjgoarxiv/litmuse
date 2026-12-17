// Y01 safe form: a working helper (litmuse/lit-executor) starts inside a start-work run only after this Muse showed the
// hooks a child session id at SubagentStart, so the child's own calls meet the run guard. Until then it is parked
// (ask) or skipped (zero-touch), as before.
import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOOKS = join(dirname(fileURLToPath(import.meta.url)), '..', 'plugin', 'hooks');

function world() {
  const ws = realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-helper-')));
  const env = { ...process.env, HOME: ws, XDG_DATA_HOME: join(ws, 'd'), XDG_STATE_HOME: join(ws, 's'), LITMUSE_SESSION_STORE: join(ws, 'none') };
  mkdirSync(join(ws, '.git'));
  mkdirSync(join(ws, 'plans'));
  writeFileSync(join(ws, 'plans', 'p.md'), '# P\nStatus: approved\n- [ ] 1. one\n- [ ] 2. two\n');
  const hook = (name, payload) => spawnSync(process.execPath, [join(HOOKS, `${name}.mjs`)], { input: JSON.stringify({ cwd: ws, session_id: 'run1', ...payload }), cwd: ws, encoding: 'utf8', env });
  hook('user-prompt-submit', { prompt: 'lit start plans/p.md', turn_id: 't1' });
  return { ws, env, hook };
}
const executor = { tool_name: 'subagent_spawn', tool_input: { subagent_type: 'litmuse/lit-executor', prompt: 'do row 2' } };

test('Y01 must never: before any child session id was seen, a working helper does not start inside a run', () => {
  const w = world();
  const r = w.hook('pre-tool-use', executor);
  assert.equal(r.status, 2);
  assert.equal(existsSync(join(w.ws, 's', 'litmuse', 'host-facts.json')), false);
});

test('Y01 once SubagentStart named a child session, the executor starts and its child is bound to the run guard', () => {
  const w = world();
  w.hook('subagent-start', { agent_type: 'litmuse/lit-verifier', child_session_id: 'kid1' });
  assert.ok(existsSync(join(w.ws, 's', 'litmuse', 'host-facts.json')));
  const r = w.hook('pre-tool-use', executor);
  assert.equal(r.status, 0, r.stderr);
  w.hook('subagent-start', { agent_type: 'litmuse/lit-executor', child_session_id: 'kid2' });
  const child = spawnSync(process.execPath, [join(HOOKS, 'pre-tool-use.mjs')], { input: JSON.stringify({ cwd: w.ws, session_id: 'kid2', tool_name: 'bash', tool_input: { command: 'git push origin main' } }), cwd: w.ws, encoding: 'utf8', env: w.env });
  assert.equal(child.status, 2, 'the child meets the run guard');
  assert.equal(w.hook('pre-tool-use', { tool_name: 'subagent_spawn', tool_input: { subagent_type: 'general-purpose' } }).status, 2, 'only the LitMuse executor');
});
