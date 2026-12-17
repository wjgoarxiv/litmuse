// S17 `lit check-back`: a report-only turn built from saved state; no schedule without the user's word.
import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOOKS = join(dirname(fileURLToPath(import.meta.url)), '..', 'plugin', 'hooks');

function world() {
  const ws = realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-cb-')));
  const env = { ...process.env, HOME: ws, XDG_DATA_HOME: join(ws, 'd'), XDG_STATE_HOME: join(ws, 's'), LITMUSE_SESSION_STORE: join(ws, 'none') };
  mkdirSync(join(ws, 'plans'));
  writeFileSync(join(ws, 'plans', 'p.md'), '# P\n- [x] 1. one\n- [ ] 2. two\n');
  let n = 0;
  const hook = (name, payload) => {
    const r = spawnSync(process.execPath, [join(HOOKS, `${name}.mjs`)], { input: JSON.stringify({ cwd: ws, session_id: 'cb1', ...payload }), cwd: ws, encoding: 'utf8', env });
    let ctx = '';
    try { ctx = JSON.parse(r.stdout).hookSpecificOutput.additionalContext; } catch { ctx = ''; }
    return { code: r.status, stderr: r.stderr, ctx };
  };
  return { ws, hook, prompt: (text) => hook('user-prompt-submit', { prompt: text, turn_id: `t${n += 1}` }) };
}

const cron = { tool_name: 'cron_create', tool_input: { schedule: '*/30 * * * *', prompt: 'lit check-back' } };

test('S17 must never: no check-back schedule without the user\'s word', () => {
  const w = world();
  w.prompt('lit fix the parser');
  const refused = w.hook('pre-tool-use', cron);
  assert.equal(refused.code, 2);
  assert.match(refused.stderr, /lit check-back schedule/);
  assert.match(w.prompt('lit check-back schedule').ctx, /cron_create[^]*lit check-back/);
  assert.equal(w.hook('pre-tool-use', cron).code, 0);
  assert.equal(w.hook('pre-tool-use', cron).code, 2, 'one job per yes');
});

test('S17 a check-back report is read-only; unchanged state says no change; a new prompt restores normal permissions', () => {
  const w = world();
  const first = w.prompt('lit check-back');
  assert.match(first.ctx, /Check-back report[^]*plans\/p\.md: 1 of 2 rows ticked/);
  for (const call of [
    { tool_name: 'write_file', tool_input: { path: join(w.ws, 'x.txt'), content: 'x' } },
    { tool_name: 'bash', tool_input: { command: 'ls' } },
    { tool_name: 'subagent_spawn', tool_input: { subagent_type: 'litmuse/lit-planner' } },
    { tool_name: 'cron_delete', tool_input: { id: '1' } },
    { tool_name: 'web_fetch', tool_input: { url: 'https://example.com' } },
  ]) assert.equal(w.hook('pre-tool-use', call).code, 2, call.tool_name);
  assert.match(w.prompt('lit check-back').ctx, /No change since the last check-back/);
  writeFileSync(join(w.ws, 'plans', 'p.md'), '# P\n- [x] 1. one\n- [x] 2. two\n');
  assert.match(w.prompt('lit check-back').ctx, /2 of 2 rows ticked/);
  w.prompt('thanks, now fix the parser');
  assert.equal(w.hook('pre-tool-use', { tool_name: 'bash', tool_input: { command: 'ls' } }).code, 0);
});
