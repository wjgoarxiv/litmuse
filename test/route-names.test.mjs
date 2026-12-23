// A route word counts only as a word of its own: inside a path, file name, URL or a joined name it never picks a route
// (hotfix A, backlog 9.200 and 9.202). And a language word after `recap` picks the language, never a session (hotfix B).
import './home.mjs';
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { detectRoute } from '../plugin/hooks/lib/routes.mjs';
import { runRewindCli } from '../plugin/lib/rewind/collect.mjs';

const HOOK = join(fileURLToPath(new URL('.', import.meta.url)), '..', 'plugin', 'hooks', 'user-prompt-submit.mjs');

test('A a path or file name after lit keeps its route word out of the route table', () => {
  const resume = detectRoute('lit continue /x/2026-12-19-recap-readme/RESUME.md');
  assert.equal(resume.route, 'lit-loop');
  assert.equal(resume.resume, true);
  assert.equal(resume.task, 'continue /x/2026-12-19-recap-readme/RESUME.md', 'the path is kept as the argument');
  assert.equal(detectRoute('lit continue HANDOFF.md').resume, true);
  assert.equal(detectRoute('lit fix docs/review-notes.md').route, 'lit-loop');
  assert.equal(detectRoute('lit review.md')?.route, 'lit-loop', 'a file name is not the review word');
  assert.equal(detectRoute('lit recap.md')?.route, 'lit-loop', 'a file name is not the recap word');
  assert.equal(detectRoute('lit plan.md and more')?.route, 'lit-loop');
  assert.equal(detectRoute('lit recap-oc2닫아줘')?.route, 'lit-loop');
  assert.equal(detectRoute('lit recap_notes')?.route, 'lit-loop');
});

test('A a skill id or lit joined to a file name does not activate', () => {
  for (const prompt of ['lit-recap.md', 'lit-plan.md notes', 'lit-recap-oc2', 'litrecap.txt', 'recap-oc2닫아줘', 'lit.md fix the thing', 'litwork.log']) {
    assert.equal(detectRoute(prompt), null, prompt);
  }
});

test('A the documented recap forms and sentence punctuation keep working', () => {
  for (const prompt of ['lit recap', 'lit-recap', 'litrecap', '/litmuse:lit-recap', 'lit recap.', 'lit-recap.', 'lit recap!', 'lit recap, please', 'lit-recap: now', 'lit adhd recap', 'lit recap 보여줘']) {
    const hit = detectRoute(prompt);
    assert.equal(hit?.route, 'lit-adhd', prompt);
    assert.equal(hit?.recap, true, prompt);
  }
  assert.equal(detectRoute('lit review. then more')?.route, 'review-work');
  assert.equal(detectRoute('lit plan: a cache')?.route, 'lit-plan');
  assert.equal(detectRoute('lit-plan, a cache')?.route, 'lit-plan');
  assert.equal(detectRoute('lit. fix it')?.route, 'lit-loop');
  assert.equal(detectRoute('recap'), null, 'a bare recap with no lit never routes here');
  assert.equal(detectRoute('recap.'), null);
});

const CWD = mkdtempSync(join(tmpdir(), 'litmuse-recap-lang-'));
after(() => rmSync(CWD, { recursive: true, force: true }));
const rewind = (args) => {
  let out = '';
  let err = '';
  const status = runRewindCli(args, CWD, { env: { ...process.env, NO_COLOR: '1' }, stdout: { isTTY: false, columns: 100, write: (c) => { out += c; } }, stderr: { write: (c) => { err += c; } } });
  // The header prints the current minute, and two runs can fall on either side of one.
  return { status, out: out.replace(/\b\d\d-\d\d \d\d:\d\d\b/gu, 'MM-DD HH:MM'), err };
};

test('B a language word after --recap picks the language, never a session id', () => {
  const english = rewind(['--recap', '--lang', 'en', '--format', 'md']);
  const korean = rewind(['--recap', '--lang', 'ko', '--format', 'md']);
  assert.equal(english.status, 0);
  assert.notEqual(english.out, korean.out, 'the two languages differ');
  for (const word of ['en', 'english', 'English', '--en']) assert.deepEqual(rewind(['--recap', word, '--format', 'md']), english, word);
  for (const word of ['ko', 'korean', 'Korean', '한국어로']) assert.deepEqual(rewind(['--recap', word, '--format', 'md']), korean, word);
  assert.deepEqual(rewind(['--recap', '영어로', '--format', 'md']), english);
});

