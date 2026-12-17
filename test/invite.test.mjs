// C05 `litmuse invite [@id]` and the whole prompt `lit invite @id`: a local, cosmetic record of who invited you.
// Nothing is sent; the first inviter is kept.
import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT } from './helpers.mjs';
import { clubOn } from '../plugin/hooks/lib/invite.mjs';

const BIN = join(ROOT, 'bin', 'litmuse.mjs');
const HOOK = join(ROOT, 'plugin', 'hooks', 'user-prompt-submit.mjs');

function world() {
  const h = realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-invite-')));
  const cwd = join(h, 'proj');
  mkdirSync(join(cwd, '.git'), { recursive: true });
  // A proxy that answers nothing: any network attempt would fail, not reach the internet.
  const env = { PATH: process.env.PATH, HOME: h, XDG_DATA_HOME: join(h, 'd'), XDG_STATE_HOME: join(h, 's'), XDG_CONFIG_HOME: join(h, 'c'), HTTPS_PROXY: 'http://127.0.0.1:9', HTTP_PROXY: 'http://127.0.0.1:9' };
  const run = (...args) => spawnSync(process.execPath, [BIN, 'invite', ...args], { cwd, env, encoding: 'utf8' });
  const record = join(h, 'd', 'litmuse', 'invite.json');
  return { h, cwd, env, run, record };
}

test('C05 invite @alice records alice; a second id is kept out and the record bytes stay the same', () => {
  const w = world();
  assert.equal(clubOn(w.env), false);
  const a = w.run('@alice');
  assert.equal(a.status, 0, a.stderr);
  assert.match(a.stdout, /^INVITE: recorded alice/m);
  assert.equal(JSON.parse(readFileSync(w.record, 'utf8')).inviter, 'alice');
  assert.equal(clubOn(w.env), true);
  const bytes = readFileSync(w.record);
  assert.match(w.run('@alice').stdout, /^INVITE: same alice/m);
  const b = w.run('@bob');
  assert.equal(b.status, 0);
  assert.match(b.stdout, /^INVITE: kept alice/m);
  assert.deepEqual(readFileSync(w.record), bytes);
  const json = JSON.parse(w.run('--json').stdout);
  assert.equal(json.inviter, 'alice');
});

test('C05 a bad id exits 2 and writes nothing; bare invite prints the line to share', () => {
  const w = world();
  const bad = w.run('@not a valid id!');
  assert.equal(bad.status, 2);
  assert.match(bad.stdout, /^INVITE: invalid/m);
  assert.equal(existsSync(w.record), false);
  const bare = w.run();
  assert.equal(bare.status, 0);
  assert.match(bare.stdout, /lit invite @<your-github-id>/);
});

test('C05 must never: a linked LitMuse home fails and nothing is written through it', () => {
  const w = world();
  const real = join(w.h, 'elsewhere');
  mkdirSync(real);
  mkdirSync(join(w.h, 'd'));
  symlinkSync(real, join(w.h, 'd', 'litmuse'));
  const r = w.run('@alice');
  assert.equal(r.status, 1);
  assert.match(r.stdout, /^INVITE: failed/m);
  assert.equal(existsSync(join(real, 'invite.json')), false);
});

test('C05 the whole prompt records; a quoted mention does not; config club off hides the look and keeps the record', () => {
  const w = world();
  const hook = (prompt) => spawnSync(process.execPath, [HOOK], { input: JSON.stringify({ prompt, cwd: w.cwd, session_id: 'iv1', turn_id: 't' }), cwd: w.cwd, env: w.env, encoding: 'utf8' });
  hook('my friend said "lit invite @carol"');
  assert.equal(existsSync(w.record), false);
  const r = hook('lit invite @carol');
  assert.match(JSON.parse(r.stdout).hookSpecificOutput.additionalContext, /INVITE: recorded carol/);
  assert.equal(JSON.parse(readFileSync(w.record, 'utf8')).inviter, 'carol');
  spawnSync(process.execPath, [BIN, 'config', 'club', 'off'], { cwd: w.cwd, env: w.env, encoding: 'utf8' });
  assert.equal(clubOn(w.env), false);
  assert.equal(JSON.parse(readFileSync(w.record, 'utf8')).inviter, 'carol');
});

test('C05 invite is in --help', () => {
  assert.match(spawnSync(process.execPath, [BIN, '--help'], { env: world().env, encoding: 'utf8' }).stdout, /\n  invite\s+/);
});
