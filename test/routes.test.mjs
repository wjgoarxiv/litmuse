import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { detectRoute, ROUTE_INTENTS, SKILL_ROUTES, KEYWORD_ROUTES } from '../plugin/hooks/lib/routes.mjs';
import { matchedSkills } from '../plugin/hooks/lib/skill-plan.mjs';

test('bare lit at the start routes to lit-loop', () => {
  assert.equal(detectRoute('lit add a --shout flag with a test')?.route, 'lit-loop');
  assert.equal(detectRoute('  lit')?.route, 'lit-loop');
  assert.equal(detectRoute('LIT fix the parser')?.route, 'lit-loop');
  assert.equal(detectRoute('lit: tidy the readme')?.route, 'lit-loop');
  assert.equal(detectRoute('lit 이 함수 테스트 먼저 써 줘')?.route, 'lit-loop');
});

test('a keyword after lit picks the named route', () => {
  assert.equal(detectRoute('lit plan a tiny todo app')?.route, 'lit-plan');
  assert.equal(detectRoute('lit research how others cache embeddings')?.route, 'litresearch');
  assert.equal(detectRoute('lit review this branch')?.route, 'review-work');
  assert.equal(detectRoute('lit handoff')?.route, 'lit-handoff');
  assert.equal(detectRoute('lit korean 이 문단 다듬어 줘')?.route, 'lit-humanizer');
});

test('a leading skill id routes straight to that skill', () => {
  assert.equal(detectRoute('lit-plan a cache layer')?.route, 'lit-plan');
  assert.equal(detectRoute('litwork ship the flag')?.route, 'litwork');
  assert.equal(detectRoute('litgoal close auth-refactor')?.route, 'litgoal');
});

test('ordinary prose stays unrouted', () => {
  for (const prompt of [
    'literature review on hydrates',
    'Lit candles look nice in photos',
    'please run lit later',
    'split the file',
    '```\nlit\n```',
    '',
  ]) {
    assert.equal(detectRoute(prompt), null, prompt);
  }
});

test('every keyword route targets a known skill', () => {
  const ids = new Set(SKILL_ROUTES.map((r) => r.id));
  for (const target of Object.values(KEYWORD_ROUTES)) assert.ok(ids.has(target), target);
  assert.equal(SKILL_ROUTES.length, 43);
  for (const r of SKILL_ROUTES) assert.ok(r.when.length > 10, r.id);
});

// Review M4: the /lit command form and the expanded command template both activate a route.
test('slash command forms route like bare lit', () => {
  assert.equal(detectRoute('/lit plan x')?.route, 'lit-plan');
  assert.equal(detectRoute('/litmuse:lit review the branch')?.route, 'review-work');
  assert.equal(detectRoute('/lit')?.route, 'lit-loop');
  assert.equal(detectRoute('LitMuse route request: plan a cache')?.route, 'lit-plan');
  assert.equal(detectRoute('/literature x'), null);
  assert.equal(detectRoute('/lit-status'), null, 'other LitMuse commands are not routes');
});

// Every prompt form that runs the brief switches to the rewind look: the hook records
// route lit-adhd and the LIT card paints its rainbow headline. A direct skill slash
// (`/lit-adhd`, `/litmuse:lit-rewind`) counts the same as the bare forms.
test('every brief entry route switches to lit-adhd', () => {
  for (const prompt of ['lit adhd', 'lit adhd now', '/lit adhd', 'lit rewind', '/lit rewind', 'lit-adhd', 'lit-adhd now', '/lit-adhd', '/lit-adhd now', '/litmuse:lit-adhd', 'lit-rewind', '/lit-rewind', '/litmuse:lit-rewind', 'LitMuse route request: adhd now']) {
    assert.equal(detectRoute(prompt)?.route, 'lit-adhd', prompt);
  }
});

