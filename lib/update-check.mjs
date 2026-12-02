import { paths } from './paths.mjs';
import { writeFileAtomic } from './safe-write.mjs';

const REGISTRY = 'https://registry.npmjs.org/@litfamily%2flitmuse/latest';
export const LATEST_UPDATE = 'npx @litfamily/litmuse@latest update';
// A bare `npx @litfamily/litmuse` may run an older copy kept in npx's cache, which would install the older bundle.
export const LATEST_INSTALL = 'npx @litfamily/litmuse@latest install';
export const LATEST_DOCTOR = 'npx @litfamily/litmuse@latest doctor';

// LITMUSE_REGISTRY_URL points the check at a stand-in registry, and only one on this machine (a test or QA fake). Under
// the test runner, with no such stand-in, nothing is asked at all, so a test never reaches the real registry.
function registryUrl(env) {
  const own = env.LITMUSE_REGISTRY_URL;
  if (own) {
    try {
      const u = new URL(own);
      if (u.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(u.hostname)) return own;
    } catch { /* not a URL */ }
    return null;
  }
  return env.NODE_TEST_CONTEXT || process.env.NODE_TEST_CONTEXT ? null : REGISTRY;
}

// Asks npm for the latest published version, live every time, and caches the answer for the SessionStart hook.
export async function checkUpdate(env = process.env) {
  if (env.LITMUSE_NO_UPDATE_CHECK === '1') return { skipped: true };
  const url = registryUrl(env);
  if (!url) return { skipped: true };
  let latest = null;
  let error = null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
    // Only a plain semver is an answer; anything else is never printed or cached.
    if (res.ok) {
      const v = (await res.json()).version;
      latest = typeof v === 'string' && /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(v) ? v : null;
    }
    else if (res.status !== 404) error = `registry answered ${res.status}`;
  } catch (e) {
    error = e.name === 'TimeoutError' ? 'registry timed out' : 'registry unreachable';
  }
  if (!error) writeCache(env, { latest });
  return { latest, error };
}

// The cache is a convenience for the SessionStart hook; a link or odd file in its place is left alone.
export function writeCache(env, { latest }) {
  try {
    writeFileAtomic(paths(env).updateCache, `${JSON.stringify({ latest, checkedAt: Date.now() })}\n`);
    return true;
  } catch {
    return false;
  }
}
