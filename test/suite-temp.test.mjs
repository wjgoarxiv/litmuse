import './home.mjs';
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT, sandbox } from './helpers.mjs';

// `npm test` leaves the system temp folder as it found it. The runner preloads test/support/suite-temp.mjs, which makes
// one short `lmu-` folder, points TMPDIR (TEMP, TMP) at it and removes it on exit with whatever a test, a hook it spawned
// or a fixture left there; a test-file process inherits LITMUSE_SUITE_TMP and leaves that removal to the runner.
const PRELOAD = join(ROOT, 'test', 'support', 'suite-temp.mjs');
const box = realpathSync(mkdtempSync(join(tmpdir(), 'lmu-t-')));
after(() => rmSync(box, { recursive: true, force: true }));

const LEAVER = join(box, 'leave.mjs');
writeFileSync(LEAVER, [
  "import { mkdtempSync, writeFileSync } from 'node:fs';",
  "import { tmpdir } from 'node:os';",
  "import { join } from 'node:path';",
  "writeFileSync(join(mkdtempSync(join(tmpdir(), 'litmuse-left-')), 'f'), 'x');",
  'console.log(tmpdir());',
  '',
].join('\n'));

// One process started as `npm test` starts one, with a temp folder of its own so only its own folders are counted.
const start = (temp, extra = {}) => spawnSync(process.execPath, ['--import', PRELOAD, LEAVER], {
  cwd: box, encoding: 'utf8', env: { PATH: process.env.PATH, HOME: join(box, 'home'), TMPDIR: temp, TEMP: temp, TMP: temp, ...extra },
});

test('npm test preloads the suite temp folder', () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts.test, 'node --test --import ./test/support/suite-temp.mjs test/*.test.mjs');
});

test('the runner works in one short suite folder and removes it, with what a test left there, on exit', () => {
  const temp = realpathSync(mkdtempSync(join(box, 'sys-')));
  const r = start(temp);
  assert.equal(r.status, 0, r.stderr);
  const suite = r.stdout.trim();
  assert.ok(suite.startsWith(join(temp, 'lmu-')), suite);
  assert.ok(suite.length - temp.length <= 11, `the suite folder name stays short: ${suite}`);
  assert.equal(existsSync(suite), false, 'the suite folder is gone after exit');
  assert.deepEqual(readdirSync(temp), [], 'nothing is left in the temp folder');
});

test("a test-file process uses the runner's folder and leaves its removal to the runner", () => {
  const shared = realpathSync(mkdtempSync(join(box, 'run-')));
  mkdirSync(join(shared, 'keep'));
  const r = start(shared, { LITMUSE_SUITE_TMP: shared });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim(), shared);
  assert.equal(existsSync(join(shared, 'keep')), true, 'only the runner removes the shared folder');
});

test('a sandbox hands the suite folder to the hooks and the CLI it spawns', () => {
  const { env } = sandbox();
  if (process.env.LITMUSE_SUITE_TMP) assert.equal(env.TMPDIR, process.env.LITMUSE_SUITE_TMP);
  else assert.equal('TMPDIR' in env, false);
});
