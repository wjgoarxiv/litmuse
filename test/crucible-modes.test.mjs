import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { crucibleMode, crucibleNote } from '../plugin/hooks/lib/crucible-mode.mjs';
import { sessionPath } from '../plugin/hooks/lib/common.mjs';
import { applyStackEvent, readStack } from '../plugin/hooks/lib/workflow-stack.mjs';

// lit-crucible has three jobs, picked from what exists: the pre-planning packet, a premortem of a plan with no ticked
// row, and a mid-run check of a run or a plan with ticked rows. These tests drive the real hook scripts.

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const HOOKS = join(ROOT, 'plugin', 'hooks');
const SKILLS = join(ROOT, 'plugin', 'skills');
const STATE_HOME = mkdtempSync(join(tmpdir(), 'litmuse-crucible-state-'));
const ENV = { ...process.env, XDG_STATE_HOME: STATE_HOME };

function hook(name, payload, cwd) {
  const r = spawnSync(process.execPath, [join(HOOKS, `${name}.mjs`)], { input: JSON.stringify(payload), cwd, encoding: 'utf8', env: ENV, timeout: 60_000 });
  let ctx = '';
  try { ctx = JSON.parse(r.stdout).hookSpecificOutput.additionalContext; } catch { ctx = ''; }
  return { code: r.status, stderr: r.stderr, ctx };
}
let n = 0;
const prompt = (ws, sid, text) => hook('user-prompt-submit', { prompt: text, session_id: sid, turn_id: `t${n += 1}`, cwd: ws }, ws);
const stop = (ws, sid, extra = {}) => hook('stop', { session_id: sid, turn_id: 'stop', cwd: ws, ...extra }, ws);
const state = (ws, sid) => JSON.parse(readFileSync(sessionPath(ws, sid, ENV), 'utf8'));
const saved = (ws, sid) => (existsSync(sessionPath(ws, sid, ENV)) ? state(ws, sid) : null);

const FRESH = '- [ ] 1. Build\n- [ ] 2. Docs\n';
const HALF = '- [x] 1. Build\n- [ ] 2. Docs\n';
const plan = (rows, status = 'approved') => `# Plan\n\nStatus: ${status}\n\n## Todos\n\n${rows}\n## Done when\n\ncheck: \`node check.mjs\`\n`;
function workspace(plans = { 'p.md': FRESH }) {
  const ws = realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-crucible-')));
  mkdirSync(join(ws, 'plans'));
  for (const [name, rows] of Object.entries(plans)) writeFileSync(join(ws, 'plans', name), plan(rows));
  writeFileSync(join(ws, 'check.mjs'), 'process.exit(0);\n');
  return ws;
}
const openPlans = (ws) => readdirSync(join(ws, 'plans')).map((name) => `plans/${name}`);

// --- the mode, read from what exists ----------------------------------------------------------------------

test('no plan, or a brief of its own, is the pre-planning packet', () => {
  const none = mkdtempSync(join(tmpdir(), 'litmuse-crucible-none-'));
  assert.equal(crucibleMode({ task: '', cwd: none, openPlans: () => [] }).mode, 'packet');
  const ws = workspace();
  assert.equal(crucibleMode({ task: 'the billing queue migration', cwd: ws, openPlans }).mode, 'packet');
  assert.equal(crucibleMode({ task: 'redesign the plan for the billing queue so it survives a restart', cwd: ws, openPlans }).mode, 'packet');
  assert.equal(crucibleMode({ task: '이 결제 시스템 재설계 허점 찾아줘', cwd: ws, openPlans }).mode, 'packet');
});

