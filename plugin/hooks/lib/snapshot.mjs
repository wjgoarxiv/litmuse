import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, rmdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

// The zero-touch start-work snapshot: at run start the project's files are recorded in a private bare git store,
// `.litmuse/snapshots.git`, as the commit `refs/runs/<run id>`, through a private index, so the project's own git (its
// index, refs and hooks) is never touched. `add -A --force` takes ignored files too (plans, handoffs, evidence). Left
// out: `.git`, `.litmuse`, `node_modules`, `.env*`, `*.pem`, `*.key`, `id_*`, any file over 5 MB and any folder that is
// a git repository of its own.
//
// A project over 500 MB or 50,000 files is recorded without its largest folders. Their names stand in the commit message
// and the run record, and the commit is `refs/partial/<run id>`, where an older LitMuse, which would take those folders
// for new files, finds nothing. The last five runs are kept, of both kinds together.
//
// A restore deletes nothing. A file it replaces, or with `--exact` takes away, is first moved to
// `.litmuse/restored-over/<run id>-<time>/` under its own name.

export const SNAPSHOT_STORE = join('.litmuse', 'snapshots.git');
export const SNAPSHOT_LIMITS = Object.freeze({ fileBytes: 5 * 1024 * 1024, totalBytes: 500 * 1024 * 1024, files: 50_000, keep: 5, timeoutMs: 60_000 });
const RESTORE_MS = 10 * SNAPSHOT_LIMITS.timeoutMs;
const SKIPPED_DIRS = new Set(['.git', '.litmuse', 'node_modules']);
const SECRET_NAME = /^\.env|\.pem$|\.key$|^id_/u;
const EXCLUDES = [':(exclude,glob).litmuse/**', ':(exclude,glob)**/node_modules/**', ':(exclude,glob)**/.env*', ':(exclude,glob)**/*.pem', ':(exclude,glob)**/*.key', ':(exclude,glob)**/id_*'];
const RUN_ID = /^[A-Za-z0-9._-]{1,80}$/u;
const STATE_GITIGNORE = '# Created by LitMuse: local session state, not for commits.\n*\n';
// Past this many names the folder that holds them is left out instead.
const MAX_NAMES = 1000;
const TOO_SLOW = `the snapshot took longer than ${SNAPSHOT_LIMITS.timeoutMs / 1000} s`;

export class SnapshotError extends Error {}

const parentOf = (rel) => rel.split('/').slice(0, -1).join('/');
const sumOf = (files) => files.reduce((sum, { size }) => sum + size, 0);

// A repository git would open. A `.git` that leads nowhere (a copied submodule) leaves an ordinary folder.
function isRepository(dir) {
  const dot = join(dir, '.git');
  const st = lstatSync(dot, { throwIfNoEntry: false });
  if (!st) return false;
  const link = st.isFile() ? /^gitdir:[ \t]*(.+?)[ \t\r]*$/mu.exec(readFileSync(dot, 'utf8')) : null;
  if (st.isFile() && !link) return false;
  const store = link ? resolve(dir, link[1]) : dot;
  return existsSync(join(store, 'HEAD')) && (existsSync(join(store, 'objects')) || existsSync(join(store, 'commondir')));
}

// What the snapshot policy covers: `files` and the `large` ones over the size limit, with sizes, the nested `repos`, and
// per folder the count and bytes of the files in and below it. Links are not followed, folders in `skip` not entered.
function projectFiles(root, { fileBytes, deadline = Infinity, skip = [] }) {
  const found = { files: [], large: [], repos: [], folders: new Map() };
  const walk = (dir, rel) => {
    if (Date.now() > deadline) throw new SnapshotError(TOO_SLOW);
    const folder = { rel, count: 0, bytes: 0, inner: [] };
    found.folders.set(rel, folder);
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      const name = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (SKIPPED_DIRS.has(entry.name) || skip.includes(name)) continue;
        if (isRepository(path)) {
          found.repos.push(name);
          continue;
        }
        const inner = walk(path, name);
        folder.inner.push(inner);
        folder.count += inner.count;
        folder.bytes += inner.bytes;
      } else if (entry.name !== '.git' && !SECRET_NAME.test(entry.name)) {
        const size = entry.isFile() ? lstatSync(path).size : 0;
        if (size > fileBytes) {
          // Never saved, so not counted.
          found.large.push({ rel: name, size });
          continue;
        }
        found.files.push({ rel: name, size });
        folder.count += 1;
        folder.bytes += size;
      }
    }
    return folder;
  };
  walk(root, '');
  return found;
}

