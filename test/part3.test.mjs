// Row 20 Part 3: install, skills and agents (X36, X39, X40, X41, X42, X44, X46, K01, K03, D06).
import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { ROOT, sandbox, collect } from './helpers.mjs';
import { parse } from '../lib/flags.mjs';
import { officialBuildLines, officialBuildLinesForFile, repoOf } from '../lib/official-build.mjs';
import { doctor } from '../lib/doctor.mjs';
import { install } from '../lib/install.mjs';
import { installedFolder, planHostRun } from '../lib/host-run.mjs';
import { detectRoute } from '../plugin/hooks/lib/routes.mjs';
import { archiveIdleSessions } from '../plugin/hooks/lib/session-archive.mjs';
import { sessionPath } from '../plugin/hooks/lib/common.mjs';

const BIN = join(ROOT, 'bin', 'litmuse.mjs');
const quiet = () => {};

const snapshotTree = (root, prefix = '') => {
  const out = [];
  for (const name of readdirSync(join(root, prefix)).sort()) {
    const rel = prefix ? `${prefix}/${name}` : name;
    const full = join(root, rel);
    if (statSync(full).isDirectory()) out.push(...snapshotTree(root, rel));
    else out.push([rel, readFileSync(full, 'utf8')]);
  }
  return out;
};

test('X36 a mistyped --dry-run stops before any install and a yes value is a dry run', () => {
  const bad = parse(['install', '--dry-run=ture']);
  assert.match(bad.problem, /--dry-run takes true, 1 or yes/);
  assert.equal(bad.flags.dryRun, undefined);
  const { env, home } = sandbox();
  const before = snapshotTree(home);
  const run = spawnSync(process.execPath, [BIN, 'install', '--dry-run=ture'], { env, encoding: 'utf8', input: '' });
  assert.equal(run.status, 64, run.stderr);
  assert.match(run.stdout, /--dry-run takes true, 1 or yes/);
  assert.deepEqual(snapshotTree(home), before, 'a mistyped --dry-run writes nothing in the home tree');
  assert.equal(parse(['--dry-run=yes', 'install']).flags.dryRun, true);
});

test('X40 official copy prints OFFICIAL_BUILD and a renamed copy adds the warning', async () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  const lines = officialBuildLines(pkg);
  assert.match(lines[0], /^OFFICIAL_BUILD: @litfamily\/litmuse from github.com\/wjgoarxiv\/litmuse/);
  assert.equal(lines.length, 1);
  const fork = officialBuildLines({ name: 'my-fork', version: '0.0.1', repository: { url: 'https://github.com/other/fork.git' } });
  assert.match(fork[1], /OFFICIAL_BUILD_WARNING: this copy is my-fork from other\/fork/);
  const missing = officialBuildLines({ name: '@litfamily/litmuse', version: '1.1.0' });
  assert.match(missing[1], /unknown repository/);
  const { env } = sandbox();
  const out = collect();
  await doctor({ env, flags: { offline: true }, print: out.print });
  assert.match(out.text(), /OFFICIAL_BUILD: @litfamily\/litmuse from github.com\/wjgoarxiv\/litmuse/);
  assert.doesNotMatch(out.text(), /OFFICIAL_BUILD_WARNING/);
  assert.match(out.text(), /installer only: Muse has no plugin marketplace/);
  assert.match(out.text(), /hooks there are untested/);
});

test('X40 repoOf keeps a dotted repo name and a missing or malformed package.json warns without throwing', () => {
  assert.equal(repoOf({ repository: { url: 'https://github.com/wjgoarxiv/lit.muse.git' } }), 'wjgoarxiv/lit.muse');
  assert.equal(repoOf({ repository: 'git@github.com:other/lit.muse.git' }), 'other/lit.muse');
  const { home } = sandbox();
  const missing = officialBuildLinesForFile(join(home, 'nope', 'package.json'));
  assert.match(missing[1], /OFFICIAL_BUILD_WARNING: this copy is unnamed from an unknown repository/);
  const badPath = join(home, 'package.json');
  writeFileSync(badPath, '{not json');
  assert.match(officialBuildLinesForFile(badPath)[1], /unknown repository/);
});