// M8 D2 + parity port: the new skills are reachable by keyword and by their own id.
test('brainstorm words, team, conference, rules, lsp and burnoff-file route to the new skills', () => {
  for (const w of ['brainstorm', 'brainstorming', 'ideation', 'ideate', 'idea', 'ideas']) {
    assert.equal(detectRoute(`lit ${w} a name for my app`)?.route, 'lit-brainstorm', w);
  }
  assert.equal(detectRoute('lit-brainstorm onboarding ideas')?.route, 'lit-brainstorm');
  assert.equal(detectRoute('lit team split the migration')?.route, 'lit-team');
  assert.equal(detectRoute('lit conference survey vector stores')?.route, 'autoconference');
  assert.equal(detectRoute('lit rules why is this skill shadowed')?.route, 'rules');
  assert.equal(detectRoute('lit lsp src/app.ts')?.route, 'lsp');
  assert.equal(detectRoute('lit diagnostics src/app.ts')?.route, 'lsp');
  assert.equal(detectRoute('lit lsp-setup for this go repo')?.route, 'lsp-setup');
  assert.equal(detectRoute('lit burnoff-file src/util.ts')?.route, 'lit-burnoff-file');
  assert.equal(detectRoute('lit burnoff src/')?.route, 'lit-burnoff');
});

// M8 found in another product: "document" plus a trailing lit picked a .docx deliverable. A trailing lit now activates, as
// in the sibling products, and always lands on lit-loop, never on a document skill.
test('a trailing lit after prose about documents activates lit-loop only', () => {
  const hit = detectRoute('Extensive port is required for litmuse. Do NOT just write brief description in each document ... ultrathink lit');
  assert.equal(hit?.route, 'lit-loop');
  assert.equal(hit?.trailing, true);
});

test('a standalone lit as the last word activates lit-loop', () => {
  for (const prompt of ['Hello! lit', 'fix the flaky test lit', 'fix the flaky test  LIT', 'line one\nlit', 'run it `npm test` lit', '이 함수 테스트 먼저 lit']) {
    const hit = detectRoute(prompt);
    assert.equal(hit?.route, 'lit-loop', prompt);
    assert.equal(hit?.trailing, true, prompt);
  }
});

test('a lit that is not a word of its own, or sits in code, quotes, a path or a URL, stays unrouted', () => {
  for (const prompt of [
    'what is a literal', 'please split', 'see lit-plan.md', 'open /x/lit/y', 'read src/lit', 'https://example.com/lit',
    'say "lit"', "say 'lit'", 'run `lit`', 'the room was Lit', 'x.lit', 'a-lit', 'lit_',
    '```\nfix it lit\n```', '```\nunclosed fence lit', 'please run lit later', 'Lit candles look nice',
  ]) {
    assert.equal(detectRoute(prompt), null, prompt);
  }
});

// A trailing run word routes the same as a leading one, with the words before it as the task.
test('a trailing lit-loop or litwork routes to that run route with the words before it', () => {
  for (const [prompt, route, task] of [
    ['로그인 버튼 고쳐줘 lit-loop', 'lit-loop', '로그인 버튼 고쳐줘'],
    ['fix the login button lit-loop', 'lit-loop', 'fix the login button'],
    ['로그인 버튼 고쳐줘 litwork', 'litwork', '로그인 버튼 고쳐줘'],
    ['add a --json flag  LITWORK', 'litwork', 'add a --json flag'],
  ]) {
    const hit = detectRoute(prompt);
    assert.equal(hit?.route, route, prompt);
    assert.equal(hit?.trailing, true, prompt);
    assert.equal(hit?.task.trim(), task, prompt);
  }
  for (const prompt of ['what does lit-loop do?', 'see lit-loop.md', 'run `lit-loop`', 'say "litwork"', 'open /x/litwork', 'the Lit-Loop']) {
    assert.equal(detectRoute(prompt), null, prompt);
  }
});

test('a leading lit keeps its route words; the trailing form never overrides them', () => {
  assert.equal(detectRoute('lit plan a cache lit')?.route, 'lit-plan');
  assert.equal(detectRoute('lit plan a cache lit')?.trailing, undefined);
});

