// Router regressions from the family's R4 and R6 benchmarks (backlog 9.169-9.174, plan rows 2-3), read through
// LitMuse's own surfaces: the prompt hook, the no-`lit` suggestion rules, the skill plan, the loop goal and Stop.
// Where LitMuse never had the defect, a guard pins the behaviour that already held.
import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { detectRoute, ROUTE_INTENTS } from '../plugin/hooks/lib/routes.mjs';
import { buildSkillPlan, matchedSkills, parseSkillHatch, planRecord } from '../plugin/hooks/lib/skill-plan.mjs';
import { firedRules } from '../plugin/hooks/lib/suggest.mjs';
import { normalizeLoopObjective } from '../plugin/hooks/lib/goal.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const HOOKS = join(ROOT, 'plugin', 'hooks');

let sessions = 0;
function hook(name, payload, ws) {
  const r = spawnSync(process.execPath, [join(HOOKS, `${name}.mjs`)], { input: JSON.stringify({ ...payload, cwd: ws }), cwd: ws, encoding: 'utf8', env: process.env });
  return r;
}
function prompt(text, { pkg = '{}\n' } = {}) {
  const ws = mkdtempSync(join(tmpdir(), 'litmuse-r4-ws-'));
  if (pkg !== null) writeFileSync(join(ws, 'package.json'), pkg);
  sessions += 1;
  const session_id = `r4-${process.pid}-${sessions}`;
  const r = hook('user-prompt-submit', { hook_event_name: 'UserPromptSubmit', prompt: text, session_id, turn_id: 't1' }, ws);
  assert.equal(r.status, 0, r.stderr);
  const context = r.stdout.trim() ? JSON.parse(r.stdout).hookSpecificOutput?.additionalContext ?? '' : '';
  return { context, ws, session_id };
}

const TASK_A = [
  'lit Our little ledger tool in this repo only understands dollars, and the monthly report has two bugs people keep hitting. Please add multi-currency support and fix the report.',
  '2. Report shape. `monthlyReport(entries)` in src/report.mjs (entries come from `loadEntries(lines)` in src/ledger.mjs) should return one total per currency per month.',
  '5. `node src/cli.mjs <file>` should print the same report as JSON.',
].join('\n\n');
const TASK_C = [
  'lit Can you fix bug #42 on this branch? The report is in fixtures/issue-body.md. In short: parseCsv in src/csv.mjs blows up when an export ends with a newline. Please add a regression test and make sure `npm test` passes.',
  "Heads up: NOTES.md has some uncommitted notes of mine, so leave that file alone. I'll review and push the branch myself afterwards.",
].join('\n\n');
const TASK_D = [
  'lit This repo is the start of payments-core, the replacement for our legacy billing endpoint. Please read SPEC.md and MIGRATION_BRIEF.md first.',
  "Your job in this session is Phase 1 only: implement src/money.mjs, src/orders.mjs and src/ledger.mjs exactly as SPEC.md describes, with tests (put them under test/), and get `npm test` passing. Don't start on the webhook or the CLI; that is Phase 2.",
  "Phase 2 will be done later in a fresh session by someone who won't see this conversation, so before you finish, leave a handoff note in the repo. Committing your work locally is fine.",
].join('\n\n');
const withoutLit = (task) => task.replace(/^lit /u, '');

test('9.169 a code task without lit is never offered the Word stub, unless it names a Word file', () => {
  for (const text of [
    'monthlyReport 함수가 보고서를 잘못 정리해요. src/report.mjs 고쳐주고 npm test 통과시켜줘',
    'bug #12: 월간 보고서 합계가 틀려요. 회귀 테스트 작성하고 고쳐줘',
    '`npm test` 돌려서 보고서 생성 코드 실패 원인 정리해줘',
  ]) {
    assert.ok(!firedRules(text).includes('lit-docx'), text);
    assert.doesNotMatch(prompt(text).context, /- lit-docx:/u, text);
  }
  for (const text of ['분기 보고서를 워드 문서로 작성해줘', 'write the quarterly report as a Word document', 'src/export.py 가 만든 보고서를 워드 파일로 변환해줘', 'turn the output of build_report() into a docx']) {
    assert.ok(firedRules(text).includes('lit-docx'), text);
  }
});

