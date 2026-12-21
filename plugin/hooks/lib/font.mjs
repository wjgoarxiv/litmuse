// The icon font behind the round ends, for a session start. Install and update add it (lib/icon-font.mjs); a session
// start in an install that has none starts a detached copy of that installer, at most once a day, and never waits for it:
// the hook only reads one small file, may read the font folders, and spawns. The staged bundle holds this folder and not
// lib/, so the installer is written out again here; test/round-default.test.mjs keeps the pins, the files and the list
// the same as lib/icon-font.mjs. Nothing here may throw into a hook.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { linkSync, lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';

const MIB = 1024 * 1024;
const DAY = 24 * 3600 * 1000;
const DOWNLOAD_MS = 60_000;
const WORKER = join(dirname(fileURLToPath(import.meta.url)), 'font-worker.mjs');
const FILE_FONT = 'SymbolsNerdFontMono-Regular.ttf';
const FILE_LICENSE = 'SymbolsNerdFontMono-LICENSE.txt';
export const FONT_PINS = Object.freeze({
  release: 'v3.5.1',
  url: 'https://github.com/ryanoasis/nerd-fonts/releases/download/v3.5.1/NerdFontsSymbolsOnly.zip',
  sha256: 'fdca3682534f6f65e1ccb2345b0362ccf67d9b8eca7c8025330946e93e2473bc',
  maxBytes: 8 * MIB,
  files: Object.freeze([
    Object.freeze({ entry: 'SymbolsNerdFontMono-Regular.ttf', name: FILE_FONT, sha256: 'fe471e538392f51910faab985fa8e192a39dd3426125edd15b71b3680df0e749' }),
    Object.freeze({ entry: 'LICENSE', name: FILE_LICENSE, sha256: '84a7a98c82140fb12c37fe42b93805baa16024cb3e5acc599b7ffe612c55d847' }),
  ]),
});

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const lstatOrNull = (path) => {
  try {
    return lstatSync(path);
  } catch {
    return null;
  }
};
const homeOf = (env) => env.HOME || homedir();
const xdgData = (env) => (isAbsolute(env.XDG_DATA_HOME ?? '') ? resolve(env.XDG_DATA_HOME) : null);
const dataDir = (env) => join(xdgData(env) ?? join(homeOf(env), '.local', 'share'), 'litmuse');
// LitMuse never writes under another tool's home.
const foreign = (path) => String(path).split(/[\\/]/).some((part) => part === '.claude' || part === '.codex');

/** The per-user font folder, or null on Windows (Windows Terminal and VS Code draw the ends themselves). */
export function fontFolder({ env = process.env, platform = process.platform } = {}) {
  if (platform === 'win32') return null;
  const home = homeOf(env);
  return platform === 'darwin' ? join(home, 'Library', 'Fonts') : join(xdgData(env) ?? join(home, '.local', 'share'), 'fonts');
}

// Why the folder, or a folder between it and the home, is a link or no folder; null when it is fine or missing.
function folderProblem({ env, platform }) {
  const home = homeOf(env);
  const steps = platform === 'darwin' ? [join(home, 'Library'), join(home, 'Library', 'Fonts')]
    : xdgData(env) ? [xdgData(env), join(xdgData(env), 'fonts')]
      : [join(home, '.local'), join(home, '.local', 'share'), join(home, '.local', 'share', 'fonts')];
  for (const step of steps) {
    const st = lstatOrNull(step);
    if (st && !st.isDirectory()) return `${step} is ${st.isSymbolicLink() ? 'a link' : 'not a folder'}`;
  }
  return null;
}

const FONT = /\.(?:ttf|otf|ttc)$/i;
const ICONS = /nerd[ _-]?font|[ _-]nf[mp]?(?=[ _.-])/i;
const MAX_NAMES = 4000;
const MAX_DEPTH = 3;
function folders({ env, platform }) {
  const home = homeOf(env);
  if (platform === 'darwin') return [join(home, 'Library', 'Fonts'), '/Library/Fonts'];
  return [join(xdgData(env) ?? join(home, '.local', 'share'), 'fonts'), join(home, '.fonts'), '/usr/local/share/fonts', '/usr/share/fonts'];
}