test('a plan with no ticked row is a premortem, with ticked rows or a run it is a mid-run check', () => {
  const fresh = workspace();
  assert.deepEqual(['premortem', 'plans/p.md'], [crucibleMode({ task: '', cwd: fresh, openPlans }).mode, crucibleMode({ task: '', cwd: fresh, openPlans }).plan]);
  assert.equal(crucibleMode({ task: 'premortem please', cwd: fresh, openPlans }).mode, 'premortem');
  assert.equal(crucibleMode({ task: '이 계획 점검해줘', cwd: fresh, openPlans }).mode, 'premortem');
  const half = workspace({ 'p.md': HALF });
  assert.equal(crucibleMode({ task: '', cwd: half, openPlans }).mode, 'mid-run');
  const run = crucibleMode({ task: '', cwd: fresh, runPlan: 'plans/p.md', openPlans });
  assert.deepEqual([run.mode, run.running], ['mid-run', true]);
});

test('a plan path in the prompt wins, then the run, then the plan waiting for a yes, then the only open plan', () => {
  const ws = workspace({ 'a.md': FRESH, 'b.md': HALF, 'c.md': FRESH });
  assert.equal(crucibleMode({ task: 'plans/b.md', cwd: ws, runPlan: 'plans/a.md', asked: { plan: 'plans/c.md' }, openPlans }).plan, 'plans/b.md');
  assert.equal(crucibleMode({ task: '', cwd: ws, runPlan: 'plans/a.md', asked: { plan: 'plans/c.md' }, openPlans }).plan, 'plans/a.md');
  assert.equal(crucibleMode({ task: '', cwd: ws, asked: { plan: 'plans/c.md' }, openPlans }).plan, 'plans/c.md');
  const two = crucibleMode({ task: '', cwd: ws, openPlans });
  assert.equal(two.mode, 'ask');
  assert.equal(two.plans.length, 3);
  assert.equal(crucibleMode({ task: 'review plans/c.md', cwd: ws, openPlans }).plan, 'plans/c.md');
});

test('a plan path counts however it is written, and a named plan that cannot be read is reported, never swapped', () => {
  const ws = workspace({ 'p.md': FRESH, 'z.md': FRESH });
  mkdirSync(join(ws, 'sub'));
  const forms = ['`plans/p.md`', '@plans/p.md', '[plans/p.md]', '**plans/p.md**', `${ws}/plans/p.md`, 'plans/p.md를 점검해줘', 'check plans/p.md.'];
  for (const form of forms) assert.equal(crucibleMode({ task: form, cwd: ws, openPlans }).plan, 'plans/p.md', form);
  assert.equal(crucibleMode({ task: '../plans/p.md', cwd: join(ws, 'sub'), root: ws, openPlans }).plan, 'plans/p.md');
  writeFileSync(join(ws, 'plans', 'notes.md'), '# Notes\n\nNothing to tick.\n');
  for (const task of ['plans/nope.md', 'plans/notes.md', '../elsewhere/plans/p.md', '/etc/plans/p.md']) {
    const found = crucibleMode({ task, cwd: ws, openPlans });
    assert.equal(found.mode, 'missing', task);
    assert.match(crucibleNote(found, '/x/ref.md'), /not found|no task rows/);
  }
  // A brief of its own that only mentions a path stays a brief.
  assert.equal(crucibleMode({ task: 'redesign how plans/nope.md is parsed and validated', cwd: ws, openPlans }).mode, 'packet');
});

test('premortem, mid-run and check-in select a plan only when nothing but pointing words is left', () => {
  const ws = workspace();
  for (const task of ['a daily check-in feature for the mobile app', 'premortem for a new billing export', 'mid-run retries for the sync worker']) {
    assert.equal(crucibleMode({ task, cwd: ws, openPlans }).mode, 'packet', task);
  }
  for (const task of ['premortem', 'mid-run check', 'check-in please']) assert.notEqual(crucibleMode({ task, cwd: ws, openPlans }).mode, 'packet', task);
});

