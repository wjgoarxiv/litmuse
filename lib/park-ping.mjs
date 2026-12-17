// S16 & H06: park notices and finish notices from the watched card (`litmuse status --card --watch`). Muse does not
// show hook text, so the watched card writes one terminal notification per parked step or finished LIT task/turn. It
// only informs; it approves, denies and runs nothing. Each notice is recorded before the sequence is returned, and a
// record that cannot be written gives no notice, so a retry never notifies twice.
import { lstatSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { paths } from './paths.mjs';
import { readConfig } from './config.mjs';
import { burstOf, fmtDuration } from './stage-card.mjs';

const KEEP = 200;
const LONG_TURN_MS = 3 * 60 * 1000;

const clean = (text) => String(text ?? '').replace(/[\u0000-\u001f\u007f-\u009f]/gu, ' ').replace(/\s+/gu, ' ').trim().slice(0, 120);

export const parkPingMode = (env) => {
  const v = readConfig(env).parkPing;
  return v === 'off' || v === 'osc777' ? v : 'on';
};
export const parkPingOn = (env) => parkPingMode(env) !== 'off';
export const notifyMode = (env) => {
  const v = readConfig(env).notify;
  return v === 'finish' || v === 'finish+sound' ? v : 'off';
};

function recordOnce(file, keys) {
  let seen = [];
  try {
    if (!lstatSync(file).isSymbolicLink()) seen = JSON.parse(readFileSync(file, 'utf8'));
  } catch { seen = []; }
  if (!Array.isArray(seen)) seen = [];
  const fresh = keys.filter((k) => !seen.includes(k));
  if (!fresh.length) return [];
  try {
    mkdirSync(dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    writeFileSync(tmp, JSON.stringify([...seen, ...fresh].slice(-KEEP)));
    renameSync(tmp, file);
  } catch {
    return [];
  }
  return fresh;
}

export function parkPings(card, env = process.env) {
  const parked = Array.isArray(card?.parked) ? card.parked : [];
  const mode = parkPingMode(env);
  if (!parked.length || mode === 'off') return '';
  const items = parked.filter((p) => p && typeof p.id === 'string').map((p) => ({ key: `${card.session}:${p.id}:${p.text}`, text: clean(p.text) }));
  if (!items.length) return '';
  const file = join(dirname(paths(env).config), 'park-pinged.json');
  const fresh = new Set(recordOnce(file, items.map((i) => i.key)));
  return items.filter((i) => fresh.has(i.key)).map(({ text }) => {
    const body = `${text} · type lit approve or lit deny`;
    return mode === 'osc777' ? `\u001b]777;notify;LIT waiting;${body}\u0007` : `\u001b]9;LIT waiting: ${body}\u0007`;
  }).join('');
}

export function finishNotices(card, env = process.env, { now = card?.now ?? Date.now(), working = true } = {}) {
  const mode = notifyMode(env);
  if (mode === 'off' || !card) return '';
  let key = null;
  let message = null;
  const burst = burstOf(card, now);
  if (burst) {
    const detail = card.plan && card.plan.total > 0 && card.plan.done >= card.plan.total
      ? `${card.plan.file} (${card.plan.done}/${card.plan.total})`
      : card.goal?.objective ?? 'done';
    key = `done:${card.session ?? ''}:${detail}:${card.plan?.mtimeMs ?? card.goal?.mtimeMs ?? ''}`;
    message = `LIT complete · ${clean(detail)}`;
  } else if (card.active && !working && Number.isFinite(card.activeMs) && card.activeMs >= LONG_TURN_MS) {
    const title = clean(card.route ?? 'lit');
    key = `turn:${card.session ?? ''}:${card.updated ?? 0}`;
    message = `LIT turn finished · ${title} · ${fmtDuration(card.activeMs)}`;
  }
  if (!key || !message) return '';
  const file = join(dirname(paths(env).config), 'finish-notified.json');
  if (!recordOnce(file, [key]).length) return '';
  return `\u001b]9;${message}\u0007${mode === 'finish+sound' ? '\u0007' : ''}`;
}
