// R12 `litmuse why "<prompt>"` and X14 (a refused, existing or only-asked-about deliverable is not run as a skill).
import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { matchedSkills } from '../plugin/hooks/lib/skill-plan.mjs';
import { ROUTE_INTENTS } from '../plugin/hooks/lib/routes.mjs';

const BIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'litmuse.mjs');
const STATE = mkdtempSync(join(tmpdir(), 'litmuse-why-state-'));
const why = (...args) => spawnSync(process.execPath, [BIN, 'why', ...args], { encoding: 'utf8', env: { ...process.env, XDG_STATE_HOME: STATE } });

test('X14 a deliverable the prompt refuses, already has or only asks about plans no slides skill', () => {
  const skills = (text) => matchedSkills(text, ROUTE_INTENTS);
  for (const text of ['PPT 말고 워드 보고서로 정리해줘', 'no slides, just a summary', '예전에 만든 발표자료 내용 요약해줘', '피피티 만들 수 있어?',
    'summarise the deck I made last week', 'without a deck, write me a memo']) {
    assert.ok(!skills(text).includes('lit-pptx'), text);
  }
  assert.ok(skills('make a 12-slide keynote').includes('lit-pptx'));
  assert.ok(skills('발표자료 10장 만들어줘').includes('lit-pptx'));
});

test('R12 why names the route, the rule and the runner-up, and writes nothing', () => {
  const before = readdirSync(STATE).map((n) => [n, statSync(join(STATE, n)).mtimeMs]);
  const r = why('lit fix the flaky test');
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^prompt: lit fix the flaky test$/m);
  assert.match(r.stdout, /^route: lit-loop$/m);
  assert.match(r.stdout, /^rule: /m);
  assert.match(r.stdout, /^runner-up: /m);
  assert.match(r.stdout, /^skill plan: /m);
  const deck = why('lit PPT 말고 보고서로 정리해줘');
  assert.doesNotMatch(deck.stdout, /lit-pptx/);
  assert.match(deck.stdout, /set aside: .*PPT/);
  const long = why(`lit ${'x'.repeat(300)}`);
  assert.equal(/^prompt: (.*)$/m.exec(long.stdout)[1].length, 80);
  assert.match(why('make slides about Q3').stdout, /^route: none \(no `lit` word\)/m);
  assert.deepEqual(readdirSync(STATE).map((n) => [n, statSync(join(STATE, n)).mtimeMs]), before, 'no state was written');
  assert.notEqual(why('').status, 0);
  assert.notEqual(why().status, 0);
});
