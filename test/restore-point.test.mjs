import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SNAPSHOT_LIMITS, restoreSnapshot, takeSnapshot } from '../plugin/hooks/lib/snapshot.mjs';
import { startNote } from '../plugin/hooks/lib/autopilot.mjs';
import { zeroTouchShell } from '../plugin/hooks/lib/zero-touch.mjs';

// The restore point of a zero-touch run. A project over the limits still gets one, without its largest folders, and a
// restore takes nothing from the user: whatever it replaces or removes is kept.
const BIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'litmuse.mjs');
const small = (over) => ({ ...SNAPSHOT_LIMITS, ...over });

function scratch(t, files = {}) {
  const root = join(realpathSync(mkdtempSync(join(tmpdir(), 'lmu-point-'))), 'project');
  t.after(() => rmSync(dirname(root), { recursive: true, force: true }));
  mkdirSync(root);
  const box = {
    root,
    at: (rel) => join(root, rel),
    put: (rel, text = `${rel}\n`) => { mkdirSync(dirname(join(root, rel)), { recursive: true }); writeFileSync(join(root, rel), text); },
    many: (dir, count) => { for (let n = 0; n < count; n += 1) box.put(`${dir}/f${n}.txt`); },
    read: (rel) => readFileSync(join(root, rel), 'utf8'),
    has: (rel) => existsSync(join(root, rel)),
    store: (args, options = {}) => execFileSync('git', ['--git-dir', join(root, '.litmuse/snapshots.git'), ...args], { cwd: root, encoding: 'utf8', ...options }).trim(),
    names: (ref) => box.store(['ls-tree', '-r', '--name-only', '-z', ref]).split('\0').filter(Boolean).sort(),
  };
  for (const [rel, text] of Object.entries({ 'a.md': 'first\n', 'src/b.py': 'x = 1\n', ...files })) box.put(rel, text);
  return box;
}

test('a project over the limits is recorded without its largest folder, in a ref an older version does not read', (t) => {
  const box = scratch(t);
  box.many('data/runs/big', 30);
  box.many('data/runs/few', 2);
  const taken = takeSnapshot(box.root, 'r1', small({ files: 10 }));
  assert.equal(taken.ok, true, taken.reason);
  assert.deepEqual(taken.left_out, ['data/runs/big']);
  assert.deepEqual(box.names('refs/partial/r1'), ['a.md', 'data/runs/few/f0.txt', 'data/runs/few/f1.txt', 'src/b.py']);
  assert.equal(taken.files, 4);
  assert.equal(box.store(['for-each-ref', 'refs/runs/']), '');
  const whole = takeSnapshot(box.root, 'r1');
  assert.deepEqual([whole.ref, whole.left_out], ['refs/runs/r1', []]);
  assert.equal(box.store(['for-each-ref', 'refs/partial/']), '', 'one id has one snapshot');
  const flat = takeSnapshot(box.root, 'r2', small({ files: 0 }));
  assert.equal(flat.ok, false);
  assert.match(flat.reason, /directly in the project folder/u);
});

test('the last runs are counted over both kinds', (t) => {
  const box = scratch(t);
  box.many('data', 9);
  for (let n = 1; n <= 7; n += 1) {
    assert.equal(takeSnapshot(box.root, `r${n}`, n % 2 ? small({ files: 5 }) : small({})).ok, true);
    spawnSync('sleep', ['0.01']);
  }
  assert.deepEqual(box.store(['for-each-ref', '--format=%(refname:lstrip=2)']).split('\n').sort(), ['r3', 'r4', 'r5', 'r6', 'r7']);
});

test('many folders to leave out go by the name of the folder that holds them', (t) => {
  const box = scratch(t);
  for (let n = 0; n < 1100; n += 1) box.put(`data/all/r${n}/f`, 'x');
  const taken = takeSnapshot(box.root, 'r1', small({ files: 3 }));
  assert.deepEqual(taken.left_out, ['data/all'], taken.reason);
});

test('files over the size limit are not counted, and their folders are named only when that made the project fit', (t) => {
  const box = scratch(t, { 'media/film.bin': 'x'.repeat(5000) });
  const tight = takeSnapshot(box.root, 'r1', small({ fileBytes: 1000, totalBytes: 2000 }));
  assert.deepEqual([tight.ok, tight.left_out, tight.large_in], [true, [], ['media']]);
  assert.deepEqual(takeSnapshot(box.root, 'r1', small({ fileBytes: 1000 })).large_in, []);
});