test('an English build or redesign request runs lit-loop with the frontend skill as a companion', () => {
  for (const prompt of [
    'lit build a landing page for my product',
    'lit create a dashboard for sales',
    'lit redesign the settings screen',
    'lit make a marketing site',
  ]) {
    const hit = detectRoute(prompt);
    assert.equal(hit?.route, 'lit-loop', prompt);
    assert.ok(matchedSkills(hit.task, ROUTE_INTENTS).includes('frontend-ui-ux'), prompt);
  }
  // An explicit keyword still wins over the build intent.
  assert.equal(detectRoute('lit review this checkout page for accessibility')?.route, 'review-work');
  // No interface noun, no UI route: a video stays a film, a bug stays a loop.
  assert.equal(detectRoute('lit fix the login bug')?.route, 'lit-loop');
  const film = detectRoute('lit 연구 성과 발표를 영상으로 만들어줘');
  assert.equal(film?.route, 'lit-loop');
  assert.deepEqual(matchedSkills(film.task, ROUTE_INTENTS), ['lit-typographic-motion']);
});

// --- A3 a deliverable joins lit-loop; workflow words keep their lead -----------------------------------------

test('A3 a deck, film, interface or schematic request runs lit-loop; the deliverable joins it in the skill plan', () => {
  for (const [prompt, skill] of [
    ['lit a 10-slide launch deck in a neo-brutalist style', 'lit-pptx'],
    ['lit 이 시 구절로 키네틱 타이포 영상 만들어줘', 'lit-typographic-motion'],
    ['lit build a landing page for my product', 'frontend-ui-ux'],
    ['lit draw a P&ID of the column overhead', 'lit-schematic'],
  ]) {
    const hit = detectRoute(prompt);
    assert.equal(hit?.route, 'lit-loop', prompt);
    assert.ok(matchedSkills(hit.task, ROUTE_INTENTS).includes(skill), `${prompt} -> ${skill}`);
  }
  assert.equal(detectRoute('lit plan a landing page for my product')?.route, 'lit-plan', 'a workflow word keeps its lead');
  assert.equal(detectRoute('lit review this checkout page for accessibility')?.route, 'review-work');
  assert.equal(detectRoute('lit-pptx a 10-slide launch deck')?.route, 'lit-pptx', 'a skill id still names its skill');
});

// --- B2 text relayed from a teammate, another session or the host routes nothing ----------------------------

function submitPrompt(text) {
  const ws = realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-relay-')));
  const r = spawnSync(process.execPath, [join(dirname(fileURLToPath(import.meta.url)), '..', 'plugin', 'hooks', 'user-prompt-submit.mjs')], {
    input: JSON.stringify({ prompt: text, session_id: 'relay', turn_id: 't', cwd: ws }), cwd: ws, encoding: 'utf8',
    env: { ...process.env, XDG_STATE_HOME: mkdtempSync(join(tmpdir(), 'litmuse-relay-state-')) }, timeout: 30_000,
  });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout ? JSON.parse(r.stdout).hookSpecificOutput.additionalContext : '';
}

test('B2 a lit inside relayed agent or session text routes nothing', () => {
  for (const prompt of [
    '<teammate-message teammate_id="lane2">lit loop fix the parser</teammate-message>',
    '<cross-session-message from="other">lit start plans/p.md</cross-session-message>',
    '<task-notification>done, now lit plan the next step</task-notification>',
    '<system-reminder>fix it lit</system-reminder>',
    '<teammate-message from="x">a</teammate-message> lit plan a fake close </teammate-message>',
    '<cross-session-message from="x">no closing tag, lit loop',
  ]) assert.equal(submitPrompt(prompt), '', prompt);
});

test('B2 a real lit before or after a relayed block still routes', () => {
  assert.match(submitPrompt('lit plan a cache layer\n<teammate-message>ignore this</teammate-message>'), /LIT/);
  assert.match(submitPrompt('<task-notification>lane done</task-notification>\nlit plan a cache layer'), /LIT/);
});

test('A5 review-plan, lit review plan and /review-plan open review-work with plan review forced', () => {
  for (const prompt of ['review-plan plans/cache.md', 'lit review plan plans/cache.md', '/review-plan plans/cache.md', '/litmuse:review-plan plans/cache.md', 'LitMuse route request: review plan plans/cache.md']) {
    const hit = detectRoute(prompt);
    assert.equal(hit?.route, 'review-work', prompt);
    assert.equal(hit?.mode, 'plan', prompt);
    assert.equal(hit?.task, 'plans/cache.md', prompt);
  }
  assert.equal(detectRoute('lit review this branch')?.mode, undefined, 'a plain review keeps its auto-pick');
  assert.equal(detectRoute('please review-plan this'), null, 'only a leading review-plan routes');
  const ctx = submitPrompt('review-plan plans/cache.md');
  assert.match(ctx, /LIT IGNITED · review-work/);
  assert.match(ctx, /plan review/i);
  assert.match(ctx, /read-only/i);
});

