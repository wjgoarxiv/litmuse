// A route word counts only as a word of its own: inside a path, file name, URL or a joined name it never picks a route
// (hotfix A, backlog 9.200 and 9.202).
import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { detectRoute } from '../plugin/hooks/lib/routes.mjs';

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

test('A the status words and sentence punctuation keep working', () => {
  for (const prompt of ['lit adhd', 'lit-adhd', '/litmuse:lit-adhd', 'lit adhd.', 'lit-adhd.', 'lit now!', 'lit now, please', 'lit-adhd: now', 'lit 현황 보여줘', 'lit-adhd...', 'lit-now.고쳐줘']) {
    assert.equal(detectRoute(prompt)?.route, 'lit-adhd', prompt);
  }
  for (const prompt of ['lit now.md', 'lit adhd-notes', 'lit now_notes', 'lit adhd.ts']) assert.equal(detectRoute(prompt)?.route, 'lit-loop', prompt);
  for (const prompt of ['lit-now.md', 'lit-adhd-notes', 'lit-recap', 'litrecap', '/litmuse:lit-recap']) assert.equal(detectRoute(prompt), null, prompt);
  assert.equal(detectRoute('lit review. then more')?.route, 'review-work');
  assert.equal(detectRoute('lit plan: a cache')?.route, 'lit-plan');
  assert.equal(detectRoute('lit-plan, a cache')?.route, 'lit-plan');
  assert.equal(detectRoute('lit. fix it')?.route, 'lit-loop');
  assert.equal(detectRoute('recap'), null, 'a bare recap with no lit never routes here');
  assert.equal(detectRoute('recap.'), null);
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
  };
  for (const [prompt, route] of Object.entries(baseline)) assert.equal(detectRoute(prompt)?.route, route, prompt);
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
