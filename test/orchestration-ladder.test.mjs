import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT } from './helpers.mjs';
import { LADDER_ROUTES, RUNGS, routeLine, routeRung } from '../plugin/hooks/lib/route-ladder.mjs';

// The orchestration ladder of a typed `lit` work prompt: at most one Route line (explore, parallel, fan-out or review),
// read from the prompt words alone. Each helper rung must reach recall >= 0.85 with near-miss false positives <= 0.10 on
// the dev half and on the sealed held-out half, and small prompts stay single.
const FIXTURES = join(ROOT, 'test', 'fixtures', 'orchestration-ladder');
const load = (half) => JSON.parse(readFileSync(join(FIXTURES, `${half}.json`), 'utf8'));
const HELPERS = RUNGS.filter((rung) => rung !== 'single');

function score(items) {
  const out = {};
  for (const rung of HELPERS) {
    const should = items.filter((i) => i.rung === rung);
    const near = items.filter((i) => i.near_miss_of === rung);
    out[rung] = {
      recall: should.filter((i) => routeRung(i.prompt) === rung).length / should.length,
      nearMissFp: near.length ? near.filter((i) => routeRung(i.prompt) === rung).length / near.length : 0,
    };
  }
  const single = items.filter((i) => i.rung === 'single');
  out.singleKept = single.filter((i) => routeRung(i.prompt) === 'single').length / single.length;
  return out;
}

test('the held-out half is still sealed', () => {
  const sealed = readFileSync(join(FIXTURES, 'heldout.sha256'), 'utf8').trim().split(/\s+/u)[0];
  assert.equal(createHash('sha256').update(readFileSync(join(FIXTURES, 'heldout.json'))).digest('hex'), sealed);
});

for (const half of ['dev', 'heldout']) {
  test(`${half}: every helper rung reaches recall >= 0.85 with near-miss FP <= 0.10, and small prompts stay single`, () => {
    const s = score(load(half));
    for (const rung of HELPERS) {
      assert.ok(s[rung].recall >= 0.85, `${half} ${rung} recall ${s[rung].recall}`);
      assert.ok(s[rung].nearMissFp <= 0.1, `${half} ${rung} near-miss FP ${s[rung].nearMissFp}`);
    }
    assert.ok(s.singleKept >= 0.9, `${half} single kept ${s.singleKept}`);
  });
}

// Pre-mortem: a risky word alone must not turn a button colour or a release note into a review run.
test('review fires on risky changes, not on risky words', () => {
  const surface = [
    'lit write the release notes for this version',
    'lit make the login button blue',
    'lit fix the typo on the password reset page',
    'lit update the deploy docs',
    'lit rename the auth folder to accounts',
    'lit 로그인 버튼 색 바꿔줘',
    'lit 배포 문서 오타 고쳐줘',
    'lit add a comment above the token check',
  ];
  const risky = [
    'lit migrate the orders table to the new schema without losing rows',
    'lit harden the session handling in auth/session.py',
    'lit fix the token expiry check so expired tokens are refused',
    'lit encrypt the stored api keys',
    'lit fix the password hashing to use a salt',
    'lit 인증 로직 보안 강화해줘',
    'lit 결제 금액 계산 버그 고쳐줘',
    'lit write the database migration that splits the users table',
  ];
  for (const prompt of surface) assert.notEqual(routeRung(prompt), 'review', prompt);
  for (const prompt of risky) assert.equal(routeRung(prompt), 'review', prompt);
});

// Review F2: strong risk reviews whatever else the prompt touches, `색` inside 검색/색인 is no colour, a year or an HTTP
// status is no count, a named list of units is parallel, and "when every app starts" describes a bug.
test('review F2 cases land on the right rung', () => {
  const cases = [
    ['lit bump lodash in the api, web and cli packages', 'parallel'],
    ['lit add a health endpoint to the orders, payments and inventory services', 'parallel'],
    ['lit update the core, ui and server packages to node 22', 'parallel'],
    ['lit fix the auth bypass in the comments api', 'review'],
    ['lit migrate the notes table to the new schema without losing data', 'review'],
    ['lit fix the security hole in the docs upload endpoint', 'review'],
    ['lit 검색 api 인증 우회 고쳐줘', 'review'],
    ['lit 색인 마이그레이션 해줘', 'review'],
    ['lit fix the author field parsing bug', 'single'],
    ['lit fix the leak where we never release the file handle', 'single'],
    ['lit update the 2024 test fixtures', 'single'],
    ['lit make the 404 pages link back home', 'single'],
    ['lit fix the crash when every app starts', 'single'],
    ['lit fix the bug where all imported modules reload twice', 'single'],
  ];
  for (const [prompt, rung] of cases) assert.equal(routeRung(prompt), rung, prompt);
});