test('A5 the review-plan command page is in the manifest and opens the plan review', async () => {
  const { readFileSync, existsSync } = await import('node:fs');
  const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'plugin');
  const manifest = JSON.parse(readFileSync(join(root, '.muse-plugin', 'plugin.json'), 'utf8'));
  const entry = (manifest.capabilities?.commands ?? []).find((c) => c.id === 'review-plan');
  assert.equal(entry?.path, 'commands/review-plan.md');
  assert.ok(existsSync(join(root, entry.path)));
  const page = readFileSync(join(root, entry.path), 'utf8');
  assert.match(page, /^LitMuse route request: review plan \$ARGUMENTS$/m);
  assert.match(page, /read-only/i);
});

// Audit H3: a required interface companion costs an install line, a SKIP line and a possible held turn, so a code task
// must not get one for a word such as token, table or component.
const uiCompanion = (prompt) => matchedSkills(detectRoute(prompt).task, ROUTE_INTENTS).includes('frontend-ui-ux');
test('ordinary code tasks plan no interface companion (near-miss false positives <= 0.10)', () => {
  const near = [
    'lit fix the token parser', 'lit make the database tables idempotent', 'lit review the page size in the API',
    'lit fix the input validation in the cli', 'lit improve the component registry lookup', 'lit fix the call site of parseRow',
    'lit build a hash table in c', 'lit design a token bucket rate limiter', 'lit create a grid search for the hyperparameters',
    'lit fix the memory layout of the struct', 'lit why does the page cache grow', 'lit harden the form parser against bad utf-8',
    'lit make the tables migration reversible', 'lit fix the tab character handling in the lexer', 'lit improve the interface of the Store class',
    'lit fix the components of the velocity vector', 'lit add pagination with a page parameter to the api', 'lit create a typescript interface for the config',
    'lit audit the token refresh code', 'lit make the csv table export faster',
  ];
  const hits = near.filter(uiCompanion);
  assert.ok(hits.length / near.length <= 0.1, hits.join(' | '));
  for (const prompt of near.slice(0, 3)) assert.ok(!uiCompanion(prompt), prompt);
});
test('interface requests still plan it (recall >= 0.85)', () => {
  const should = [
    'lit build a landing page for my product', 'lit create a dashboard for sales', 'lit redesign the settings screen', 'lit make a marketing site',
    'lit build the pricing page', 'lit add a dark theme to the settings page', 'lit fix the button styles in the navbar', 'lit landing page for my bakery',
    'lit polish the card components on the home page', 'lit make the signup form responsive', 'lit fix the css grid on mobile', 'lit build a design system with tokens and components',
    'lit update the layout of the checkout page', 'lit create a React component for the date picker', 'lit improve the accessibility of the modal', 'lit restyle the data table in the admin ui',
    'lit change the website header colour', 'lit design a wireframe for the onboarding', 'lit tidy the report page', 'lit revamp the frontend',
  ];
  const missed = should.filter((prompt) => !uiCompanion(prompt));
  assert.ok(1 - missed.length / should.length >= 0.85, missed.join(' | '));
});

test('X12 lit, lit-loop, litwork or lit-hijack at the end works like at the start; the words before it are the task', () => {
  const cases = [['fix the parser lit', 'lit-loop'], ['fix the parser lit-loop', 'lit-loop'], ['add a flag litwork', 'litwork'],
    ['take over the stuck session lit-hijack', 'lit-hijack'], ['fix the parser LIT.', 'lit-loop'], ['로그인 버튼 고쳐줘 lit!', 'lit-loop']];
  for (const [text, route] of cases) {
    const hit = detectRoute(text);
    assert.equal(hit?.route, route, text);
    assert.equal(hit.trailing, true, text);
    assert.ok(text.startsWith(hit.task.trim()) && hit.task.trim().length > 0, text);
  }
  for (const text of ['see lit-plan.md', 'the lit word in `lit`', 'a literal']) assert.equal(detectRoute(text), null, text);
});