// The folders to leave out so that at least `count` files and `bytes` bytes go: the heaviest whole, one after the other,
// until a single folder is enough for the rest; only that one is looked into for something smaller.
function heaviest(folder, count, bytes, limits) {
  if (count <= 0 && bytes <= 0) return [];
  const weight = (dir) => Math.max(dir.count / limits.files, dir.bytes / limits.totalBytes);
  const inner = [...folder.inner].sort((a, b) => weight(b) - weight(a));
  const out = [];
  while (inner.length) {
    const enough = inner.findLast((dir) => dir.count >= count && dir.bytes >= bytes);
    const names = enough ? heaviest(enough, count, bytes, limits) : [inner[0].rel];
    out.push(...names);
    if (out.length > MAX_NAMES) break;
    if (enough) return out;
    const gone = inner.shift();
    count -= gone.count;
    bytes -= gone.bytes;
    if (count <= 0 && bytes <= 0) return out;
  }
  // Its own files are too much, or it holds too many folders to name.
  return [folder.rel];
}

const underAny = (dirs) => {
  const named = new Set(dirs);
  return (rel) => {
    for (let dir = parentOf(rel); dir; dir = parentOf(dir)) if (named.has(dir)) return true;
    return false;
  };
};

// Makes `dir` inside `.litmuse`. Real folders only: one that is a link would send the files somewhere else.
function makeStateDir(root, dir) {
  const state = join(root, '.litmuse');
  let here = root;
  for (const part of relative(root, dir).split(sep)) {
    here = join(here, part);
    const st = lstatSync(here, { throwIfNoEntry: false });
    if (st && (st.isSymbolicLink() || !st.isDirectory())) return false;
    if (!st) mkdirSync(here, { recursive: true });
  }
  try {
    writeFileSync(join(state, '.gitignore'), STATE_GITIGNORE, { flag: 'wx' });
  } catch { /* an existing ignore file stays as it is */ }
  return true;
}
const LINKED_STATE = 'the state folder is a symlink or not a folder';

// `init` takes the store as its argument; every other call names the store and the project as work tree. Only the line end
// git adds is cut from an answer: a file name may begin or end with a space.
const gitRunner = (root, store, index, deadline) => (args, input) => {
  const left = deadline - Date.now();
  if (left <= 0) throw new SnapshotError(TOO_SLOW);
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));
  const scope = args[0] === 'init' ? [] : ['--git-dir', store, '--work-tree', root];
  return execFileSync('git', [...scope, '-c', 'core.autocrlf=false', '-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=/dev/null', ...args], {
    cwd: root,
    encoding: 'utf8',
    input,
    timeout: left,
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...env, GIT_INDEX_FILE: index, GIT_AUTHOR_NAME: 'LitMuse', GIT_AUTHOR_EMAIL: 'snapshot@litmuse.invalid', GIT_COMMITTER_NAME: 'LitMuse', GIT_COMMITTER_EMAIL: 'snapshot@litmuse.invalid' },
  }).replace(/\n+$/u, '');
};

function failure(error) {
  if (error?.code === 'ENOENT' && error?.syscall?.startsWith('spawn')) return 'git is not installed';
  if (error?.code === 'ETIMEDOUT' || error?.signal === 'SIGTERM') return TOO_SLOW;
  return error instanceof SnapshotError ? error.message : `git failed: ${String(error?.stderr || error?.message || error).trim().split(/\r?\n/u)[0].slice(0, 160)}`;
}

// The store's own attributes win over the project's `.gitattributes`, so files go in and come back byte for byte. A
// snapshot from before that went in through the project's filters and has to come back through them.
function useRawBytes(store, raw) {
  const file = join(store, 'info', 'attributes');
  mkdirSync(dirname(file), { recursive: true });
  if (raw) writeFileSync(file, '* -text -filter -ident -working-tree-encoding\n');
  else rmSync(file, { force: true });
}

// The lock of a git that was stopped: older than any call here may run, so nobody holds it.
function dropStaleLock(index) {
  const st = lstatSync(`${index}.lock`, { throwIfNoEntry: false });
  if (st && Date.now() - st.mtimeMs > RESTORE_MS) rmSync(`${index}.lock`, { force: true });
}

// Keeps the newest `keep` run refs of both kinds (by the time in their message) and drops the rest.
// A snapshot with a time after the new one (`now`) was taken while the clock ran ahead. Such ones do not count toward the
// limit of the others: the new one would go at once.
function pruneRuns(git, keep, now) {
  const listed = git(['for-each-ref', '--format=%(refname) %(contents:subject)', 'refs/runs/', 'refs/partial/']).split('\n').filter(Boolean);
  const runs = listed.map((line) => {
    const [ref, ...subject] = line.split(' ');
    return { ref, at: Number(/at (\d+)/u.exec(subject.join(' '))?.[1] ?? 0) };
  }).sort((a, b) => b.at - a.at);
  const ahead = runs.filter(({ at }) => at > now);
  const old = [...ahead.slice(keep), ...runs.slice(ahead.length + keep)];
  for (const { ref } of old) git(['update-ref', '-d', ref]);
}