test('explanation questions stay single', () => {
  for (const prompt of ['lit explain how the auth token is checked', 'lit what is a database migration', 'lit 인증 토큰이 뭐야', 'lit why does the deploy script need two steps']) {
    assert.equal(routeRung(prompt), 'single', prompt);
  }
});

test('single gets no line; each helper line names the Muse tool and says typing lit is the request', () => {
  assert.equal(routeLine('single'), null);
  for (const rung of HELPERS) {
    const line = routeLine(rung);
    assert.match(line, new RegExp(`^Route: ${rung}\\.`, 'u'));
    assert.match(line, /Typing `lit` is the user's request for this routing, subagents included\.$/u);
  }
  assert.match(routeLine('explore'), /subagent_spawn[^.]*litmuse\/librarian-researcher/u);
  assert.match(routeLine('parallel'), /worktree_isolation/u);
  assert.match(routeLine('fan-out'), /workflow[^.]*yes/u);
  assert.match(routeLine('review'), /litmuse\/quality-reviewer/u);
  assert.match(routeLine('review'), /about five minutes[^.]*no exhaustive sweeps/u, 'the reviewer brief carries a limit');
  assert.deepEqual([...LADDER_ROUTES].sort(), ['debugging', 'lit-loop', 'litwork', 'refactor', 'structural-search']);
});

const HOOK = join(ROOT, 'plugin', 'hooks', 'user-prompt-submit.mjs');
let n = 0;
function promptContext(prompt) {
  n += 1;
  const ws = mkdtempSync(join(tmpdir(), 'litmuse-ladder-ws-'));
  const home = mkdtempSync(join(tmpdir(), 'litmuse-ladder-home-'));
  const env = { PATH: process.env.PATH, HOME: home, XDG_CONFIG_HOME: join(home, '.config'), XDG_STATE_HOME: join(home, '.state'), ...(process.env.TMPDIR ? { TMPDIR: process.env.TMPDIR } : {}) };
  const r = spawnSync(process.execPath, [HOOK], { input: JSON.stringify({ hook_event_name: 'UserPromptSubmit', prompt, session_id: `ladder-${n}`, turn_id: 't1', cwd: ws }), cwd: ws, env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  try { return JSON.parse(r.stdout).hookSpecificOutput?.additionalContext ?? ''; } catch { return ''; }
}

test('the real prompt hook adds the Route line to a lit work prompt, and nothing to a plain or small prompt', () => {
  assert.match(promptContext('lit audit the whole repository for functions without docstrings'), /^Route: explore\./mu);
  assert.match(promptContext('lit harden the session handling in auth/session.py'), /^Route: review\./mu);
  assert.doesNotMatch(promptContext('lit fix the typo in README'), /^Route: /mu);
  assert.doesNotMatch(promptContext('audit the whole repository for functions without docstrings'), /^Route: /mu);
  assert.doesNotMatch(promptContext('lit review the auth migration on this branch'), /^Route: /mu, 'a review route has its own shape');
  assert.doesNotMatch(promptContext('lit plan the auth migration'), /^Route: /mu, 'a plan route has its own shape');
});

// The names of one sample task are no signal: a plain list of them is not a list of units.
test('a list of plain names without a unit word is not parallel work', () => {
  for (const prompt of ['lit fix billing, users, search and the header', 'lit users, admins, guests see the wrong greeting', 'lit search, sort, filter are broken']) {
    assert.equal(routeRung(prompt), 'single', prompt);
  }
});
