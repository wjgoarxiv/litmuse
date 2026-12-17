// How full a Muse session's context is, and what the host itself wrote about it, read from Muse's own session log and
// model catalog. Hook payloads carry no usage, so the card, the auto handoff (M03) and the context-pressure notice (M06)
// all read it here. Anything missing or unreadable is null; nothing here throws.
import { closeSync, constants, existsSync, fstatSync, lstatSync, openSync, readFileSync, readSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

export const TAIL_BYTES = 256 * 1024;
const dataHome = (env) => env.XDG_DATA_HOME || join(env.HOME || homedir(), '.local', 'share');
const paths = (env) => ({ museCatalogDir: join(dataHome(env), 'muse', 'model-catalog') });

export // The parsed lines at the end of a JSON-lines file; a link, a missing file or a cut line reads as nothing.
function tailLines(path, bytes) {
  let fd;
  try {
    if (!lstatSync(path).isFile()) return [];
    fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
    const { size } = fstatSync(fd);
    const buffer = Buffer.alloc(Math.min(size, bytes));
    readSync(fd, buffer, 0, buffer.length, size - buffer.length);
    return buffer.toString('utf8').split('\n').flatMap((line) => {
      try {
        const parsed = JSON.parse(line);
        return parsed && typeof parsed === 'object' ? [parsed] : [];
      } catch {
        return [];
      }
    });
  } catch {
    return [];
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

// Muse files a session under the day its id was made; the id's first 48 bits are that time.
export function sessionLog(session, env) {
  const hex = /^([0-9a-f]{8})-([0-9a-f]{4})-7/i.exec(session ?? '');
  if (!hex) return null;
  const made = Number.parseInt(hex[1] + hex[2], 16);
  const store = env.LITMUSE_SESSION_STORE || join(dataHome(env), 'muse', 'sessions');
  for (const days of [0, -1, 1]) {
    const day = new Date(made + days * 86_400_000).toISOString().slice(0, 10).split('-');
    const path = join(store, ...day, session, 'session.jsonl');
    if (existsSync(path)) return path;
  }
  return null;
}

// The session log does not name its model, so the window is known only when every listed chat model has the same one.
export function contextWindow(env) {
  try {
    const dir = paths(env).museCatalogDir;
    const rows = readdirSync(dir).filter((file) => file.endsWith('.json')).flatMap((file) => JSON.parse(readFileSync(join(dir, file), 'utf8')).rows ?? []);
    const sizes = new Set(rows.filter((row) => row.visibility === 'visible' && row.context_limit).map((row) => row.context_limit));
    return sizes.size === 1 ? [...sizes][0] : null;
  } catch {
    return null;
  }
}

// How full the context is: Muse's own estimate of the prompt of its last model call. The call's raw counters are not
// used, because providers differ on whether cached tokens are inside them.
export function contextNow(lines, env) {
  const used = lines.findLast((line) => line.payload?.kind === 'run' && line.payload.event?.kind === 'model_completed')?.payload.event.estimated_prompt_tokens;
  if (!Number.isInteger(used) || used <= 0) return null;
  const limit = contextWindow(env);
  return { used, percent: limit ? Math.min(100, Math.round((used / limit) * 100)) : null };
}

const nonNegInt = (v) => (Number.isInteger(v) && v > 0 ? v : 0);
const usableCount = (v) => Number.isInteger(v) && v >= 0;
const plainField = (value, max) => {
  if (typeof value !== 'string') return null;
  const clean = value.replace(/[\u0000-\u001f\u007f-\u009f]/gu, ' ').replace(/\s+/gu, ' ').trim();
  return clean ? clean.slice(0, max) : null;
};
const firstUsable = (...values) => {
  for (const value of values) if (usableCount(value)) return value;
  return null;
};
const isUserLine = (line) => line?.payload?.kind === 'user' || line?.role === 'user' || line?.payload?.role === 'user' || line?.payload?.event?.kind === 'turn_started';
const userText = (line) => {
  const raw = line?.payload?.content ?? line?.payload?.text ?? line?.payload?.prompt ?? line?.content ?? line?.text;
  if (typeof raw !== 'string') return null;
  const clean = raw.replace(/[\u0000-\u001f\u007f-\u009f]/gu, ' ').replace(/\s+/gu, ' ').trim();
  if (!clean) return null;
  return clean.length > 60 ? `${clean.slice(0, 59)}…` : clean;
};

// H01 weaker form: model (and effort) and the last user prompt from Muse's session log. Anything absent stays null.
export function sessionMeta(lines) {
  let model = null;
  let effort = null;
  let lastPrompt = null;
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    const line = lines[i];
    if (!model) {
      const ev = line?.payload?.kind === 'run' ? line.payload.event : null;
      const m = ev?.model ?? line?.payload?.model ?? line?.model;
      if (typeof m === 'string' && m.trim()) {
        model = plainField(m, 64);
        const e = ev?.effort ?? ev?.reasoning_effort ?? line?.payload?.effort;
        effort = plainField(e, 24);
      }
    }
    if (!lastPrompt && isUserLine(line)) {
      lastPrompt = userText(line);
    }
    if (model && lastPrompt) break;
  }
  return { model, effort, lastPrompt };
}

// H03 turn weight and cache rate: summed over model_completed events since the last user prompt.
// Never reports a cache percent when the host gave no cache fields or when cache inclusion is unknown.
export function turnUsage(lines) {
  let start = 0;
  for (let i = lines.length - 1; i >= 0; i -= 1) {
    if (isUserLine(lines[i])) {
      start = i + 1;
      break;
    }
  }
  let added = 0;
  let read = 0;
  let total = 0;
  let hasCache = false;
  let ambiguousCache = false;
  for (let i = start; i < lines.length; i += 1) {
    const ev = lines[i]?.payload?.kind === 'run' && lines[i].payload.event?.kind === 'model_completed' ? lines[i].payload.event : null;
    if (!ev) continue;
    const u = ev.usage && typeof ev.usage === 'object' ? ev.usage : ev;
    const input = nonNegInt(u.input_tokens ?? u.prompt_tokens);
    const createdValue = firstUsable(u.cache_creation_input_tokens, u.cacheWrite);
    const cachedValue = firstUsable(u.cache_read_input_tokens, u.cached_input_tokens, u.cacheRead);
    const created = createdValue ?? 0;
    const cached = cachedValue ?? 0;
    if (ev.usage_includes_cache === 'unknown' || u.input_includes_cache === 'unknown') ambiguousCache = true;
    if (createdValue !== null || cachedValue !== null) hasCache = true;
    const reqTotal = u.input_includes_cache === true ? input + created : input + created + cached;
    const reqAdded = u.input_includes_cache === true ? Math.max(0, input - cached) + created : input + created;
    if (reqTotal <= 0) continue;
    added += reqAdded;
    read += cached;
    total += reqTotal;
  }
  if (total <= 0) return null;
  return {
    added,
    read: hasCache && !ambiguousCache ? read : 0,
    total,
    cachePercent: hasCache && !ambiguousCache ? Math.round((read / total) * 100) : null,
  };
}

/** The session's context use from its log: { used, percent } (percent null when the window is unknown), or null. */
export function contextUsage(session, env = process.env) {
  try {
    const log = sessionLog(session, env);
    return log ? contextNow(tailLines(log, TAIL_BYTES), env) : null;
  } catch {
    return null;
  }
}

// A record the host wrote about the context itself (a failed model call over the context length). Text the user or the
// model wrote (messages, tool results) never counts, even when it says the same words (M06 must-never).
const LIMIT_TEXT = /context(?:[ _-]?(?:length|window|limit))|too many tokens|prompt is too long|maximum context/iu;
export function hostContextEvent(session, env = process.env) {
  try {
    const log = sessionLog(session, env);
    if (!log) return null;
    const lines = tailLines(log, 64 * 1024).slice(-200);
    const hit = lines.findLast((line) => line.payload?.kind === 'run' && /fail|error|compact/iu.test(String(line.payload.event?.kind ?? ''))
      && (/compact/iu.test(String(line.payload.event?.kind)) || LIMIT_TEXT.test(JSON.stringify(line.payload.event).slice(0, 4000))));
    if (!hit) return null;
    return { kind: /compact/iu.test(String(hit.payload.event.kind)) ? 'compaction' : 'limit', at: String(hit.ts ?? hit.payload.event.at ?? lines.indexOf(hit)) };
  } catch {
    return null;
  }
}