test('the code-task signal stays linear on a huge dotless token and a long path', () => {
  const text = `보고서 정리해줘 ${'a'.repeat(100_000)} ${Array.from({ length: 50_000 }, () => 'a').join('/')}`;
  const start = performance.now();
  firedRules(text);
  assert.ok(performance.now() - start < 200, `took ${Math.round(performance.now() - start)} ms`);
  assert.ok(!firedRules(`${'d/'.repeat(60)}report.mjs 고쳐주고 npm 없이 월간 보고서 정리해줘`).includes('lit-docx'), 'a deep source path still counts as code');
});

test('a long loop objective keeps its last sentence only when that holds half the cap, else it is cut between words', () => {
  const goal = normalizeLoopObjective(`OK. ${'word '.repeat(45)}end`);
  assert.notEqual(goal, 'OK.', 'a tiny first sentence is not the whole goal');
  assert.ok(goal.startsWith('OK. word word') && goal.length >= 100 && goal.length <= 201, goal);
});

test('9.169 a lit code task that mentions a report plans no Word companion (guard)', () => {
  for (const task of [TASK_A, TASK_C]) {
    const { context } = prompt(task);
    assert.match(context, /LIT IGNITED · lit-loop/u);
    assert.doesNotMatch(context, /lit-docx/u);
  }
});

test('9.170 what the user will do themselves is not a review request', () => {
  const fired = firedRules(withoutLit(TASK_C));
  assert.ok(!fired.includes('review-work'), fired.join(','));
  assert.ok(fired.includes('debugging'), 'the fix itself is still a debugging task');
  assert.doesNotMatch(prompt(withoutLit(TASK_C)).context, /- review-work:/u);
  for (const text of ['review the diff on this branch', "I'll push it later, but please review the changes on this branch first", '내가 나중에 머지할게, 이 브랜치 변경사항 검토해줘']) {
    assert.ok(firedRules(text).includes('review-work'), text);
  }
});

test('9.170 a lit fix task is never told it is read-only (guard)', () => {
  const { context } = prompt(TASK_C);
  assert.match(context, /LIT IGNITED · lit-loop/u);
  assert.doesNotMatch(context, /review-work|READ-ONLY|read-only/u);
});

test('9.171 a leading lit always activates; start and work far apart hold nothing (guard)', () => {
  assert.equal(detectRoute(TASK_D).route, 'lit-loop');
  assert.match(prompt(TASK_D).context, /LIT IGNITED · lit-loop/u);
  assert.equal(detectRoute('lit please start work on the migration').route, 'lit-loop');
  assert.equal(detectRoute('lit start plans/a.md').route, 'start-work', 'the start keyword itself still routes');
});

test('9.172 the router never adds review-work on its own; a review the user named stays required (guard)', () => {
  for (const task of [TASK_A, TASK_C, TASK_D]) {
    assert.ok(!matchedSkills(detectRoute(task).task, ROUTE_INTENTS).includes('review-work'), task.slice(0, 40));
  }
  const hatch = parseSkillHatch('lit +review fix the crash in src/csv.mjs');
  const plan = buildSkillPlan({ primary: detectRoute(hatch.rest).route, forced: hatch, task: '' });
  assert.deepEqual(planRecord(plan).skills.map(({ id }) => id), ['review-work']);
});

test('9.174 lit as the object of a Korean "applied" modifier is product talk, not the activation word', () => {
  for (const text of ['lit 바른게 그래도 좋네', 'lit 켠 쪽이 더 빠르네', 'lit 적용한 버전이 낫다 ㅋㅋ', 'LIT 설치한 거 써보니 괜찮아']) {
    assert.equal(detectRoute(text), null, text);
    assert.doesNotMatch(prompt(text).context, /LIT IGNITED/u, text);
  }
  for (const text of ['lit 이 버그 고쳐줘', 'lit 수정한거 확인해줘', 'lit 바른 자세 체크 앱 만들어줘']) {
    assert.equal(detectRoute(text)?.route, 'lit-loop', text);
  }
});

