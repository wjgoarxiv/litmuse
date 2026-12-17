// C06 `litmuse agent-file project [--dir <path>]`: the marked LitFamily block in a repository's AGENTS.md, and lit-init
// runs it. The user's own text stays byte-identical; a linked AGENTS.md is never written.
import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT } from './helpers.mjs';

const BIN = join(ROOT, 'bin', 'litmuse.mjs');

function repo() {
  const h = realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-projblock-')));
  const dir = join(h, 'repo');
  mkdirSync(join(dir, '.git'), { recursive: true });
  const env = { PATH: process.env.PATH, HOME: h, XDG_DATA_HOME: join(h, 'd'), XDG_STATE_HOME: join(h, 's'), XDG_CONFIG_HOME: join(h, 'c') };
  const run = (...args) => spawnSync(process.execPath, [BIN, 'agent-file', 'project', ...args], { cwd: dir, env, encoding: 'utf8' });
  return { h, dir, env, run };
}

test('C06 a repo without AGENTS.md gets one with only the block; a second run changes no byte', () => {
  const r = repo();
  const first = r.run();
  assert.equal(first.status, 0, first.stdout + first.stderr);
  assert.match(first.stdout, /^AGENT_FILE: created .*AGENTS\.md/m);
  const text = readFileSync(join(r.dir, 'AGENTS.md'), 'utf8');
  assert.match(text, /LitFamily · LitMuse/);
  assert.doesNotMatch(text, /config agentFile off/, 'the project block does not point at the global switch');
  const again = r.run();
  assert.match(again.stdout, /^AGENT_FILE: unchanged/m);
  assert.equal(readFileSync(join(r.dir, 'AGENTS.md'), 'utf8'), text);
});

test('C06 must never: text around the block stays byte-identical; a linked AGENTS.md is left alone', () => {
  const r = repo();
  const mine = '# Mine\n\nKeep this.\n';
  writeFileSync(join(r.dir, 'AGENTS.md'), mine);
  r.run();
  const text = readFileSync(join(r.dir, 'AGENTS.md'), 'utf8');
  assert.ok(text.startsWith(mine), 'the user text above the block is unchanged');
  const other = repo();
  const target = join(other.h, 'target.md');
  writeFileSync(target, 'target\n');
  symlinkSync(target, join(other.dir, 'AGENTS.md'));
  const linked = other.run();
  assert.equal(linked.status, 1);
  assert.match(linked.stdout, /refused-symlink/);
  assert.equal(readFileSync(target, 'utf8'), 'target\n');
});

test('C06 --dir names another folder; lit-init runs the writer; agent-file is in --help', () => {
  const r = repo();
  const other = join(r.h, 'elsewhere');
  mkdirSync(other);
  const out = spawnSync(process.execPath, [BIN, 'agent-file', 'project', '--dir', other], { cwd: r.dir, env: r.env, encoding: 'utf8' });
  assert.equal(out.status, 0);
  assert.match(readFileSync(join(other, 'AGENTS.md'), 'utf8'), /LitFamily · LitMuse/);
  assert.match(readFileSync(join(ROOT, 'plugin', 'skills', 'lit-init', 'SKILL.md'), 'utf8'), /npx @litfamily\/litmuse agent-file project/);
  assert.match(spawnSync(process.execPath, [BIN, '--help'], { env: r.env, encoding: 'utf8' }).stdout, /\n  agent-file\s+project/);
});
