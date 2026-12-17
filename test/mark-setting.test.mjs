import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { settingsCommand } from '../lib/settings.mjs';

// `config mark` is stored in LitMuse's own config.json. The extension engines read only LITCLAUDE_MARK (or another
// product's home), so the SessionStart context hands the stored value to every engine run as that variable.
const HOOK = join(dirname(fileURLToPath(import.meta.url)), '..', 'plugin', 'hooks', 'session-start.mjs');

function sessionContext(env) {
  const ws = mkdtempSync(join(tmpdir(), 'litmuse-mark-'));
  const r = spawnSync(process.execPath, [HOOK], {
    input: JSON.stringify({ hook_event_name: 'SessionStart', source: 'startup', session_id: 's-mark', cwd: ws }),
    cwd: ws, encoding: 'utf8', env,
  });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout).hookSpecificOutput.additionalContext;
}

test('mark: a stored `config mark off` reaches an engine run as LITCLAUDE_MARK=off', () => {
  const data = mkdtempSync(join(tmpdir(), 'litmuse-mark-data-'));
  const env = { ...process.env, XDG_DATA_HOME: data };
  delete env.LITCLAUDE_MARK;
  assert.equal(settingsCommand(['mark', 'off'], { env, print: () => {} }), 0);
  const ctx = sessionContext(env);
  const prefix = /`(LITCLAUDE_MARK=\w+)`/.exec(ctx)?.[1];
  assert.equal(prefix, 'LITCLAUDE_MARK=off', 'the session context names the engine variable with the stored value');
  // An engine run the model starts with that prefix sees the value in its own environment.
  const engine = spawnSync('/bin/sh', ['-c', `${prefix} "${process.execPath}" -e "process.stdout.write(process.env.LITCLAUDE_MARK ?? '')"`], { encoding: 'utf8', env });
  assert.equal(engine.stdout, 'off');
});

test('mark: meta is handed on too, and no stored mark adds nothing', () => {
  const data = mkdtempSync(join(tmpdir(), 'litmuse-mark-data-'));
  const env = { ...process.env, XDG_DATA_HOME: data };
  assert.doesNotMatch(sessionContext(env), /LITCLAUDE_MARK/, 'unset: the engines keep their own default');
  settingsCommand(['mark', 'meta'], { env, print: () => {} });
  assert.match(sessionContext(env), /`LITCLAUDE_MARK=meta`/);
});