test('the run says what its restore point leaves out', () => {
  const run = { plan: 'plans/p.md', charter: [], scope: [], consentHash: null, autonomy: 'zero-touch', checkpoint: { ok: true, left_out: ['data'], large_in: ['media'] } };
  assert.match(startNote(run), /leaves out `data`, files over 5 MB in `media`; a change or a delete in there cannot be undone/u);
  assert.doesNotMatch(startNote({ ...run, checkpoint: { ok: true, left_out: [], large_in: [] } }), /leaves out/u);
});

test('a restore writes only what differs and keeps what it replaces', (t) => {
  const box = scratch(t, { 'way/in/c.txt': 'c\n', 'file.txt': 'file\n' });
  chmodSync(box.at('src/b.py'), 0o600);
  takeSnapshot(box.root, 'r1');
  const before = statSync(box.at('src/b.py'));
  box.put('a.md', 'second\n');
  rmSync(box.at('way'), { recursive: true });
  box.put('way', 'a file now\n');
  rmSync(box.at('file.txt'));
  box.put('file.txt/mine', 'mine\n');
  const done = restoreSnapshot(box.root, 'r1');
  assert.deepEqual(done.overwritten.sort(), ['a.md', 'file.txt', 'way']);
  assert.deepEqual([box.read('a.md'), box.read('file.txt'), box.read('way/in/c.txt')], ['first\n', 'file\n', 'c\n']);
  assert.match(done.saved_in, /^\.litmuse\/restored-over\/r1-\d+$/u);
  assert.deepEqual(['a.md', 'file.txt/mine', 'way'].map((rel) => box.read(`${done.saved_in}/${rel}`)), ['second\n', 'mine\n', 'a file now\n']);
  const after = statSync(box.at('src/b.py'));
  assert.deepEqual([after.ino, after.mode, after.mtimeMs], [before.ino, before.mode, before.mtimeMs]);
  const again = restoreSnapshot(box.root, 'r1');
  assert.deepEqual([again.overwritten, again.saved_in, again.removed], [undefined, undefined, []]);
});

test('--exact takes away only files made since; older ones and left-out folders stay', (t) => {
  const box = scratch(t, { 'big.csv': 'x'.repeat(5000), ' lead.txt': 'x\n', 'Notes/n.md': 'n\n' });
  box.many('실험'.normalize('NFD'), 20);
  box.put(`${'보고'.normalize('NFD')}/a.md`);
  assert.equal(takeSnapshot(box.root, 'r1', small({ files: 10, fileBytes: 1000 })).ok, true);
  box.put('new/deep/later.txt', 'later\n');
  box.put('big.csv', 'short now\n');
  renameSync(box.at('실험'.normalize('NFD')), box.at('moved'));
  renameSync(box.at('Notes'), box.at('notes'));
  // Where letter case tells two names apart, `notes` is a moved folder like any other.
  const cased = !box.has('Notes');
  const done = restoreSnapshot(box.root, 'r1', { exact: true });
  assert.deepEqual(done.removed, ['new/deep/later.txt']);
  assert.equal(box.read(`${done.saved_in}/new/deep/later.txt`), 'later\n');
  assert.equal(box.has('new'), false, 'the emptied folders go');
  assert.equal(done.kept_older.length, cased ? 22 : 21);
  assert.equal(done.kept_older.includes('notes/n.md'), cased);
  assert.ok(done.kept_older.includes('big.csv'));
  assert.equal(readdirSync(box.at('moved')).length, 20);
  assert.deepEqual(done.left_out.map((dir) => dir.normalize('NFC')), ['실험']);
  assert.equal(box.read('Notes/n.md'), 'n\n');
});