test('B a session id and a language word work together, in either order, and a real id still opens its session', () => {
  const both = rewind(['--recap', 'abc12345', 'en']);
  assert.equal(both.status, 0, both.err);
  assert.deepEqual(rewind(['--recap', 'abc12345', '--lang', 'en']), both);
  assert.deepEqual(rewind(['--recap', 'en', 'abc12345']), both);
  const idOnly = rewind(['--recap', 'abc12345']);
  assert.equal(idOnly.status, 0);
  assert.notDeepEqual(idOnly, rewind(['--recap', '--lang', 'en', '--format', 'md']), 'an id opens that session, not the journey map');
});

test('B the hook picks the recap language from a word after recap, and passes no session for it', () => {
  const stateHome = mkdtempSync(join(tmpdir(), 'litmuse-recap-hook-'));
  const ws = mkdtempSync(join(tmpdir(), 'litmuse-recap-ws-'));
  const ignite = (prompt, sid) => {
    const r = spawnSync(process.execPath, [HOOK], { input: JSON.stringify({ hook_event_name: 'UserPromptSubmit', prompt, cwd: ws, session_id: sid, turn_id: 't1' }), cwd: ws, encoding: 'utf8', env: { ...process.env, XDG_STATE_HOME: stateHome } });
    return JSON.parse(r.stdout).hookSpecificOutput.additionalContext;
  };
  try {
    let n = 0;
    for (const [prompt, lang] of [['lit adhd recap en', 'en'], ['lit adhd recap english', 'en'], ['lit adhd recap abc12345 en', 'en'], ['lit adhd recap ko', 'ko'], ['lit adhd recap 한국어로', 'ko'], ['lit adhd recap 영어로', 'en'], ['lit adhd recap', 'ko']]) {
      const ctx = ignite(prompt, `recap-lang-${(n += 1)}`);
      assert.match(ctx, new RegExp(`rewind\\.mjs" --recap [^\\n]*--lang ${lang}\\b`, 'u'), prompt);
      assert.match(ctx, /a language word such as en or 한국어로 is not one/u, prompt);
    }
  } finally {
    rmSync(stateHome, { recursive: true, force: true });
    rmSync(ws, { recursive: true, force: true });
  }
});

// Compound words and slash alternatives keep the route they had before the change (baseline: the routes at release 1.1.8,
// which read a hyphen- or slash-joined word as one word, so none of them picked a route word).
test('A compound words, slash alternatives and names keep their release 1.1.8 route', () => {
  const baseline = {
    'lit code-review this PR': 'lit-loop', 'lit self-review my diff': 'lit-loop', 'lit re-plan this': 'lit-loop', 'lit 코드-리뷰 해줘': 'lit-loop',
    'lit plan/review this': 'lit-loop', 'lit 리뷰/수정해줘': 'lit-loop', 'lit 계획/리뷰 해줘': 'lit-loop',
    'lit docs/review': 'lit-loop', 'lit src/plan/index.ts': 'lit-loop', 'lit recap-oc2': 'lit-loop', 'lit plan-b.md': 'lit-loop',
    'lit my_review_notes': 'lit-loop', 'lit https://x.y/review': 'lit-loop', 'lit review/plan.md': 'lit-loop', 'lit plan/review.md': 'lit-loop',
    'lit review/fix this': 'lit-loop', 'lit review/tidy this': 'lit-loop', 'lit plan/design this': 'lit-loop', 'lit review/notes.md': 'lit-loop', 'lit plan/x.md': 'lit-loop',
    'lit fix docs/review': 'lit-loop', 'lit fix src/plan/index.ts': 'lit-loop',
    'lit review https://x.y/z': 'review-work', 'lit review.': 'review-work', 'lit review, then fix': 'review-work', 'lit plan: x': 'lit-plan',
  };
  for (const [prompt, route] of Object.entries(baseline)) assert.equal(detectRoute(prompt)?.route, route, prompt);
});

