import './home.mjs';
// The scripts the model runs from a skill must not leave `.litmuse/` state inside LitMuse's own install folder either:
// the installer reads any extra file under the stage folder as a change made by hand and then refuses to update.
// The hooks have the same guard (state-outside-install-folder.test.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { ROOT, walk } from './helpers.mjs';
import { paths } from '../lib/paths.mjs';

const script = (skill, name) => join(ROOT, 'plugin', 'skills', skill, 'scripts', name);
const run = (file, args, cwd) => spawnSync(process.execPath, [file, ...args], { cwd, encoding: 'utf8', env: { ...process.env } });

const target = mkdtempSync(join(tmpdir(), 'litmuse-own-target-'));
process.on('exit', () => rmSync(target, { recursive: true, force: true }));

const LEDGER = ['--session', 'own-1', '--kind', 'note', '--text', 'x'];
const CASES = [
  ['ledger-append', script('start-work', 'ledger-append.mjs'), LEDGER],
  ['lit-team init', script('lit-team', 'team.mjs'), ['init', '--name', 'own']],
  ['wikify config', script('wikify', 'wikify-knowledge.mjs'), ['config', '--capture', 'on']],
  ['lit-hijack init', script('lit-hijack', 'hijack.mjs'), ['init', '@RUN@', '--target', target]],
  ['lit-adhd rewind', script('lit-adhd', 'rewind.mjs'), ['--session', 'own-3']],
];

for (const [name, file, args] of CASES) {
  test(`${name} run in the install folder writes no state there`, () => {
    const cwd = join(paths(process.env).stage, name.replace(/\W+/gu, '-'));
    mkdirSync(cwd, { recursive: true });
    const before = walk(cwd).sort();
    run(file, args.map((a) => (a === '@RUN@' ? join(cwd, '.litmuse', 'hijack', 'r1') : a)), cwd);
    assert.deepEqual(walk(cwd).sort(), before, `${name} left state in ${cwd}`);
  });
}

test('the same scripts keep their state in an ordinary workspace', () => {
  const ws = mkdtempSync(join(tmpdir(), 'litmuse-own-ws-'));
  try {
    for (const [name, file, args] of CASES) {
      if (name === 'lit-adhd rewind') continue;
      run(file, args.map((a) => (a === '@RUN@' ? join(ws, '.litmuse', 'hijack', 'r1') : a)), ws);
    }
    const after = walk(ws);
    for (const dir of ['ledger', 'team', 'wiki', 'hijack']) {
      assert.ok(after.some((f) => f.startsWith(join('.litmuse', dir, ''))), `${dir} written: ${after.join(', ')}`);
    }
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});