test('X41 postinstall prints the setup line and writes nothing', () => {
  const { env, home } = sandbox();
  const before = readdirSync(home);
  const run = spawnSync(process.execPath, [join(ROOT, 'lib', 'postinstall.mjs')], { env, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /Set it up with: npx @litfamily\/litmuse@latest install/);
  assert.deepEqual(readdirSync(home), before);
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts.postinstall, 'node lib/postinstall.mjs', 'npm runs this script on a global install');
});

test('X42 and D06 the reference names one installer route and leaves app hooks untested', () => {
  const readme = readFileSync(join(ROOT, 'README.md'), 'utf8');
  const reference = readFileSync(join(ROOT, 'docs', 'reference.md'), 'utf8');
  assert.match(reference, /npm install -g @litfamily\/litmuse/);
  assert.match(reference, /only prints that setup line/);
  assert.match(reference, /no plugin marketplace/);
  assert.match(reference, /Hooks in the Muse app are untested/);
  assert.match(reference, /litmuse config/);
  for (const text of [readme, reference]) assert.doesNotMatch(text, /hooks run in the Muse app/i);
});

test('X44 a session file idle for 8 days is archived and the current session stays', () => {
  const { env, home } = sandbox();
  const cwd = join(home, 'proj');
  mkdirSync(cwd);
  const old = sessionPath(cwd, 'old-session', env);
  const current = sessionPath(cwd, 'now-session', env);
  mkdirSync(join(old, '..'), { recursive: true });
  writeFileSync(old, '{"route":"lit-loop"}\n');
  writeFileSync(current, '{"route":"lit-plan"}\n');
  const then = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
  utimesSync(old, then, then);
  utimesSync(current, then, then);
  const moved = archiveIdleSessions({ cwd, sessionId: 'now-session', env });
  assert.equal(moved.length, 1);
  assert.equal(readFileSync(moved[0], 'utf8'), '{"route":"lit-loop"}\n');
  assert.equal(readFileSync(current, 'utf8'), '{"route":"lit-plan"}\n');
  assert.throws(() => statSync(old));
});

test('X44 archive moves a whole session together or not at all, and one blocked group does not stop the rest', () => {
  const { env, home } = sandbox();
  const cwd = join(home, 'proj');
  mkdirSync(cwd);
  const putSibling = (id, suffix, ageMs) => {
    const base = sessionPath(cwd, id, env);
    const file = suffix === '.json' ? base : base.replace(/\.json$/, suffix);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, `${id}${suffix}\n`);
    const at = new Date(Date.now() - ageMs);
    utimesSync(file, at, at);
    return file;
  };
  const day = 24 * 60 * 60 * 1000;
  // split-session: main file fresh, sibling old. Neither may move.
  const splitMain = putSibling('split-session', '.json', 0);
  const splitSibling = putSibling('split-session', '.receipts.json', 8 * day);
  // gone-session: every file old. Both move.
  const goneMain = putSibling('gone-session', '.json', 8 * day);
  const goneSibling = putSibling('gone-session', '.handoff', 9 * day);
  // blocked-session: both old, but a directory sits at one archive destination.
  const blockedMain = putSibling('blocked-session', '.json', 8 * day);
  const blockedSibling = putSibling('blocked-session', '.receipts.json', 8 * day);
  const wsDir = dirname(blockedMain);
  const archiveDir = join(dirname(dirname(wsDir)), 'archive', 'sessions', basename(wsDir));
  mkdirSync(join(archiveDir, 'blocked-session.receipts.json'), { recursive: true });

  const moved = archiveIdleSessions({ cwd, sessionId: 'now-session', env });
  const names = moved.map((f) => basename(f)).sort();
  assert.deepEqual(names, ['gone-session.handoff', 'gone-session.json']);
  assert.throws(() => statSync(goneMain));
  assert.throws(() => statSync(goneSibling));
  assert.equal(readFileSync(splitMain, 'utf8'), 'split-session.json\n', 'fresh main stays');
  assert.equal(readFileSync(splitSibling, 'utf8'), 'split-session.receipts.json\n', 'old sibling stays with its fresh main');
  assert.equal(readFileSync(blockedMain, 'utf8'), 'blocked-session.json\n', 'blocked group main stays');
  assert.equal(readFileSync(blockedSibling, 'utf8'), 'blocked-session.receipts.json\n', 'blocked group sibling stays');
});

