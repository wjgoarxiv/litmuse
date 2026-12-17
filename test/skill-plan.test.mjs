import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { detectRoute, ROUTE_INTENTS } from '../plugin/hooks/lib/routes.mjs';
import * as skillPlanLib from '../plugin/hooks/lib/skill-plan.mjs';
import { buildSkillPlan, matchedSkills, parseSkillHatch, skillPlanContext, skillPlanLine } from '../plugin/hooks/lib/skill-plan.mjs';

const COMPANION_CAP = skillPlanLib.COMPANION_CAP;

const HOOKS = join(dirname(fileURLToPath(import.meta.url)), '..', 'plugin', 'hooks');
const noCopies = () => ({ HOME: mkdtempSync(join(tmpdir(), 'litmuse-plan-home-')), XDG_CONFIG_HOME: mkdtempSync(join(tmpdir(), 'litmuse-plan-cfg-')) });

function planFor(prompt, env = noCopies()) {
  const hatch = parseSkillHatch(prompt);
  const hit = detectRoute(hatch ? hatch.rest : prompt);
  const companions = hatch ? [] : matchedSkills(hit.task, ROUTE_INTENTS);
  return buildSkillPlan({ primary: hit.route, companions, forced: hatch, task: hit.task, env });
}

test('a task that matches several skills gets a plan: primary first, companions in cascade order', () => {
  const plan = planFor('lit build a dashboard page with a chart of the experiment data');
  assert.deepEqual(plan.entries.map((e) => e.id), ['lit-loop', 'frontend-ui-ux', 'lit-scientific-visualization']);
  const ko = planFor('lit 실험 데이터 그래프랑 시스템 구성도 그려서 정리해줘');
  assert.deepEqual(ko.entries.map((e) => e.id), ['lit-loop', 'lit-scientific-visualization', 'lit-diagram-drawer']);
});

test('a plain prompt stays one route with no plan block', () => {
  assert.equal(planFor('lit add a --shout flag with a test'), null);
  assert.equal(planFor('lit 이 함수 테스트 먼저 써 줘'), null);
});

test('quoted text, code spans and fences match nothing', () => {
  assert.equal(planFor('lit fix the typo in "a chart of the experiment data"'), null);
  assert.equal(planFor('lit rename `plotChartData` and `drawDiagram` in the loader'), null);
  assert.equal(planFor('lit fix this\n```\nplot the experiment data as a chart\n```'), null);
});

test('a moved skill that is not installed is named once with its install line', () => {
  const plan = planFor('lit 실험 데이터 그래프랑 시스템 구성도 그려서 정리해줘');
  const line = skillPlanLine(plan);
  assert.match(line, /^Skill plan: 1 lit-loop \(primary\) → 2 lit-scientific-visualization \(not installed: muse skills install .*variants\/litmuse\/lit-scientific-visualization --scope user\) → 3 lit-diagram-drawer \(not installed\)$/);
  assert.equal((line.match(/muse skills install/g) ?? []).length, 1, 'one install line per family');
  assert.doesNotMatch(skillPlanContext(plan), /Catalog[^\n]*lit-pptx/, 'the catalog lists installed skills only');
});

test('an installed moved skill is offered by its id and joins the catalog', () => {
  const env = noCopies();
  for (const id of ['frontend-ui-ux', 'lit-scientific-visualization', 'lit-pptx']) {
    mkdirSync(join(env.XDG_CONFIG_HOME, 'muse', 'skills', id), { recursive: true });
    writeFileSync(join(env.XDG_CONFIG_HOME, 'muse', 'skills', id, 'SKILL.md'), '---\nname: x\n---\n');
  }
  const plan = planFor('lit build a dashboard page with a chart of the experiment data', env);
  assert.equal(skillPlanLine(plan), 'Skill plan: 1 lit-loop (primary) → 2 frontend-ui-ux → 3 lit-scientific-visualization');
  assert.match(skillPlanContext(plan, env), /Catalog \(installed here\):[^\n]*lit-pptx — a finished \.pptx deck/);
});

test('a risky design ask puts lit-crucible first among the companions', () => {
  const plan = planFor('lit redesign the landing page, plot the measured results as a chart and draw an architecture diagram');
  assert.equal(plan.entries[1].id, 'lit-crucible');
});

test('lit-crucible joins large design asks in both languages, never an explain request', () => {
  assert.equal(planFor('lit migrate the billing service to the new queue').entries[1].id, 'lit-crucible');
  assert.equal(planFor('lit 결제 시스템 아키텍처 재설계해줘').entries[1].id, 'lit-crucible');
  assert.equal(planFor('lit explain the architecture of this repo'), null);
});

test('the escape hatch forces exactly the named plan and strips the + words from the route', () => {
  const plan = planFor('lit +viz +ui +crucible tidy the report page');
  assert.deepEqual(plan.entries.map((e) => e.id), ['lit-loop', 'lit-scientific-visualization', 'frontend-ui-ux', 'lit-crucible']);
  assert.equal(plan.forced, true);
  assert.match(skillPlanContext(plan), /keep it exactly, add nothing and drop nothing/);
  const odd = planFor('lit +zzz +plan add a flag');
  assert.deepEqual(odd.entries.map((e) => e.id), ['lit-loop', 'lit-plan']);
  assert.match(skillPlanContext(odd), /Ignored unknown plan names: \+zzz\./);
});

test('a read-only primary never gains a companion that can write', () => {
  const plan = planFor('lit review the landing page redesign and the chart of experiment data');
  assert.ok(!plan || plan.entries.every((e) => ['review-work', 'lit-crucible', 'litresearch'].includes(e.id)));
  const forced = planFor('lit +ui +research review this branch');
  assert.deepEqual(forced.entries.map((e) => e.id), ['review-work', 'litresearch']);
  assert.ok(forced.dropped.some((d) => d.id === 'frontend-ui-ux' && /read-only/.test(d.why)));
});