test('bytes come back as they were, also from a snapshot of an older version', (t) => {
  const box = scratch(t, { '.gitattributes': '*.txt text eol=crlf\n', 'w.txt': 'a\r\nb\r\n' });
  takeSnapshot(box.root, 'new');
  rmSync(box.at('.litmuse/snapshots.git/info/attributes'));
  const who = { GIT_AUTHOR_NAME: 'a', GIT_AUTHOR_EMAIL: 'a@b', GIT_COMMITTER_NAME: 'a', GIT_COMMITTER_EMAIL: 'a@b' };
  const old = { env: { ...process.env, ...who, GIT_INDEX_FILE: box.at('.litmuse/snapshots.git/index-t') } };
  box.store(['--work-tree', box.root, 'add', '-f', '.gitattributes', 'w.txt'], old);
  // A nested repository, as older versions recorded it.
  box.store(['update-index', '--add', '--cacheinfo', `160000,${box.store(['rev-parse', 'refs/runs/new'])},sub`], old);
  box.store(['update-ref', 'refs/runs/old', box.store(['commit-tree', box.store(['write-tree'], old), '-m', 'litmuse snapshot old at 1'], old)]);
  box.put('sub', 'a file now\n');
  for (const id of ['old', 'new']) {
    rmSync(box.at('w.txt'));
    restoreSnapshot(box.root, id);
    assert.equal(box.read('w.txt'), 'a\r\nb\r\n', id);
  }
  assert.equal(box.read('sub'), 'a file now\n');
});

test('a repository inside the project is not saved and not touched; a folder with a broken .git is', (t) => {
  const box = scratch(t, { 'inner/a.txt': 'a\n', 'copied/.git': 'gitdir: ../gone\n', 'copied/c.js': 'c\n' });
  execFileSync('git', ['init', '-q', box.at('inner')]);
  takeSnapshot(box.root, 'r1');
  assert.deepEqual(box.names('refs/runs/r1'), ['a.md', 'copied/c.js', 'src/b.py']);
  box.put('inner/b.txt', 'b\n');
  assert.deepEqual(restoreSnapshot(box.root, 'r1', { exact: true }).removed, []);
  assert.ok(box.has('inner/b.txt') && box.has('copied/.git'));
});

test('a restore that stops says where the files it moved are; an old lock does not stop it for good', (t) => {
  const box = scratch(t);
  takeSnapshot(box.root, 'r1');
  const lock = box.at('.litmuse/snapshots.git/index-restore-r1.lock');
  writeFileSync(lock, '');
  assert.throws(() => restoreSnapshot(box.root, 'r1'), /git failed/u);
  const hourAgo = new Date(Date.now() - 3_600_000);
  utimesSync(lock, hourAgo, hourAgo);
  box.put('a.md', 'second\n');
  // Its object is gone, so git can move the file away but not write the saved one.
  const blob = box.store(['rev-parse', 'refs/runs/r1:a.md']);
  rmSync(box.at(`.litmuse/snapshots.git/objects/${blob.slice(0, 2)}/${blob.slice(2)}`), { force: true });
  assert.throws(() => restoreSnapshot(box.root, 'r1'), (e) => {
    const [, dir] = /the files moved so far are in (\S+)$/u.exec(e.message) ?? [];
    return box.read(`${dir}/a.md`) === 'second\n';
  });
});

test('the restore command names the kept files', (t) => {
  const box = scratch(t);
  takeSnapshot(box.root, 'r1');
  box.put('a.md', 'second\n');
  const out = spawnSync(process.execPath, [BIN, 'restore', 'r1'], { cwd: box.root, encoding: 'utf8' });
  assert.equal(out.status, 0, out.stderr);
  assert.match(out.stdout, /kept in \.litmuse\/restored-over\/r1-\d+/u);
  assert.match(out.stdout, /Wrote over: a\.md/u);
});

test('the run may not delete a folder its restore point leaves out', (t) => {
  const box = scratch(t);
  box.many('data/old', 2);
  box.put('media/raw/film.bin');
  const since = Date.now() + 5;
  spawnSync('sleep', ['0.05']);
  box.put('data/old/made/x');
  const judge = (command) => zeroTouchShell(command, { cwd: box.root, root: box.root, env: process.env, since, charter: [], leftOut: ['data/old'], largeIn: ['media/raw'] });
  const stopped = ['rm -rf data/old', 'rm -rf data', 'rm -rf -- data/old/', 'rm -r data/old/*', 'rm -rf da*', 'rm -rf data/{old,x}', 'cd data && rm -rf old', '(cd data; rm -rf old)', 'find data/old -name "*.txt" -delete',
    'find data -exec rm {} +', 'rm -rf media', 'D=data/old; rm -rf $D', 'rm -rf data/old/f*', ...(existsSync(box.at('DATA')) ? ['rm -rf DATA/OLD'] : [])];
  for (const command of stopped) assert.match(judge(command) ?? 'ran', /restore point/u, command);
  for (const command of ['rm -rf src', 'rm data/old/f0.txt', 'rm -rf data/old/made', 'rm -rf media/other', 'ls data/old']) assert.equal(judge(command), null, command);
});