test('X46 path and run: not installed stops, dry-run starts nothing, a missing muse binary is named', async () => {
  const { env } = sandbox();
  const missing = spawnSync(process.execPath, [BIN, 'path'], { env, encoding: 'utf8', input: '' });
  assert.notEqual(missing.status, 0);
  assert.match(missing.stdout, /npx @litfamily\/litmuse@latest install/);
  const dry = spawnSync(process.execPath, [BIN, '--dry-run', 'run', '--', '--version'], { env, encoding: 'utf8', input: '' });
  assert.equal(dry.status, 0, dry.stderr);
  assert.match(dry.stdout, /muse --version/);
  await install({ env, flags: { yes: true }, interactive: false, print: quiet });
  assert.equal(spawnSync(process.execPath, [BIN, 'path'], { env, encoding: 'utf8', input: '' }).stdout.trim(), installedFolder(env));
  let spawned = false;
  const gone = planHostRun({
    env,
    args: ['--version'],
    lookup: () => null,
    spawnImpl: () => { spawned = true; return { status: 0 }; },
  });
  assert.equal(spawned, false);
  assert.equal(gone.code, 1);
  assert.match(gone.lines[0], /failed to start muse/);
});

test('X46 run reports a non-ENOENT spawn failure and the dry-run preview quotes arguments', async () => {
  const { env } = sandbox();
  await install({ env, flags: { yes: true }, interactive: false, print: quiet });
  const denied = planHostRun({
    env,
    args: ['--version'],
    lookup: () => '/opt/fake/muse',
    spawnImpl: () => ({ error: Object.assign(new Error('spawn /opt/fake/muse EACCES'), { code: 'EACCES' }), status: null }),
  });
  assert.equal(denied.code, 1);
  assert.equal(denied.started, false);
  assert.match(denied.lines[0], /failed to start muse: spawn \/opt\/fake\/muse EACCES/);
  const preview = planHostRun({ env, args: ['--title', 'a b', "it's", ''], dryRun: true });
  assert.match(preview.lines[0], /'a b'/);
  assert.match(preview.lines[0], /'it'\\''s'/);
  assert.match(preview.lines[0], /''$/);
});

test('K01 every shipped skill folder has a SKILL.md, lit-xlsx is a stub, and a stub ships only SKILL.md', () => {
  const root = join(ROOT, 'plugin', 'skills');
  const ids = readdirSync(root).filter((name) => statSync(join(root, name)).isDirectory()).sort();
  assert.ok(ids.includes('lit-xlsx'));
  assert.equal(ids.length, 43);
  assert.deepEqual(readdirSync(join(root, 'lit-xlsx')), ['SKILL.md']);
  assert.deepEqual(readdirSync(join(root, 'frontend-ui-ux')), ['SKILL.md']);
  assert.match(readFileSync(join(root, 'lit-xlsx', 'SKILL.md'), 'utf8'), /extensions install lit-xlsx/);
});

test('K03 the old command names open the skills they were renamed to', () => {
  assert.equal(detectRoute('lit init-deep a repo').route, 'lit-init');
  assert.equal(detectRoute('lit korean-ai-slop-remover the draft').route, 'lit-humanizer');
});