/** An icon font file is installed: file names only, links not followed, an unreadable folder or too many names means no. */
export function fontHere({ env = process.env, platform = process.platform } = {}) {
  const queue = folders({ env, platform }).map((path) => [path, 0]);
  let seen = 0;
  for (const [path, depth] of queue) {
    let entries = [];
    try {
      entries = readdirSync(path, { withFileTypes: true });
    } catch { /* no such folder here */ }
    for (const entry of entries) {
      seen += 1;
      if (seen > MAX_NAMES) return false;
      if (entry.isDirectory()) {
        if (depth < MAX_DEPTH) queue.push([join(path, entry.name), depth + 1]);
      } else if (entry.isFile() && FONT.test(entry.name) && ICONS.test(entry.name)) return true;
    }
  }
  return false;
}

/** Bytes of the named entries of a zip held in memory; a missing name is left out. */
function unzip(zip, names, limit) {
  const out = new Map();
  let end = zip.length - 22;
  while (end >= 0 && zip.readUInt32LE(end) !== 0x06054b50) end -= 1;
  if (end < 0) throw new Error('the archive is not a zip file');
  let at = zip.readUInt32LE(end + 16);
  for (let left = zip.readUInt16LE(end + 10); left > 0; left -= 1) {
    const [nameSize, extraSize, noteSize] = [28, 30, 32].map((offset) => zip.readUInt16LE(at + offset));
    const name = zip.toString('utf8', at + 46, at + 46 + nameSize);
    if (names.includes(name)) {
      const local = zip.readUInt32LE(at + 42);
      const from = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28);
      const data = zip.subarray(from, from + zip.readUInt32LE(at + 20));
      const method = zip.readUInt16LE(at + 10);
      if (method !== 0 && method !== 8) throw new Error(`the archive packs ${name} in a way LitMuse does not read`);
      out.set(name, method === 0 ? Buffer.from(data) : inflateRawSync(data, { maxOutputLength: 4 * limit }));
    }
    at += 46 + nameSize + extraSize + noteSize;
  }
  return out;
}

