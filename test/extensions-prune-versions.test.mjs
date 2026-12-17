// C09 `extensions prune-versions`: Muse keeps one installed copy of each extension skill, so there are no old cached
// versions to prune. The verb exists, explains that, points at prune-backups for the copies LitMuse moved aside, and
// deletes nothing, with or without --yes.
import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, sandbox } from './helpers.mjs';

const BIN = join(ROOT, 'bin', 'litmuse.mjs');

test('C09 prune-versions is an explanatory no-op: exit 0, nothing removed even with --yes', () => {
  const { env, home } = sandbox();
  const backups = join(env.XDG_CONFIG_HOME, 'litmuse', 'extension-backups', '2026-01-01T00-00-00Z', 'lit-docx');
  mkdirSync(backups, { recursive: true });
  writeFileSync(join(backups, 'SKILL.md'), 'old\n');
  const skills = join(home, '.muse', 'skills', 'lit-docx');
  mkdirSync(skills, { recursive: true });
  writeFileSync(join(skills, 'SKILL.md'), 'current\n');
  for (const extra of [[], ['--yes']]) {
    const r = spawnSync(process.execPath, [BIN, 'extensions', 'prune-versions', ...extra], { env, encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /nothing to prune/i);
    assert.match(r.stdout, /prune-backups/);
  }
  assert.deepEqual(readdirSync(backups), ['SKILL.md']);
  assert.deepEqual(readdirSync(skills), ['SKILL.md']);
  const help = spawnSync(process.execPath, [BIN, 'extensions'], { env, encoding: 'utf8' });
  assert.match(help.stdout, /prune-versions/);
});
