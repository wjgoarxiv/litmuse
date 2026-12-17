// C05 invite: who invited you to LitMuse, kept on this machine only ($XDG_DATA_HOME/litmuse/invite.json). It is an
// honour system and cosmetic: the card takes its club look while `club` is on. Nothing is sent anywhere. The first
// inviter is kept; the file is written through a temp file and a rename, and a linked folder or file is refused.
import { lstatSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join, resolve } from 'node:path';

export const INVITE_PROMPT = /^\s*\/?(?:litmuse:)?lit\s+invite\s+@?(\S+)\s*$/iu;
const GITHUB_ID = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/u;

const home = (env) => join(isAbsolute(env.XDG_DATA_HOME ?? '') ? resolve(env.XDG_DATA_HOME) : join(env.HOME || homedir(), '.local', 'share'), 'litmuse');
const kind = (p) => {
  try { const st = lstatSync(p); return st.isSymbolicLink() ? 'link' : st.isDirectory() ? 'dir' : st.isFile() ? 'file' : 'other'; } catch { return 'none'; }
};

export function readInvite(env = process.env) {
  const file = join(home(env), 'invite.json');
  if (kind(home(env)) !== 'dir' || kind(file) !== 'file') return null;
  try {
    const rec = JSON.parse(readFileSync(file, 'utf8'));
    return GITHUB_ID.test(rec?.inviter ?? '') ? rec : null;
  } catch {
    return null;
  }
}

const readClub = (env) => {
  const file = join(home(env), 'config.json');
  if (kind(file) !== 'file') return 'on';
  try { return JSON.parse(readFileSync(file, 'utf8')).club === 'off' ? 'off' : 'on'; } catch { return 'on'; }
};

/** True when the card should take its club look: an inviter is recorded and `club` is not off. */
export const clubOn = (env = process.env) => readClub(env) === 'on' && readInvite(env) !== null;

/** Records `id` as the inviter; returns { status: recorded|same|kept|invalid|failed, inviter, reason? }. */
export function recordInvite(raw, env = process.env, now = new Date()) {
  const id = String(raw ?? '').trim().replace(/^@/u, '');
  if (!GITHUB_ID.test(id)) return { status: 'invalid', inviter: null, reason: 'a GitHub id is letters, digits and single hyphens, up to 39 characters' };
  const dir = home(env);
  const dirKind = kind(dir);
  if (dirKind !== 'dir' && dirKind !== 'none') return { status: 'failed', inviter: null, reason: `${dir} is not a real folder` };
  const file = join(dir, 'invite.json');
  if (!['file', 'none'].includes(kind(file))) return { status: 'failed', inviter: null, reason: `${file} is not a regular file` };
  const prev = readInvite(env);
  if (prev) return { status: prev.inviter.toLowerCase() === id.toLowerCase() ? 'same' : 'kept', inviter: prev.inviter };
  const tmp = join(dir, `.invite.json.tmp-${process.pid}`);
  try {
    mkdirSync(dir, { recursive: true });
    if (kind(dir) !== 'dir') return { status: 'failed', inviter: null, reason: `${dir} is not a real folder` };
    writeFileSync(tmp, `${JSON.stringify({ inviter: id, recordedAt: now.toISOString() })}\n`, { flag: 'wx' });
    renameSync(tmp, file);
  } catch (e) {
    return { status: 'failed', inviter: null, reason: e.message };
  } finally {
    rmSync(tmp, { force: true });
  }
  return { status: 'recorded', inviter: id };
}

/** The lines a result prints. */
export function inviteLines(result) {
  if (result.status === 'invalid' || result.status === 'failed') return [`INVITE: ${result.status} (${result.reason})`];
  const line = `INVITE: ${result.status} ${result.inviter}`;
  const note = result.status === 'kept' ? 'The first inviter stays; nothing was changed.' : 'Kept on this machine only; nothing was sent. The status card takes its club look (turn it off: litmuse config club off).';
  return [line, note];
}