test('a named plan that is not found gets one line, no other plan and no demand for a new plan file', () => {
  const ws = workspace();
  const r = prompt(ws, 'm1', 'lit crucible plans/nope.md');
  assert.match(r.ctx, /LIT IGNITED · lit-crucible · plan not found/);
  assert.match(r.ctx, /plans\/nope\.md/);
  assert.doesNotMatch(r.ctx, /plan premortem of plans\/p\.md|planning turn/);
  assert.equal(stop(ws, 'm1').code, 0);
  assert.deepEqual(readdirSync(join(ws, 'plans')), ['p.md']);
});

test('1: a judging turn leaves no older lit-plan gate or skill-plan hold that blocks its Stop', () => {
  for (const [name, text, plans] of [['named', 'lit crucible plans/p.md', { 'p.md': FRESH }], ['ask', 'lit crucible', { 'p.md': FRESH, 'q.md': HALF }], ['missing', 'lit crucible plans/zz.md', { 'p.md': FRESH }]]) {
    const ws = workspace(plans);
    prompt(ws, `s-${name}`, 'lit plan a landing page for my bakery');
    assert.ok(saved(ws, `s-${name}`)?.skillPlan, 'the planning turn carries companion skills');
    assert.equal(stop(ws, `s-${name}`, { last_assistant_message: 'Which colours do you prefer?' }).code, 0);
    prompt(ws, `s-${name}`, text);
    const closing = stop(ws, `s-${name}`, { last_assistant_message: 'lit crucible\nNothing serious found.' });
    assert.equal(closing.code, 0, `${name}: ${closing.stderr}`);
  }
});

test('2: short questions and checks about the plan or run judge it; briefs of their own stay packets', () => {
  const ws = workspace();
  for (const task of ['문제없어?', '진행 상황이 어때요?', '이 계획 괜찮을까요?', '위험 없는지 확인해주세요', 'check the plan for risks', 'is this plan any good?', 'how is the run going?', 'review the plan', 'is it ok to continue?', '이 계획 괜찮아?', '진행 상황 점검해줘', '현재 계획 검토해줘', '이 계획 문제점 있는지 봐줘', '이대로 시작해도 돼?']) {
    assert.equal(crucibleMode({ task, cwd: ws, openPlans }).mode, 'premortem', task);
  }
  for (const task of ['상태관리 위험 점검', '문제은행 리스크 검토해줘', '리뷰기능 문제점 찾아줘', '시작페이지 리스크 검토해줘', '리뷰사이트 문제점 찾아줘', '도서 리뷰 문제점 찾아줘', '맞춤 추천 리스크 검토', 'a theme', 'plan a wedding', 'a daily check-in feature for the mobile app', 'premortem for a new billing export', 'this release', 'should we split billing', 'mid-run retries for the importer', '결제 내보내기 기능 새로 만들기', 'hotel check-in flow redesign', 'review workflow for new hires', 'a risk dashboard']) {
    assert.equal(crucibleMode({ task, cwd: ws, openPlans }).mode, 'packet', task);
  }
  assert.equal(crucibleMode({ task: `is this plan any good? ${'x'.repeat(80)}`, cwd: ws, openPlans }).mode, 'packet', 'longer than 80 characters');
});

test('3: a plan that is not found is reported in every spelling of its path; an existing one is found', () => {
  const ws = workspace();
  for (const task of ['`plans/no.md`', '"plans/no.md"', "'plans/no.md'", '<plans/no.md>', '[plans/no.md]', '**plans/no.md**', '@plans/no.md', 'premortem of plans/no.md', 'check plans/no.md for risks', '`plans/no.md`를 점검해줘']) {
    assert.equal(crucibleMode({ task, cwd: ws, openPlans }).mode, 'missing', task);
  }
  assert.equal(crucibleMode({ task: 'plan:plans/p.md', cwd: ws, openPlans }).plan, 'plans/p.md');
});

test('4: a 200 KB prompt with no spaces after the route word is read in under 100 ms', () => {
  const ws = workspace();
  const blob = randomBytes(150_000).toString('base64');
  const started = process.hrtime.bigint();
  const found = crucibleMode({ task: blob, cwd: ws, openPlans });
  const ms = Number(process.hrtime.bigint() - started) / 1e6;
  assert.equal(found.mode, 'packet');
  assert.ok(ms < 100, `${ms.toFixed(1)} ms`);
});

