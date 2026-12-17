import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

// After a compaction, an active start-work run or lit-loop goal of this session is told once to read the handoff and
// continue: through SessionStart (source compact) when Muse fires it, else at the next Stop, inside the continuation
// that Stop gives anyway, so a resume never adds a second held turn.

const HOOKS = join(dirname(fileURLToPath(import.meta.url)), '..', 'plugin', 'hooks');
const ENV = { ...process.env, XDG_STATE_HOME: mkdtempSync(join(tmpdir(), 'litmuse-rstate-')), XDG_DATA_HOME: mkdtempSync(join(tmpdir(), 'litmuse-rdata-')) };
delete ENV.LITMUSE_GOAL_HOLD;

function hook(name, payload, cwd) {
  const r = spawnSync(process.execPath, [join(HOOKS, `${name}.mjs`)], { input: JSON.stringify(payload), cwd, encoding: 'utf8', env: ENV });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

let n = 0;
const ws = () => mkdtempSync(join(tmpdir(), 'litmuse-resume-'));
const prompt = (cwd, sid, text) => { n += 1; return hook('user-prompt-submit', { prompt: text, session_id: sid, turn_id: `p${n}`, cwd }, cwd); };
const stop = (cwd, sid) => { n += 1; return hook('stop', { session_id: sid, turn_id: `s${n}`, cwd }, cwd); };
const compact = (cwd, sid) => hook('pre-compact', { hook_event_name: 'PreCompact', session_id: sid, cwd, trigger: 'auto' }, cwd);
const start = (cwd, sid, source = 'compact') => hook('session-start', { hook_event_name: 'SessionStart', source, session_id: sid, cwd }, cwd);
const ctxOf = (r) => JSON.parse(r.stdout).hookSpecificOutput.additionalContext;
const RESUME = /LitMuse resume:/;
const HANDOFF = /Read \.litmuse\/handoff\/latest\.md/;

function startWork(cwd, sid) {
  mkdirSync(join(cwd, 'plans'), { recursive: true });
  writeFileSync(join(cwd, 'plans', 'cache.md'), '# Plan\n\nStatus: approved\n\n- [x] 1. Scaffold\n- [ ] 2. Wire the cache\n- [ ] 3. Docs\n');
  prompt(cwd, sid, 'lit start plans/cache.md');
}

function loopGoal(cwd, sid) {
  prompt(cwd, sid, 'lit fix the bug');
  mkdirSync(join(cwd, '.litmuse', 'goals'), { recursive: true });
  writeFileSync(join(cwd, '.litmuse', 'goals', 'ship.json'), JSON.stringify({
    objective: 'ship it', status: 'active', session_id: sid, updated: '2026-12-10T09:00:00Z',
    criteria: [{ id: 'c1', text: 'tests pass', status: 'pass' }, { id: 'c2', text: 'cli prints help', status: 'open' }],
  }));
}

test('session-start after a compaction tells an active start-work run once to read the handoff and continue', () => {
  const cwd = ws();
  startWork(cwd, 'r1');
  compact(cwd, 'r1');
  const ctx = ctxOf(start(cwd, 'r1'));
  assert.match(ctx, RESUME);
  assert.match(ctx, HANDOFF);
  assert.match(ctx, /plans\/cache\.md/);
  assert.match(ctx, /continue the current row/);
  assert.doesNotMatch(ctxOf(start(cwd, 'r1')), RESUME, 'once per compaction');
  compact(cwd, 'r1');
  assert.match(ctxOf(start(cwd, 'r1')), RESUME, 'a new compaction resumes again');
});

test('the resume is delivered once: after session-start delivered it, the next stop does not repeat it', () => {
  const cwd = ws();
  startWork(cwd, 'r2');
  compact(cwd, 'r2');
  start(cwd, 'r2');
  const r = stop(cwd, 'r2');
  assert.equal(r.code, 2, 'the run continuation still holds');
  assert.match(r.stderr, /Continue with row 2/);
  assert.doesNotMatch(r.stderr, HANDOFF);
});

test('without session-start, the first stop after a compaction carries the resume inside the one continuation', () => {
  const cwd = ws();
  startWork(cwd, 'r3');
  compact(cwd, 'r3');
  const first = stop(cwd, 'r3');
  assert.equal(first.code, 2);
  assert.match(first.stderr, HANDOFF);
  assert.match(first.stderr, /Continue with row 2/, 'one block: resume and continuation together');
  assert.equal(first.stderr.trim().split('\n').length, 1, 'a single message, not two stacked holds');
  const second = stop(cwd, 'r3');
  assert.doesNotMatch(second.stderr, HANDOFF, 'once per compaction');
});

test('a lit-loop goal of this session resumes after a compaction; its goal record is named', () => {
  const cwd = ws();
  loopGoal(cwd, 'r4');
  compact(cwd, 'r4');
  const ctx = ctxOf(start(cwd, 'r4'));
  assert.match(ctx, RESUME);
  assert.match(ctx, /\.litmuse\/goals\/ship\.json/);
  assert.match(ctx, /c2/);
});

test('nothing resumes when no run or goal is active, and a later run does not inherit the old compaction', () => {
  const cwd = ws();
  prompt(cwd, 'r5', 'lit plan a cache');
  compact(cwd, 'r5');
  assert.doesNotMatch(ctxOf(start(cwd, 'r5')), RESUME);
  startWork(cwd, 'r5');
  assert.doesNotMatch(stop(cwd, 'r5').stderr, HANDOFF);
});

test('a stop with no run consumes the compaction, so a run started later is not told to resume', () => {
  const cwd = ws();
  prompt(cwd, 'r6', 'what time is it');
  compact(cwd, 'r6');
  assert.equal(stop(cwd, 'r6').code, 0);
  startWork(cwd, 'r6');
  assert.doesNotMatch(stop(cwd, 'r6').stderr, HANDOFF);
});

test('a session-start that is not after a compaction never resumes', () => {
  const cwd = ws();
  startWork(cwd, 'r7');
  assert.doesNotMatch(ctxOf(start(cwd, 'r7', 'startup')), RESUME);
  assert.doesNotMatch(ctxOf(start(cwd, 'r7', 'resume')), RESUME);
});