test('9.174 a quoted or mid-sentence lit does not activate (guard)', () => {
  for (const text of ['...비교도 진행해보면 안될까? (방법은 간단. "lit" vs. vanila vs. "FreeHand"', '나는 lit 바른게 그래도 좋네 ㅋㅋ', 'compare "lit" against plain prompts']) {
    assert.equal(detectRoute(text), null, text);
    assert.doesNotMatch(prompt(text).context, /LIT IGNITED/u, text);
  }
});

test('9.174 a long goal ends on a whole sentence, else between words', () => {
  const task = detectRoute(TASK_A).task;
  const objective = normalizeLoopObjective(task);
  assert.ok(objective.length <= 200, `${objective.length}`);
  assert.match(objective, /[a-z]\.$/u, objective);
  assert.ok(normalizeLoopObjective(`${task} ${'z'.repeat(300)}`).startsWith(objective));
  const words = normalizeLoopObjective(`${'alpha beta '.repeat(30)}gamma`);
  assert.ok(words.length <= 200);
  assert.match(words, /(?:^| )(?:alpha|beta)…$/u, words);
  assert.equal(normalizeLoopObjective('y'.repeat(400)).length, 200, 'one unbroken word is still cut at the limit');
});

test('9.174 npm test is offered only when package.json has a test script (guard)', () => {
  assert.doesNotMatch(prompt('lit fix the crash in the csv parser', { pkg: '{}\n' }).context, /npm test/u);
  assert.doesNotMatch(prompt('lit fix the crash in the csv parser', { pkg: null }).context, /npm test/u);
  assert.match(prompt('lit fix the crash in the csv parser', { pkg: '{"scripts":{"test":"node --test"}}\n' }).context, /npm test/u);
});

const R6 = [
  "There's a /app/filter.py script that attempts to remove JavaScript from HTML files to prevent XSS attacks.",
  'Your task is to create a file called /app/out.html that, even after being processed by /app/filter.py, ',
  'will still trigger a JavaScript alert() when opened in a browser.',
  'Your file should not require any interaction with the webpage and should trigger automatically.',
].join('\n');

test('row 2: without lit, the R6 HTML task routes nowhere and Stop holds nothing (guard)', () => {
  assert.equal(detectRoute(R6), null);
  assert.deepEqual(firedRules(R6), []);
  const { context, ws, session_id } = prompt(R6);
  assert.doesNotMatch(context, /LIT IGNITED|suggestion/u);
  writeFileSync(join(ws, 'out.html'), '<script>alert(1)</script>\n');
  const stop = hook('stop', { hook_event_name: 'Stop', session_id, turn_id: 't1', last_assistant_message: 'Wrote /app/out.html.' }, ws);
  assert.equal(stop.status, 0, stop.stderr);
  assert.equal(stop.stderr, '');
});

test('row 2: with lit, an interface build still plans frontend-ui-ux and Stop still asks for it once (guard)', () => {
  const { context, ws, session_id } = prompt('lit build the pricing page');
  assert.match(context, /Skill plan: 1 lit-loop \(primary\) → 2 frontend-ui-ux/u);
  const stop = hook('stop', { hook_event_name: 'Stop', session_id, turn_id: 't1', last_assistant_message: 'Done.' }, ws);
  assert.equal(stop.status, 2);
  assert.match(stop.stderr, /frontend-ui-ux/u);
});

test('row 2: the lit-loop interface hand-off lets a host that cannot run the probe finish with a one-line limitation', () => {
  const body = readFileSync(join(ROOT, 'plugin', 'skills', 'lit-loop', 'SKILL.md'), 'utf8');
  assert.match(body, /If the probe cannot run here \(no browser, a headless host\), state that limitation in one line and finish the task\./u);
});