test('6: the notes hold only until the verdict is given, and name the work that follows it', () => {
  const mid = crucibleNote({ mode: 'mid-run', plan: 'plans/p.md', running: true }, '/x/ref.md');
  assert.match(mid, /until the verdict is given/i);
  assert.match(mid, /same turn/);
  assert.doesNotMatch(mid, /tick no row/);
  assert.match(crucibleNote({ mode: 'premortem', plan: 'plans/p.md' }, '/x/ref.md'), /until the answer is given/i);
});

test('the note names the mode, the plan and the reference; the packet has none', () => {
  const ref = '/x/references/premortem.md';
  assert.match(crucibleNote({ mode: 'premortem', plan: 'plans/p.md' }, ref), /plan premortem of plans\/p\.md.*\/x\/references\/premortem\.md/s);
  assert.match(crucibleNote({ mode: 'mid-run', plan: 'plans/p.md', running: true }, ref), /mid-run check of plans\/p\.md.*CONTINUE, FIX or STOP.*read-only/s);
  assert.match(crucibleNote({ mode: 'ask', plans: ['plans/a.md', 'plans/b.md'], more: 2 }, ref), /plans\/a\.md, plans\/b\.md and 2 more.*one question/s);
  assert.equal(crucibleNote({ mode: 'packet' }, ref), null);
});

// --- the hooks -------------------------------------------------------------------------------------------

test('lit crucible on a fresh plan is a premortem turn, not a planning turn, and the Stop hook asks for no plan file', () => {
  const ws = workspace();
  const r = prompt(ws, 'c1', 'lit crucible');
  assert.match(r.ctx, /LIT IGNITED · lit-crucible · plan premortem/);
  assert.match(r.ctx, /Crucible mode: plan premortem of plans\/p\.md/);
  assert.doesNotMatch(r.ctx, /planning turn|plans\/<slug>\.md exists/);
  assert.notEqual(saved(ws, 'c1')?.route, 'lit-plan', 'no lit-plan route, so no plan-file gate');
  const closing = stop(ws, 'c1', { last_assistant_message: 'lit crucible · plan premortem · plans/p.md\nNothing serious found.' });
  assert.equal(closing.code, 0, closing.stderr);
  assert.deepEqual(readdirSync(join(ws, 'plans')), ['p.md']);
});

test('lit crucible on a half-done plan, or in a running session, is a mid-run check and keeps the run on top', () => {
  const half = workspace({ 'p.md': HALF });
  assert.match(prompt(half, 'c2', 'lit crucible').ctx, /LIT IGNITED · lit-crucible · mid-run check[\s\S]*Crucible mode: mid-run check of plans\/p\.md/);
  const ws = workspace();
  prompt(ws, 'c3', 'lit start plans/p.md');
  assert.equal(state(ws, 'c3').run.status, 'active');
  const r = prompt(ws, 'c3', 'lit crucible');
  assert.match(r.ctx, /mid-run check of plans\/p\.md \(the run of this session\)/);
  const after = state(ws, 'c3');
  assert.equal(after.run.status, 'active');
  assert.equal(after.route, 'start-work', 'the Stop hook keeps driving the run after the check');
  const frames = readStack(ws, 'c3').frames;
  assert.deepEqual(frames.map((f) => f.skill), ['start-work']);
  assert.equal(stop(ws, 'c3').code, 2, 'the run goes on after the answer');
});