// Review 2 (M1 and the shared dot rule): a dot joins a name only when an ASCII letter, digit, `_` or `-` follows it. Any
// other dot is a full stop or an ellipsis, so these keep the route they had at release 1.1.8.
test('A a run of dots, or a dot before Korean text, is punctuation and keeps its release 1.1.8 route', () => {
  const baseline = {
    'lit... fix this': 'lit-loop', 'lit... 고쳐줘': 'lit-loop', 'lit.. fix': 'lit-loop', 'lit.고쳐줘': 'lit-loop', 'lit-loop... fix this': 'lit-loop',
    'lit review... fix': 'review-work', 'lit review.고쳐줘': 'review-work', 'lit plan.그리고 고쳐줘': 'lit-plan', 'lit plan... a cache': 'lit-plan',
    'lit-recap...': 'lit-adhd', 'lit-recap.고쳐줘': 'lit-adhd',
  };
  for (const [prompt, route] of Object.entries(baseline)) assert.equal(detectRoute(prompt)?.route, route, prompt);
  assert.equal(detectRoute('lit-recap...')?.recap, true);
  // ...while a dot into an ASCII word is still a file name.
  for (const prompt of ['lit review.md', '/lit review.md', 'lit: review.md', 'lit, plan.md', 'lit recap.ts']) assert.equal(detectRoute(prompt)?.route, 'lit-loop', prompt);
  assert.equal(detectRoute('lit.md fix'), null);
});

// A: a token of letters and digits joined only by hyphens is an ordinary compound and keeps its release 1.1.8 route; a route
// word before `(` or `:` and a Hangul route word at the end of a file name keep theirs; a Hangul file name is a name.
test('A hyphen compounds, route words before ( or :, and Hangul names keep their release 1.1.8 route, in every marked form', () => {
  const baseline = {
    'lit review-and-fix': 'lit-loop', 'lit plan-only': 'lit-loop', 'lit plan-b': 'lit-loop', 'lit q3-plan': 'lit-loop', 'lit post-merge-review': 'lit-loop',
    'lit recap-oc2': 'lit-loop', 'LIT recap-oc2': 'lit-loop', 'lit review(src/a.ts)': 'lit-loop', 'lit review(x)': 'lit-loop', 'lit plan(b)': 'lit-loop',
    'lit review:src/a.ts': 'review-work', 'lit src/a.ts리뷰해줘': 'lit-loop', 'lit API/DB계획 세워줘': 'lit-loop', 'lit 리캡.md': 'lit-loop', 'lit 리캡.md 보여줘': 'lit-loop',
    '/lit review-and-fix': 'lit-loop', 'lit: plan-b': 'lit-loop', 'lit, q3-plan': 'lit-loop', '/lit review/fix this': 'lit-loop',
  };
  for (const [prompt, route] of Object.entries(baseline)) assert.equal(detectRoute(prompt)?.route, route, prompt);
  assert.equal(detectRoute('$lit review-and-fix'), null, 'the dollar form never activated here');
});

// Review 2 (small V2), the brief's "B, narrowed": a language word counts only when nothing but language words and at most
// one id follows `recap`; a passing mention in a longer sentence stays Korean.
test('B a passing en or english after recap stays Korean unless only language words and one id follow it', () => {
  const stateHome = mkdtempSync(join(tmpdir(), 'litmuse-recap-narrow-'));
  const ws = mkdtempSync(join(tmpdir(), 'litmuse-recap-narrow-ws-'));
  const langOf = (prompt, sid) => {
    const r = spawnSync(process.execPath, [HOOK], { input: JSON.stringify({ hook_event_name: 'UserPromptSubmit', prompt, cwd: ws, session_id: sid, turn_id: 't1' }), cwd: ws, encoding: 'utf8', env: { ...process.env, XDG_STATE_HOME: stateHome } });
    return /rewind\.mjs" --recap [^\n]*--lang (en|ko)\b/u.exec(JSON.parse(r.stdout).hookSpecificOutput.additionalContext)?.[1];
  };
  try {
    let n = 0;
    for (const prompt of ['lit recap english homework session', 'lit adhd recap the en dash work', 'lit recap abc12345 en dash work', 'lit recap abc12345 english homework', 'lit adhd recap the english draft']) {
      assert.equal(langOf(prompt, `narrow-${(n += 1)}`), 'ko', prompt);
    }
    for (const prompt of ['lit adhd recap en', 'lit recap english', 'lit recap abc12345 en', 'lit recap en abc12345', 'lit recap english.', 'lit adhd recap abc12345 english']) {
      assert.equal(langOf(prompt, `narrow-${(n += 1)}`), 'en', prompt);
    }
  } finally {
    rmSync(stateHome, { recursive: true, force: true });
    rmSync(ws, { recursive: true, force: true });
  }
});