async function archiveBytes({ env, pins, fetchImpl, timeoutMs }) {
  let bytes;
  const local = env.LITMUSE_ICON_FONT_SOURCE;
  if (local) {
    const st = lstatSync(local);
    if (!st.isFile() || st.size > pins.maxBytes) throw new Error(`${local} is not a regular file of at most 8 MiB`);
    bytes = readFileSync(local);
  } else {
    const res = await fetchImpl(pins.url, { redirect: 'follow', signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) throw new Error(`the download answered HTTP ${res.status}`);
    const chunks = [];
    let size = 0;
    for await (const chunk of res.body) {
      size += chunk.length;
      if (size > pins.maxBytes) throw new Error('the download is larger than 8 MiB');
      chunks.push(chunk);
    }
    bytes = Buffer.concat(chunks);
  }
  if (sha256(bytes) !== pins.sha256) throw new Error('the archive does not match its pinned SHA-256');
  return bytes;
}

const readList = (file) => {
  try {
    const { files } = lstatSync(file).isFile() ? JSON.parse(readFileSync(file, 'utf8')) : {};
    return Array.isArray(files) ? files.filter((f) => typeof f?.path === 'string' && typeof f?.sha256 === 'string') : [];
  } catch {
    return [];
  }
};

// The bytes go to a temporary file in LitMuse's own folder; the hard link that claims the name fails when anything is
// there already (false). On another disk the name is claimed by a create-only write instead.
function claim(target, bytes, data) {
  mkdirSync(data, { recursive: true });
  const staged = join(data, `.icon-font-${process.pid}`);
  try {
    writeFileSync(staged, bytes, { flag: 'wx', mode: 0o644 });
    try {
      linkSync(staged, target);
    } catch (e) {
      if (e.code === 'EEXIST') return false;
      if (e.code !== 'EXDEV') throw e;
      try {
        writeFileSync(target, bytes, { flag: 'wx', mode: 0o644 });
      } catch (w) {
        if (w.code === 'EEXIST') return false;
        throw w;
      }
    }
    return true;
  } finally {
    rmSync(staged, { force: true });
  }
}

/**
 * Adds the icon font when none is here, as lib/icon-font.mjs does: `{status, why?, written}` with status here, added,
 * unsupported or failed. It never throws.
 */
export async function installFont({
  env = process.env, platform = process.platform, pins = FONT_PINS, fetchImpl = globalThis.fetch, timeoutMs = DOWNLOAD_MS,
  hasFont = () => fontHere({ env, platform }),
} = {}) {
  const linked = [];
  try {
    if (hasFont()) return { status: 'here', written: [] };
    const dir = fontFolder({ env, platform });
    if (!dir) return { status: 'unsupported', why: 'LitMuse installs no font on Windows', written: [] };
    const data = dataDir(env);
    if (foreign(dir) || foreign(data)) return { status: 'failed', why: 'LitMuse never writes under another tool\'s home', written: [] };
    const problem = folderProblem({ env, platform });
    if (problem) return { status: 'failed', why: problem, written: [] };
    if (lstatOrNull(join(dir, FILE_FONT))) return { status: 'failed', why: `something else is already at ${join(dir, FILE_FONT)}`, written: [] };
    const entries = unzip(await archiveBytes({ env, pins, fetchImpl, timeoutMs }), pins.files.map((f) => f.entry), pins.maxBytes);
    for (const f of pins.files) {
      const bytes = entries.get(f.entry);
      if (!bytes || sha256(bytes) !== f.sha256) throw new Error(`${f.entry} in the archive does not match its pinned SHA-256`);
    }
    mkdirSync(dir, { recursive: true });
    for (const f of pins.files) {
      const path = join(dir, f.name);
      if (claim(path, entries.get(f.entry), data)) linked.push({ path, sha256: f.sha256 });
      else if (f.name === FILE_FONT) throw new Error(`something else is already at ${path}`);
    }
    const list = join(data, 'icon-font.json');
    const kept = readList(list).filter((f) => !linked.some((l) => l.path === f.path));
    const tmp = join(data, `.icon-font.json.tmp-${process.pid}`);
    try {
      writeFileSync(tmp, `${JSON.stringify({ release: pins.release, files: [...kept, ...linked] }, null, 2)}\n`, { flag: 'wx' });
      renameSync(tmp, list);
    } finally {
      rmSync(tmp, { force: true });
    }
    if (platform !== 'darwin') spawnSync('fc-cache', ['-f', dir], { stdio: 'ignore', timeout: DOWNLOAD_MS });
    return { status: 'added', written: [...linked.map((f) => f.path), list] };
  } catch (e) {
    for (const f of linked) rmSync(f.path, { force: true });
    return { status: 'failed', why: e.name === 'TimeoutError' ? 'the download took longer than 60 seconds' : e.code ? `${e.code}${e.path ? ` ${e.path}` : ''}` : e.message, written: [] };
  }
}

function spawnDetached(worker, env) {
  const child = spawn(process.execPath, [worker], { detached: true, stdio: 'ignore', env, windowsHide: true });
  child.on('error', () => {});
  child.unref();
  return child.pid ?? null;
}

// The record of the last attempt: `{at, pid?}` in LitMuse's data folder. A broken file, or a stamp from the future,
// counts as no record.
const recent = (file, now) => {
  try {
    if (!lstatSync(file).isFile()) return false;
    const { at } = JSON.parse(readFileSync(file, 'utf8'));
    return Number.isFinite(at) && at <= now && now - at < DAY;
  } catch {
    return false;
  }
};

/**
 * A session start with no icon font here starts a detached install, at most once a day. Returns what it did: spawned,
 * throttled, here (a font is installed; the folders are not read again for a day), unsupported (Windows) or unwritable
 * (no record could be kept, so nothing was started). It reads one file and spawns; it waits for nothing.
 */
export function startFontInstall({
  env = process.env, platform = process.platform, now = Date.now(), hasFont = () => fontHere({ env, platform }),
  spawnWorker = spawnDetached, worker = WORKER,
} = {}) {
  if (platform === 'win32') return 'unsupported';
  const data = dataDir(env);
  const file = join(data, 'font-attempt.json');
  if (recent(file, now)) return 'throttled';
  const stamp = (extra = {}) => {
    if (foreign(data) || lstatOrNull(file)?.isSymbolicLink()) throw new Error('no record');
    mkdirSync(data, { recursive: true });
    writeFileSync(file, `${JSON.stringify({ at: now, ...extra })}\n`);
  };
  try {
    stamp();
  } catch {
    return 'unwritable';
  }
  if (hasFont()) return 'here';
  const pid = spawnWorker(worker, env);
  try {
    stamp({ pid });
  } catch { /* the first record already holds the day */ }
  return 'spawned';
}
