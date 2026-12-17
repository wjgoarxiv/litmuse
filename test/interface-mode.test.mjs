// X16: an interface request gets a mode from its wording (build, polish, audit, harden). Audit is read-only unless a fix
// is asked in the same prompt; the PreToolUse hook refuses an edit during an audit.
import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { interfaceMode } from '../plugin/hooks/lib/routes.mjs';

const HOOKS = join(dirname(fileURLToPath(import.meta.url)), '..', 'plugin', 'hooks');

test('X16 the mode comes from the wording, with the three overrides; no interface noun means no mode', () => {
  assert.equal(interfaceMode('build a landing page for my bakery'), 'build');
  assert.equal(interfaceMode('audit the settings page'), 'audit');
  assert.equal(interfaceMode('audit and fix the settings page'), 'build', 'a fix in the same prompt edits');
  assert.equal(interfaceMode('polish the navbar'), 'polish');
  assert.equal(interfaceMode('polish the navbar with a new layout'), 'build', 'polish never restructures');
  assert.equal(interfaceMode('harden the signup form against bad input'), 'harden');
  assert.equal(interfaceMode("don't harden it, just style the signup form"), 'build', 'negated harden');
  assert.equal(interfaceMode('이 문단 다듬어줘'), null);
  assert.equal(interfaceMode('서버 상태 점검'), null);
});

function hook(name, payload, ws, env) {
  const r = spawnSync(process.execPath, [join(HOOKS, `${name}.mjs`)], { input: JSON.stringify({ cwd: ws, ...payload }), cwd: ws, encoding: 'utf8', env, timeout: 60_000 });
  let ctx = '';
  try { ctx = JSON.parse(r.stdout).hookSpecificOutput.additionalContext; } catch { ctx = ''; }
  return { code: r.status, stderr: r.stderr, ctx };
}

test('X16 must never: an audit request refuses edits; an audit-and-fix request does not', () => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-ui-')));
  const env = { ...process.env, HOME: base, XDG_DATA_HOME: join(base, 'd'), XDG_STATE_HOME: join(base, 's'), LITMUSE_SESSION_STORE: join(base, 'none') };
  const write = { tool_name: 'write_file', tool_input: { path: join(base, 'page.html'), content: 'x' }, session_id: 'ui1' };
  const plan = hook('user-prompt-submit', { prompt: 'lit audit the settings page', session_id: 'ui1', turn_id: 't1' }, base, env);
  assert.match(plan.ctx, /Interface mode: audit/);
  const refused = hook('pre-tool-use', write, base, env);
  assert.equal(refused.code, 2);
  assert.match(refused.stderr, /audit is read-only/);
  assert.equal(hook('pre-tool-use', { tool_name: 'bash', tool_input: { command: 'rm page.html' }, session_id: 'ui1' }, base, env).code, 2);
  assert.equal(hook('pre-tool-use', { tool_name: 'bash', tool_input: { command: 'git status' }, session_id: 'ui1' }, base, env).code, 0, 'reading still works');
  hook('user-prompt-submit', { prompt: 'lit audit and fix the settings page', session_id: 'ui1', turn_id: 't2' }, base, env);
  assert.equal(hook('pre-tool-use', write, base, env).code, 0);
});

test('X18 `lit workflow` proposes first; no helper starts until the user says yes; casual workflow words do nothing', () => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-wf-')));
  const env = { ...process.env, HOME: base, XDG_DATA_HOME: join(base, 'd'), XDG_STATE_HOME: join(base, 's'), LITMUSE_SESSION_STORE: join(base, 'none') };
  const spawnHelper = { tool_name: 'subagent_spawn', tool_input: { subagent_type: 'litmuse/lit-executor', prompt: 'do row 1' }, session_id: 'wf1' };
  const asked = hook('user-prompt-submit', { prompt: 'lit workflow refactor the parser', session_id: 'wf1', turn_id: 't1' }, base, env);
  assert.match(asked.ctx, /Run it as a workflow\? \(yes \/ no\)/);
  const refused = hook('pre-tool-use', spawnHelper, base, env);
  assert.equal(refused.code, 2, 'must never: no helper before the opt-in');
  assert.match(refused.stderr, /has not said yes/);
  const yes = hook('user-prompt-submit', { prompt: 'yes', session_id: 'wf1', turn_id: 't2' }, base, env);
  assert.match(yes.ctx, /opted in/);
  assert.equal(hook('pre-tool-use', spawnHelper, base, env).code, 0);
  const casual = hook('user-prompt-submit', { prompt: 'the CI workflow is broken, lit fix it', session_id: 'wf2', turn_id: 't1' }, base, env);
  assert.doesNotMatch(casual.ctx, /Run it as a workflow/);
  const off = hook('user-prompt-submit', { prompt: 'lit ultracode refactor the parser', session_id: 'wf3', turn_id: 't1' }, base, { ...env, LITMUSE_WORKFLOW: '0' });
  assert.match(off.ctx, /LITMUSE_WORKFLOW=0[^]*helper/);
  assert.doesNotMatch(off.ctx, /Run it as a workflow/);
});
