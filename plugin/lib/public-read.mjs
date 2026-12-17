// Public source reader (C11): fetch one public https page and say plainly whether its text is the source. Built on the
// same guarded fetch as lit-hijack: https only, no private or local hosts, every redirect hop checked and pinned, the
// body capped. It sends no cookie and no credential. A login wall, a bot challenge or an error body is a STOP verdict,
// never passed off as content. `litmuse public-read` prints it; litresearch reads public sources through it.
import { lookup as dnsLookup } from 'node:dns/promises';
import { request as httpsRequest } from 'node:https';
import { readCapped } from './capped-fetch.mjs';
import { checkHop, pinnedSend } from './pinned-fetch.mjs';

export const READ_STATUSES = Object.freeze(['strong', 'auth-required', 'not-found', 'rate-limited', 'blocked', 'fetch-error', 'invalid-input']);
const LIMIT = 4 * 1024 * 1024;
const HOPS = 5;
const CHALLENGE = /cf-challenge|challenge-platform|cf-turnstile|<title>\s*just a moment|attention required|g-recaptcha|h-captcha|hcaptcha\.com|are you a robot|verify you are human|ddos-guard|px-captcha/iu;
const LOGIN = /<input[^>]+type\s*=\s*["']?password|<title>[^<]*(?:sign in|log in|login)[^<]*<\/title>/iu;

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/giu, (m, e) => {
  if (e[0] === '#') {
    const code = e[1].toLowerCase() === 'x' ? Number.parseInt(e.slice(2), 16) : Number(e.slice(1));
    return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : m;
  }
  return ENTITIES[e.toLowerCase()] ?? m;
});

/** `{ title, text }` from an HTML page: scripts, styles and tags removed, block ends kept as line breaks. */
export function htmlText(html) {
  const title = /<title[^>]*>([^<]*)<\/title>/iu.exec(html)?.[1];
  const body = html
    .replace(/<(script|style|noscript|template|svg)\b[^>]*>[\s\S]*?<\/\1>/giu, ' ')
    .replace(/<!--[\s\S]*?-->/gu, ' ')
    .replace(/<(?:br|\/p|\/div|\/li|\/h[1-6]|\/tr|\/section|\/article)\b[^>]*>/giu, '\n')
    .replace(/<[^>]+>/gu, ' ');
  const text = decode(body).split('\n').map((l) => l.replace(/[ \t\r\f\v]+/gu, ' ').trim()).filter(Boolean).join('\n');
  return { title: title ? decode(title).replace(/\s+/gu, ' ').trim() : null, text };
}

const stop = (status, reason, extra = {}) => ({ pass: false, status, reason, ...extra });

/** Reads one public URL; returns `{ pass, status, reason?, url, title?, text?, attempts }`. Never throws. */
export async function publicRead(input, { fetchImpl = null, request = httpsRequest, lookup = fetchImpl ? null : dnsLookup } = {}) {
  const raw = String(input ?? '').trim();
  if (!raw) return stop('invalid-input', 'requires a URL or query');
  if (!/^[a-z][a-z0-9+.-]*:\/\//iu.test(raw)) return stop('invalid-input', 'a search query needs a search tool; public-read reads one public https URL', { url: null });
  const attempts = [];
  const send = fetchImpl ? (href, init) => fetchImpl(href, init) : pinnedSend(request);
  let hop;
  try {
    hop = await checkHop(raw, lookup, 'public-read fetches https only');
  } catch (e) {
    return stop('invalid-input', e.message, { url: raw, attempts });
  }
  try {
    const signal = AbortSignal.timeout(30_000);
    for (let count = 0; count <= HOPS; count += 1) {
      const current = hop.href;
      const response = await send(current, { headers: { 'user-agent': 'litmuse-public-read/1', accept: 'text/html,text/plain;q=0.9,*/*;q=0.1' }, redirect: 'manual', credentials: 'omit', signal }, hop);
      attempts.push({ url: current, status: response.status });
      const location = response.status >= 300 && response.status < 400 ? response.headers.get('location') : null;
      if (location) {
        await response.body?.cancel?.();
        hop = await checkHop(new URL(location, current).href, lookup, 'public-read fetches https only');
        continue;
      }
      const type = response.headers.get('content-type') ?? '';
      const body = (await readCapped(response, LIMIT, current)).toString('utf8');
      const challenged = CHALLENGE.test(body) || response.headers.has('cf-mitigated');
      if (response.status === 401 || response.status === 407) return stop('auth-required', `HTTP ${response.status}`, { url: current, attempts });
      if (challenged && (response.status === 403 || response.status === 503 || response.ok)) return stop('blocked', 'challenge-detected', { url: current, attempts });
      if (response.status === 403) return stop('auth-required', 'HTTP 403', { url: current, attempts });
      if (response.status === 404 || response.status === 410) return stop('not-found', `HTTP ${response.status}`, { url: current, attempts });
      if (response.status === 429) return stop('rate-limited', 'HTTP 429', { url: current, attempts });
      if (!response.ok) return stop('fetch-error', `HTTP ${response.status}`, { url: current, attempts });
      if (/problem\+json/iu.test(type)) return stop('fetch-error', 'problem JSON', { url: current, attempts });
      if (/html/iu.test(type) && LOGIN.test(body)) return stop('auth-required', 'login form', { url: current, attempts });
      const { title, text } = /html/iu.test(type) || /^\s*<(?:!doctype|html)/iu.test(body) ? htmlText(body) : { title: null, text: body.trim() };
      if (!text) return stop('fetch-error', 'empty page', { url: current, attempts });
      return { pass: true, status: 'strong', url: current, title, text, attempts };
    }
    return stop('fetch-error', `more than ${HOPS} redirects`, { url: raw, attempts });
  } catch (e) {
    return stop('fetch-error', e.message, { url: hop?.href ?? raw, attempts });
  }
}

/** The text form: PASS line, optional title, text; or the STOP line and one message line. */
export function publicReadLines(result) {
  if (result.pass) return [`PUBLIC_READ_PASS: ${result.url}`, ...(result.title ? [`# ${result.title}`] : []), '', result.text];
  return [`PUBLIC_READ_STOP: ${result.status} ${result.reason}`, 'The page was not read as the source; use another source or ask the user for the text.'];
}