test('several open plans and no path ask which one; a path or a brief of its own does not', () => {
  const ws = workspace({ 'a.md': FRESH, 'b.md': HALF });
  const ask = prompt(ws, 'c4', 'lit crucible');
  assert.match(ask.ctx, /LIT IGNITED · lit-crucible · which plan/);
  assert.match(ask.ctx, /plans\/[ab]\.md, plans\/[ab]\.md/);
  assert.match(prompt(ws, 'c5', 'lit crucible plans/a.md').ctx, /plan premortem of plans\/a\.md/);
  const brief = prompt(ws, 'c6', 'lit crucible redesign the billing queue so it survives a restart').ctx;
  assert.match(brief, /LIT IGNITED · lit-crucible\*\*/);
  assert.doesNotMatch(brief, /Crucible mode/);
});

test('with no plan at all the packet turn is as before', () => {
  const ws = realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-crucible-none-')));
  const r = prompt(ws, 'c7', 'lit crucible');
  assert.match(r.ctx, /LIT IGNITED · lit-crucible\*\*/);
  assert.doesNotMatch(r.ctx, /Crucible mode/);
});

test('a repeat in the same session names the plan again, and a later lit plan still gets its full contract', () => {
  const ws = workspace();
  prompt(ws, 'c8', 'lit crucible');
  const again = prompt(ws, 'c8', 'lit crucible');
  assert.match(again.ctx, /LIT IGNITED/);
  assert.match(again.ctx, /plan premortem of plans\/p\.md/);
  const planning = prompt(ws, 'c8', 'lit plan a cache layer');
  assert.match(planning.ctx, /This is a planning turn: write only under plans\//);
  assert.equal(state(ws, 'c8').route, 'lit-plan');
  assert.equal(stop(ws, 'c8', { last_assistant_message: 'One thing first.\n\n**Which cache store should it use?**' }).code, 0, 'a turn that ends on a question waits, bold or not');
  assert.equal(stop(ws, 'c8').code, 2, 'the lit-plan gate still holds a planning turn with no plan file');
});

test('a packet beside a running plan behaves as before: lit continue goes back to start-work and Stop holds the run', () => {
  const ws = workspace();
  prompt(ws, 'k1', 'lit start plans/p.md');
  const packet = prompt(ws, 'k1', 'lit crucible moving the billing queue to a new broker');
  assert.doesNotMatch(packet.ctx, /Crucible mode/);
  assert.deepEqual(readStack(ws, 'k1').frames.map((f) => [f.skill, f.status]), [['start-work', 'paused'], ['lit-crucible', 'active']]);
  const back = prompt(ws, 'k1', 'lit continue');
  assert.match(back.ctx, /resuming `start-work`|already active/);
  assert.equal(state(ws, 'k1').route, 'start-work');
  assert.equal(state(ws, 'k1').run.status, 'active');
  assert.equal(stop(ws, 'k1').code, 2, 'Stop still holds the run with rows open');
});

test('a check of another plan leaves the active run, its route and the stack as they were; lit continue and Stop go on', () => {
  const ws = workspace({ 'p.md': FRESH, 'q.md': FRESH });
  prompt(ws, 'k2', 'lit start plans/p.md');
  const before = JSON.stringify(readStack(ws, 'k2').frames.map((f) => [f.skill, f.status]));
  const r = prompt(ws, 'k2', 'lit crucible plans/q.md');
  assert.match(r.ctx, /plan premortem of plans\/q\.md/);
  assert.equal(state(ws, 'k2').route, 'start-work');
  assert.equal(state(ws, 'k2').run.plan, 'plans/p.md');
  assert.equal(JSON.stringify(readStack(ws, 'k2').frames.map((f) => [f.skill, f.status])), before, 'no frame is opened');
  const again = prompt(ws, 'k2', 'lit continue');
  assert.equal(state(ws, 'k2').route, 'start-work');
  assert.ok(again.ctx.length > 0);
  assert.equal(stop(ws, 'k2').code, 2);
});

test('a judging turn leaves no frame, pause or route that a later lit plan or lit continue trips over', () => {
  const ws = workspace();
  prompt(ws, 'k3', 'lit plan a cache layer');
  const frames = JSON.stringify(readStack(ws, 'k3').frames);
  prompt(ws, 'k3', 'lit crucible');
  assert.equal(JSON.stringify(readStack(ws, 'k3').frames), frames);
  assert.notEqual(state(ws, 'k3').route, 'lit-plan', 'the lit-plan gate does not apply to the check');
  assert.equal(stop(ws, 'k3').code, 0);
  assert.equal(state(ws, 'k3').pauseRequested, false);
  assert.match(prompt(ws, 'k3', 'lit plan a queue').ctx, /This is a planning turn/);
  const idle = workspace({ 'p.md': HALF });
  prompt(idle, 'k4', 'lit crucible plans/p.md and what could stop it');
  assert.notEqual(saved(idle, 'k4')?.pauseRequested, true);
});

test('the stack opens a side frame for lit-crucible over a running plan, as it did before the premortem', () => {
  const at = new Date('2026-12-20T10:00:00Z');
  const base = applyStackEvent({ version: 1, sessionId: 's', frames: [], history: [] }, { type: 'start', skill: 'start-work' }, at).stack;
  const next = applyStackEvent(base, { type: 'start', skill: 'lit-crucible' }, at).stack;
  assert.deepEqual(next.frames.map((f) => [f.skill, f.role, f.status]), [['start-work', 'spine', 'paused'], ['lit-crucible', 'side', 'active']]);
});

// --- the stuck-row offer ----------------------------------------------------------------------------------

const OFFER = /mid-run check/;
function running(rows = '- [ ] 1. Build\n- [ ] 2. Docs\n') {
  const ws = workspace({ 'p.md': rows });
  prompt(ws, 'o1', 'lit start plans/p.md');
  return ws;
}
const setRows = (ws, rows) => writeFileSync(join(ws, 'plans', 'p.md'), plan(rows));

test('the second nudge for an unchanged row offers the check once; the first nudge and the inbox do not', () => {
  const ws = running();
  const first = stop(ws, 'o1');
  const second = stop(ws, 'o1');
  const third = stop(ws, 'o1');
  assert.equal(first.code, 2);
  assert.doesNotMatch(first.stderr, OFFER);
  assert.match(second.stderr, /No row changed since the last stop/);
  assert.match(second.stderr, OFFER);
  assert.match(second.stderr, /plugin:litmuse:lit-crucible/);
  assert.match(third.stderr, /could not move past row 1/);
  assert.doesNotMatch(third.stderr, OFFER);
});

test('the offer is silent while rows are being ticked, and comes once per row', () => {
  const ws = running('- [ ] 1. Build\n- [ ] 2. Docs\n- [ ] 3. Ship\n');
  assert.doesNotMatch(stop(ws, 'o1').stderr, OFFER);
  setRows(ws, '- [x] 1. Build\n- [ ] 2. Docs\n- [ ] 3. Ship\n');
  assert.doesNotMatch(stop(ws, 'o1').stderr, OFFER);
  setRows(ws, '- [x] 1. Build\n- [x] 2. Docs\n- [ ] 3. Ship\n');
  assert.doesNotMatch(stop(ws, 'o1').stderr, OFFER);
  assert.match(stop(ws, 'o1').stderr, OFFER, 'row 3 did not move across two nudges');
  // The same row again after the plan changed elsewhere: the budget resets, the offer for row 3 stays spent.
  setRows(ws, '- [x] 1. Build\n- [x] 2. Docs\n- [ ] 3. Ship\n- [ ] 4. Tell\n');
  assert.doesNotMatch(stop(ws, 'o1').stderr, OFFER);
  assert.doesNotMatch(stop(ws, 'o1').stderr, OFFER);
});

test('the offer is remembered per row number, for every offered row; rewording the row brings no new offer', () => {
  const ws = running('- [ ] 1. Build\n- [ ] 2. Docs\n');
  stop(ws, 'o1');
  assert.match(stop(ws, 'o1').stderr, OFFER, 'row 1');
  setRows(ws, '- [ ] 1. Build the thing properly\n- [ ] 2. Docs\n');
  stop(ws, 'o1');
  assert.doesNotMatch(stop(ws, 'o1').stderr, OFFER, 'a reworded row 1 is still row 1');
  setRows(ws, '- [x] 1. Build the thing properly\n- [ ] 2. Docs\n');
  stop(ws, 'o1');
  assert.match(stop(ws, 'o1').stderr, OFFER, 'row 2');
  setRows(ws, '- [ ] 1. Build the thing properly\n- [x] 2. Docs\n');
  stop(ws, 'o1');
  assert.doesNotMatch(stop(ws, 'o1').stderr, OFFER, 'row 1 was offered before, though row 2 was offered after it');
});

// --- the text ---------------------------------------------------------------------------------------------

const read = (...parts) => readFileSync(join(ROOT, ...parts), 'utf8');

test('the skill names the three modes and keeps its description; the detail sits in a reference', () => {
  const skill = read('plugin', 'skills', 'lit-crucible', 'SKILL.md');
  assert.match(skill, /## Three jobs, one skill/);
  for (const word of ['Pre-planning packet', 'Plan premortem', 'Mid-run check', 'CONTINUE', 'FIX', 'STOP', 'references/premortem.md']) assert.ok(skill.includes(word), word);
  assert.match(skill, /^description: "Pressure-test a brief before planning: risks, failure modes\."$/m);
  const ref = read('plugin', 'skills', 'lit-crucible', 'references', 'premortem.md');
  for (const word of ['25 lines or fewer', 'Nothing serious found', 'Stop if you see', 'BLOCKED: <', 'litmuse/lit-verifier', 'Do not tick a row', 'Changed mid-run', 'decide yourself']) assert.ok(ref.toLowerCase().includes(word.toLowerCase()), word);
  assert.ok(existsSync(join(SKILLS, 'lit-crucible', 'references', 'adversarial-workflow.md')));
  const flat = ref.replace(/\s+/g, ' ');
  assert.match(flat, /close by itself when no other row is open[\s\S]*final report/, 'D');
  assert.match(flat, /instead of ending the turn to ask/, 'D');
  assert.match(flat, /`Changed mid-run: <why>` as an indented line[\s\S]*`BLOCKED: <the decision>` as an indented line[\s\S]*column zero/, '5');
  assert.match(flat, /`yes` starts the plan as it is now[\s\S]*apply 1 and 2/, 'E');
  assert.match(flat, /`CONTINUE`[\s\S]*only when this session's run is active[\s\S]*otherwise report the verdict and start nothing/, 'H');
});

test('lit-plan offers the premortem on one optional line, and start-work names the two moments', () => {
  assert.match(read('plugin', 'skills', 'lit-plan', 'SKILL.md'), /eight or more rows, or a push, publish, migration or delete row[^\n]*`lit crucible plans\/<slug>\.md`/);
  const work = read('plugin', 'skills', 'start-work', 'SKILL.md').replace(/\s+/g, ' ');
  assert.doesNotMatch(work, /`lit crucible`/, 'model-facing text names the skill to load, not a typed command');
  assert.match(work, /lit-crucible skill[\s\S]*?plugin:litmuse:lit-crucible[\s\S]*?`CONTINUE`, `FIX` or `STOP`[\s\S]*?just before a step that would be hard to undo[\s\S]*?a fact the plan leaned on turns out wrong/);
  assert.match(work, /second nudge/);
});

test('the docs say so in English and Korean, and the changelog has the entry', () => {
  assert.match(read('docs', 'reference.md'), /premortem[\s\S]*mid-run/i);
  assert.match(read('docs', 'reference_ko-KR.md'), /프리모템|사전 부검/);
  assert.match(read('CHANGELOG.md').split('\n## 1.1.7')[0], /lit crucible[\s\S]*CONTINUE[\s\S]*second nudge/i);
});