// --- A3 every fitting skill joins; each planned skill is required ------------------------------------------

test('A3 a bare lit plans lit-loop with every fitting skill, deliverables included', () => {
  const plan = planFor('lit 이 데이터를 예쁜 그래프와 피피티로 표현하고 싶어');
  assert.deepEqual(plan.entries.map((e) => e.id), ['lit-loop', 'lit-pptx', 'lit-scientific-visualization']);
  const big = planFor('lit redesign the landing page, plot the measured results as a chart and draw an architecture diagram');
  assert.deepEqual(big.entries.map((e) => e.id), ['lit-loop', 'lit-crucible', 'frontend-ui-ux', 'lit-scientific-visualization', 'lit-diagram-drawer']);
  assert.deepEqual(big.dropped, [], 'no three-skill cap');
  assert.equal(planFor('lit plan a dashboard page with a chart of the experiment data').entries[0].id, 'lit-plan', 'a workflow route keeps its lead');
});

test('A3 companions are cut only above 8, and each cut is named', () => {
  const ten = ['lit-crucible', 'lit-pptx', 'lit-docx', 'lit-diagram-drawer', 'lit-schematic', 'lit-scientific-visualization', 'frontend-ui-ux', 'visual-qa', 'readme-studio', 'litresearch'];
  const plan = buildSkillPlan({ primary: 'lit-loop', companions: ten, env: noCopies() });
  assert.equal(plan.entries.length, 1 + COMPANION_CAP);
  assert.equal(COMPANION_CAP, 8);
  assert.deepEqual(plan.dropped.map((d) => d.id), ['readme-studio', 'litresearch']);
  const text = skillPlanContext(plan, noCopies());
  assert.match(text, /Left out: readme-studio \(over 8 companions\)\./);
  assert.ok(Buffer.byteLength(text) <= 3000, `${Buffer.byteLength(text)} bytes`);
});

test('A3 the plan block says every planned skill is required: load it or write SKIP', () => {
  const text = skillPlanContext(planFor('lit 이 데이터를 예쁜 그래프와 피피티로 표현하고 싶어'), noCopies());
  assert.match(text, /required/);
  assert.match(text, /`SKIP <skill>: <reason>`/);
  assert.doesNotMatch(text, /candidates the hook matched, not orders/);
});

test('the prompt hook appends the plan block to a full activation and records the ids', () => {
  const ws = mkdtempSync(join(tmpdir(), 'litmuse-plan-ws-'));
  const env = { ...process.env, ...noCopies(), XDG_STATE_HOME: mkdtempSync(join(tmpdir(), 'litmuse-plan-state-')) };
  const run = (prompt, sid) => spawnSync(process.execPath, [join(HOOKS, 'user-prompt-submit.mjs')], {
    input: JSON.stringify({ hook_event_name: 'UserPromptSubmit', prompt, session_id: sid, turn_id: 't1', cwd: ws }), cwd: ws, encoding: 'utf8', env,
  });
  const multi = JSON.parse(run('lit build a dashboard page with a chart of the experiment data', 'plan-a').stdout);
  const text = multi.hookSpecificOutput.additionalContext;
  assert.match(text, /<litmuse-skill-plan>\nSkill plan: 1 lit-loop \(primary\) → 2 frontend-ui-ux[^\n]* → 3 lit-scientific-visualization/);
  assert.doesNotMatch(text, /experiment data/, 'nothing from the prompt is echoed');
  const plain = JSON.parse(run('lit add a --shout flag with a test', 'plan-b').stdout);
  assert.doesNotMatch(plain.hookSpecificOutput.additionalContext, /skill-plan/);
});

test('the word architecture or 설계 alone is no risky design ask', () => {
  for (const prompt of ['lit fix the typo in the architecture notes', 'lit draw an architecture diagram', 'lit 설계 문서 오타 고쳐줘', 'lit add arm64 to the architecture list']) {
    assert.ok(!planFor(prompt)?.entries.some((e) => e.id === 'lit-crucible'), prompt);
  }
  for (const prompt of ['lit design the architecture of the sync service', 'lit change the plugin architecture', 'lit 동기화 서버 설계해줘', 'lit 플러그인 아키텍처 바꿔줘']) {
    assert.equal(planFor(prompt).entries[1].id, 'lit-crucible', prompt);
  }
});

test('one activation never says "load no other skill" beside a plan that requires companions', () => {
  const ws = mkdtempSync(join(tmpdir(), 'litmuse-plan-ws-'));
  const env = { ...process.env, ...noCopies(), XDG_STATE_HOME: mkdtempSync(join(tmpdir(), 'litmuse-plan-state-')) };
  const context = (prompt, sid) => JSON.parse(spawnSync(process.execPath, [join(HOOKS, 'user-prompt-submit.mjs')], {
    input: JSON.stringify({ hook_event_name: 'UserPromptSubmit', prompt, session_id: sid, turn_id: 't1', cwd: ws }), cwd: ws, encoding: 'utf8', env,
  }).stdout).hookSpecificOutput.additionalContext;
  const planned = context('lit build the pricing page', 'conflict-a');
  assert.match(planned, /Every skill in this plan is required/);
  assert.doesNotMatch(planned, /load no other skill/);
  assert.match(planned, /load only the skills the skill plan below names/);
  assert.match(context('lit add a --shout flag with a test', 'conflict-b'), /load no other skill/);
});