// The commit message: a line with the run and the time, then what was left out as JSON. In ASCII, because git may give a
// message back in another Unicode form than the names on disk have.
const messageFor = (runId, at, about) => `litmuse snapshot ${runId} at ${at}\n\n${JSON.stringify(about).replace(/[^\x20-\x7e]/gu, (ch) => [...Array(ch.length).keys()].map((i) => `\\u${ch.charCodeAt(i).toString(16).padStart(4, '0')}`).join(''))}\n`;
function readMessage(git, ref) {
  const [subject, , ...body] = git(['show', '-s', '--format=%B', ref]).split('\n');
  const about = body[0] ? JSON.parse(body[0]) : {};
  return { leftOut: about.left_out ?? [], large: about.large ?? [], raw: about.raw === true, at: Number(/ at (\d+)$/u.exec(subject)?.[1] ?? 0) };
}

/**
 * Records `root` for the run. Returns `{ ok, ref, files, bytes, left_out, large_in }` or `{ ok: false, reason }`; never
 * throws. `left_out` are the folders left out for the limits, `large_in` the folders of files over 5 MB when the project
 * fits the limits only without those files.
 */
export function takeSnapshot(root, runId, limits = SNAPSHOT_LIMITS) {
  if (!RUN_ID.test(String(runId))) return { ok: false, reason: 'invalid run id' };
  const deadline = Date.now() + limits.timeoutMs;
  const store = join(root, SNAPSHOT_STORE);
  const index = join(store, `index-${runId}`);
  try {
    const listed = projectFiles(root, { ...limits, deadline });
    const all = listed.folders.get('');
    const leftOut = heaviest(all, all.count - limits.files, all.bytes - limits.totalBytes, limits).sort();
    if (leftOut.includes('')) return { ok: false, reason: `the files directly in the project folder are over ${limits.totalBytes / 1024 / 1024} MB or ${limits.files} files` };
    if (!makeStateDir(root, store)) return { ok: false, reason: LINKED_STATE };
    const git = gitRunner(root, store, index, deadline);
    if (!existsSync(join(store, 'HEAD'))) git(['init', '--bare', '-q', store]);
    useRawBytes(store, true);
    dropStaleLock(index);
    const outside = underAny(leftOut);
    const large = listed.large.filter(({ rel }) => !outside(rel));
    const names = [...leftOut, ...listed.repos.filter((rel) => !outside(rel)), ...large.map(({ rel }) => rel)];
    // On stdin: thousands of names do not fit a command line.
    git(['add', '-A', '--force', '--pathspec-from-file=-', '--pathspec-file-nul'], ['.', ...EXCLUDES, ...names.map((rel) => `:(exclude,literal)${rel}`)].join('\0'));
    const tree = git(['write-tree']);
    const at = Date.now();
    const commit = git(['commit-tree', tree, '-F', '-'], messageFor(runId, at, { left_out: leftOut, large: large.map(({ rel }) => rel), raw: true }));
    // One id has one snapshot, whichever kind the last one was.
    const refs = [`refs/runs/${runId}`, `refs/partial/${runId}`];
    const [ref, other] = leftOut.length ? refs.reverse() : refs;
    git(['update-ref', ref, commit]);
    git(['update-ref', '-d', other]);
    pruneRuns(git, limits.keep, at);
    const kept = listed.files.filter(({ rel }) => !outside(rel));
    const bytes = sumOf(kept);
    const largeIn = bytes + sumOf(large) > limits.totalBytes ? [...new Set(large.map(({ rel }) => parentOf(rel)))].sort().slice(0, MAX_NAMES) : [];
    return { ok: true, ref, commit, files: kept.length, bytes, left_out: leftOut, large_in: largeIn, taken_at: new Date(at).toISOString() };
  } catch (error) {
    return { ok: false, reason: failure(error) };
  } finally {
    rmSync(index, { force: true });
  }
}

const statAt = (root, rel) => lstatSync(join(root, rel), { throwIfNoEntry: false });

// What stands where a saved file belongs: the file itself, or the first thing on the way there that is no folder.
function standsAt(root, rel) {
  const parts = rel.split('/');
  for (let depth = 1; depth <= parts.length; depth += 1) {
    const here = parts.slice(0, depth).join('/');
    const st = statAt(root, here);
    if (!st) return null;
    if (depth === parts.length || !st.isDirectory()) return here;
  }
  return null;
}

