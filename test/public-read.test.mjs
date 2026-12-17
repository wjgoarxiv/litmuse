// C11 `litmuse public-read <url>`: one public https page read through the guarded fetch, with a verdict. The fetch is
// injected here, so no test touches the network.
import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './helpers.mjs';
import { publicRead, publicReadLines } from '../plugin/lib/public-read.mjs';

const BIN = join(ROOT, 'bin', 'litmuse.mjs');
const page = (status, body, type = 'text/html; charset=utf-8', headers = {}) => {
  const calls = [];
  const fetchImpl = async (href, init) => {
    calls.push({ href, init });
    return new Response(body, { status, headers: { 'content-type': type, ...headers } });
  };
  return { fetchImpl, calls };
};

test('C11 a plain public page passes with its title and text; no cookie or credential is sent', async () => {
  const p = page(200, '<html><head><title>Hello &amp; welcome</title><script>var x=1</script></head><body><h1>Big news</h1><p>Text here.</p></body></html>');
  const r = await publicRead('https://example.org/a', { fetchImpl: p.fetchImpl });
  assert.equal(r.pass, true);
  assert.equal(r.status, 'strong');
  const lines = publicReadLines(r).join('\n');
  assert.match(lines, /^PUBLIC_READ_PASS: https:\/\/example\.org\/a\n# Hello & welcome\n/);
  assert.match(lines, /Big news\nText here\./);
  assert.doesNotMatch(lines, /var x/);
  const headers = Object.keys(p.calls[0].init.headers).map((h) => h.toLowerCase());
  assert.ok(!headers.includes('cookie') && !headers.includes('authorization'));
});

test('C11 must never: a 401, a login form or a challenge page is a STOP and no page text is shown', async () => {
  const cases = [
    [page(401, 'secret area'), 'auth-required'],
    [page(200, '<html><title>Sign in</title><form><input type="password"></form></html>'), 'auth-required'],
    [page(403, '<html><title>Just a moment...</title><div id="cf-challenge"></div></html>'), 'blocked'],
    [page(404, 'gone'), 'not-found'],
    [page(429, 'slow down'), 'rate-limited'],
    [page(500, '{"title":"x"}', 'application/problem+json'), 'fetch-error'],
    [page(200, '<html><body>   </body></html>'), 'fetch-error'],
  ];
  for (const [p, status] of cases) {
    const r = await publicRead('https://example.org/x', { fetchImpl: p.fetchImpl });
    assert.equal(r.status, status);
    const text = publicReadLines(r).join('\n');
    assert.match(text, new RegExp(`^PUBLIC_READ_STOP: ${status}`));
    assert.doesNotMatch(text, /secret area|Sign in|Just a moment|slow down/);
  }
  assert.equal((await publicRead('https://example.org/x', { fetchImpl: page(403, '<div id="cf-challenge">').fetchImpl })).reason, 'challenge-detected');
});

test('C11 the CLI: empty input exits 64; a local or plain-http address is refused as invalid input (exit 64) before any fetch', () => {
  const run = (...args) => spawnSync(process.execPath, [BIN, 'public-read', ...args], { encoding: 'utf8', env: { PATH: process.env.PATH, HOME: '/nonexistent' } });
  const empty = run();
  assert.equal(empty.status, 64);
  assert.match(empty.stdout, /requires a URL or query/);
  const local = run('https://127.0.0.1/');
  assert.equal(local.status, 64);
  assert.match(local.stdout, /^PUBLIC_READ_STOP: invalid-input/m);
  const json = JSON.parse(run('http://example.org/', '--json').stdout);
  assert.equal(json.status, 'invalid-input');
  assert.match(spawnSync(process.execPath, [BIN, '--help'], { encoding: 'utf8' }).stdout, /\n  public-read\s+/);
  assert.match(readFileSync(join(ROOT, 'plugin', 'skills', 'litresearch', 'SKILL.md'), 'utf8'), /npx @litfamily\/litmuse public-read/);
});