// Loads the snapshot into the private index and returns the names of its files. A nested repository (mode 160000, in older
// snapshots) is dropped: it stays as it is, whatever stands there now.
function readIndex(git, ref) {
  git(['read-tree', ref]);
  const files = [];
  const nested = [];
  for (const line of git(['ls-files', '-s', '-z']).split('\0').filter(Boolean)) (line.startsWith('160000 ') ? nested : files).push(line.slice(line.indexOf('\t') + 1));
  if (nested.length) git(['update-index', '-z', '--index-info'], nested.map((rel) => `0 ${'0'.repeat(40)}\t${rel}\0`).join(''));
  // Compares with the disk, so an unchanged file is not written again and keeps its mode and dates. Exit 1: some differ.
  try {
    git(['update-index', '-q', '--refresh']);
  } catch (error) {
    if (error?.status !== 1) throw error;
  }
  return files;
}

// The files made since the snapshot, and the `older` ones it does not hold: too large for it then, or moved here since. A
// name counts as held in either Unicode form, and in another letter case when it is the same file.
function filesSince(root, names, about) {
  const same = (st) => `${st.dev}:${st.ino}`;
  const held = new Set(names.map((rel) => rel.normalize('NFC')));
  const heldFiles = new Set(names.map((rel) => statAt(root, rel)).filter(Boolean).map(same));
  const made = [];
  const older = [];
  for (const { rel } of projectFiles(root, { fileBytes: SNAPSHOT_LIMITS.fileBytes, skip: about.leftOut }).files) {
    const st = statAt(root, rel);
    if (!st || held.has(rel.normalize('NFC')) || heldFiles.has(same(st))) continue;
    (about.large.includes(rel) || st.birthtimeMs < about.at ? older : made).push(rel);
  }
  return { made, older };
}

/**
 * Writes the files of a run's snapshot back into `root` where they differ; `exact` also takes away the files made since.
 * Both are moved to the folder `saved_in` first and named in `overwritten` and `removed`. A file the snapshot does not hold
 * though it is older stays and is named in `kept_older`. Throws SnapshotError.
 */
export function restoreSnapshot(root, runId, { exact = false } = {}) {
  if (!RUN_ID.test(String(runId))) throw new SnapshotError('invalid run id');
  const store = join(root, SNAPSHOT_STORE);
  if (!existsSync(join(store, 'HEAD'))) throw new SnapshotError(`no snapshot store in ${root}`);
  const index = join(store, `index-restore-${runId}`);
  const git = gitRunner(root, store, index, Date.now() + RESTORE_MS);
  const savedIn = `.litmuse/restored-over/${runId}-${Date.now()}`;
  let moved = false;
  // A rename, so bytes, mode and dates stay as they are.
  const moveAway = (rel) => {
    if (!makeStateDir(root, join(root, savedIn))) throw new SnapshotError(LINKED_STATE);
    const to = join(root, savedIn, rel);
    mkdirSync(dirname(to), { recursive: true });
    renameSync(join(root, rel), to);
    moved = true;
  };
  try {
    const refs = git(['for-each-ref', '--format=%(refname)', `refs/runs/${runId}`, `refs/partial/${runId}`]).split('\n');
    const ref = refs.find((name) => name === `refs/runs/${runId}` || name === `refs/partial/${runId}`);
    if (!ref) throw new SnapshotError(`no snapshot for ${runId}; the last ${SNAPSHOT_LIMITS.keep} runs are kept`);
    const about = readMessage(git, ref);
    useRawBytes(store, about.raw);
    dropStaleLock(index);
    const names = readIndex(git, ref);
    const overwritten = [];
    for (const rel of git(['diff-files', '--name-only', '-z']).split('\0').filter(Boolean)) {
      const there = standsAt(root, rel);
      if (!there) continue;
      moveAway(there);
      overwritten.push(there);
    }
    // Without `-f`: a file that appeared in this moment is somebody's work, so git stops and says so.
    git(['checkout-index', '-a']);
    const { made, older } = exact ? filesSince(root, names, about) : { made: [], older: [] };
    for (const rel of made) moveAway(rel);
    for (const rel of made) {
      for (let dir = parentOf(rel); dir; dir = parentOf(dir)) {
        try { rmdirSync(join(root, dir)); } catch { break; }
      }
    }
    const result = { ok: true, run_id: runId, restored: names.length, removed: made };
    if (overwritten.length) result.overwritten = overwritten;
    if (moved) result.saved_in = savedIn;
    if (older.length) result.kept_older = older;
    if (about.leftOut.length) result.left_out = about.leftOut;
    return result;
  } catch (error) {
    throw new SnapshotError(moved ? `${failure(error)}; the files moved so far are in ${savedIn}` : failure(error));
  } finally {
    rmSync(index, { force: true });
  }
}
