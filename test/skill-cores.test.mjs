import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT } from './helpers.mjs';
import { CORE_MAX_BYTES, CORES_MAX_BYTES, SKILL_CORES, coresBlock, decidedSkills, firstWriteReminder, writesFiles } from '../plugin/hooks/lib/skill-cores.mjs';
import { buildSkillPlan, planRecord } from '../plugin/hooks/lib/skill-plan.mjs';

// A `lit` plan carries a short working core of each cored companion and asks for one decision line
// (`Skills: <id> use | <id> skip: <reason>`). The turn-end check counts that line; the first file change of a planned
// turn runs and gets one reminder beside it, never a refusal.
const HOOKS = join(ROOT, 'plugin', 'hooks');
const homeEnv = () => {
  const home = mkdtempSync(join(tmpdir(), 'litmuse-cores-home-'));
  return { PATH: process.env.PATH, HOME: home, XDG_CONFIG_HOME: join(home, '.config'), XDG_STATE_HOME: join(home, '.state'), ...(process.env.TMPDIR ? { TMPDIR: process.env.TMPDIR } : {}) };
};
const plan = (companions, primary = 'lit-loop') => buildSkillPlan({ primary, companions, task: 'x', env: homeEnv() });

test('each core stays within its size and the whole set within its budget', () => {
  assert.deepEqual(Object.keys(SKILL_CORES).sort(), ['debugging', 'lit-crucible', 'lit-humanizer', 'litresearch', 'refactor', 'review-work', 'structural-search']);
  for (const [id, core] of Object.entries(SKILL_CORES)) assert.ok(Buffer.byteLength(core) <= CORE_MAX_BYTES, `${id} core is ${Buffer.byteLength(core)} B`);
  const all = coresBlock(plan(Object.keys(SKILL_CORES)));
  assert.ok(all, 'a plan of cored companions gets a cores block');
  const cores = all.split('\n').filter((line) => !line.startsWith('Before the first file change')).join('\n');
  assert.ok(Buffer.byteLength(cores) <= CORES_MAX_BYTES, `cores ${Buffer.byteLength(cores)} B`);
  assert.ok((all.match(/^Core of /gmu) ?? []).length >= 2);
});

test('the cores are factual, with no imperative framing', () => {
  for (const core of Object.values(SKILL_CORES)) assert.doesNotMatch(core, /\b(MUST|ALWAYS|NEVER|IMPORTANT|SYSTEM)\b/u);
});

test('the block asks for one decision line and carries each cored companion, review-work outside the line', () => {
  const text = coresBlock(plan(['litresearch', 'review-work']));
  assert.match(text, /Before the first file change, write one line `Skills: litresearch use` \(or `<id> skip: <reason>` for one that does not fit\)\. `use` means following its core below\. Reading and checks may come first\./u);
  assert.match(text, /^Core of litresearch:\n1\. /mu);
  assert.match(text, /^Core of review-work:\n1\. /mu);
  assert.equal(coresBlock(plan(['lit-pptx'])), null, 'a plan with no cored companion gets nothing');
  assert.deepEqual(planRecord(plan(['litresearch', 'review-work', 'lit-pptx'])).decide, ['litresearch']);
});

test('decision lines are read with or without the plugin prefix; skip settles any id, use only a cored one', () => {
  const got = decidedSkills('Working.\nSkills: debugging use | plugin:litmuse:refactor skip: nothing to restructure\n**Skills:** litresearch use | lit-commit use', ['debugging', 'litresearch']);
  assert.deepEqual([...got].sort(), ['debugging', 'litresearch', 'refactor']);
  assert.equal(decidedSkills('Skills: lit-commit use').size, 0, '`use` of a coreless companion settles nothing');
  assert.equal(decidedSkills('The skills: are listed below', ['debugging']).size, 0);
});

test('quoted `>` in a read-only command is not a write', () => {
  for (const command of ['grep -rn "=>" src', 'git log --format="%h -> %s"', "grep -n '>' x.py"]) assert.equal(writesFiles('bash', { command }), false, command);
  assert.equal(writesFiles('bash', { command: 'echo "x" > out.txt' }), true);
});

test('only file-changing calls count: writers, patches and editing shell; reads and checks never do', () => {
  for (const [tool, input] of [['write_file', { path: 'x.py' }], ['edit_file', { path: 'x.py' }], ['apply_patch', { patch: '*** Update File: x.py' }], ['delete_file', { path: 'x.py' }],
    ['bash', { command: "sed -i 's/a/b/' x.py" }], ['bash', { command: 'echo hi > out.txt' }], ['bash', { command: 'mv a b' }], ['exec_command', { cmd: 'cat x | tee y' }]]) {
    assert.equal(writesFiles(tool, input), true, `${tool} ${JSON.stringify(input)}`);
  }
  for (const [tool, input] of [['read_file', { path: 'x' }], ['search', { pattern: 'x' }], ['bash', { command: 'pytest -q' }], ['bash', { command: 'git status 2>&1' }], ['bash', { command: 'npm test > /dev/null' }],
    ['write_file', { path: '.litmuse/ledger/s.jsonl' }], ['bash', { command: 'echo note >> .litmuse/ledger/s.jsonl' }]]) {
    assert.equal(writesFiles(tool, input), false, `${tool} ${JSON.stringify(input)}`);
  }
});

test('the reminder fires once, only while a planned companion has no read_skill, and never refuses', () => {
  const record = { route: 'lit-loop', skillPlan: { skills: [{ id: 'litresearch', accept: ['plugin:litmuse:litresearch'] }], decide: ['litresearch'] } };
  const first = firstWriteReminder(record, 'write_file', { path: 'x.py' });
  assert.match(first.text, /this first file change went through/u);
  assert.match(first.text, /`Skills: litresearch use`/u);
  assert.equal(firstWriteReminder(first.state, 'write_file', { path: 'y.py' }), null, 'once per turn');
  assert.equal(firstWriteReminder(record, 'read_file', { path: 'x.py' }), null, 'a read never counts');
  assert.equal(firstWriteReminder({ ...record, skillsLoaded: ['plugin:litmuse:litresearch'] }, 'write_file', { path: 'x.py' }), null, 'a loaded skill is settled');
  assert.equal(firstWriteReminder({ ...record, route: null }, 'write_file', { path: 'x.py' }), null, 'no live route, no reminder');
  assert.equal(firstWriteReminder({ ...record, run: { status: 'active' } }, 'write_file', { path: 'x.py' }), null, 'a start-work run has its own guard');
  assert.ok(firstWriteReminder(record, 'bash', { command: "sed -i 's/a/b/' x.py" }), 'sed -i counts');
});

let n = 0;
const hook = (name, payload, ws, env) => spawnSync(process.execPath, [join(HOOKS, `${name}.mjs`)], { input: JSON.stringify({ cwd: ws, ...payload }), cwd: ws, env, encoding: 'utf8' });
const contextOf = (r) => {
  try { return JSON.parse(r.stdout).hookSpecificOutput?.additionalContext ?? ''; } catch { return ''; }
};

test('the real hooks: a lit plan with a cored companion carries its core; the first write runs with one reminder', () => {
  n += 1;
  const ws = mkdtempSync(join(tmpdir(), 'litmuse-cores-ws-'));
  const env = homeEnv();
  const sid = `cores-${n}`;
  const lit = contextOf(hook('user-prompt-submit', { hook_event_name: 'UserPromptSubmit', prompt: 'lit +debug the invoice total is wrong, fix it', session_id: sid, turn_id: 't1' }, ws, env));
  assert.match(lit, /^Core of debugging:\n1\. /mu);
  assert.match(lit, /`Skills: debugging use`/u);
  const read = hook('pre-tool-use', { hook_event_name: 'PreToolUse', tool_name: 'read_file', tool_input: { path: 'x.py' }, session_id: sid, turn_id: 't1' }, ws, env);
  assert.equal(read.status, 0, read.stderr);
  const write = { hook_event_name: 'PreToolUse', tool_name: 'write_file', tool_input: { path: 'x.py', content: 'x = 1\n' }, session_id: sid, turn_id: 't1' };
  const pre = hook('pre-tool-use', write, ws, env);
  assert.equal(pre.status, 0, `the write is never refused: ${pre.stderr}`);
  const post = (r = hook('post-tool-use', { ...write, hook_event_name: 'PostToolUse' }, ws, env)) => contextOf(r);
  assert.match(post(), /went through[^\n]*`Skills: debugging use`/u);
  assert.doesNotMatch(post(), /Skills: debugging use/u, 'once per turn');
  const plain = contextOf(hook('user-prompt-submit', { hook_event_name: 'UserPromptSubmit', prompt: 'the invoice total is wrong, debug it', session_id: `${sid}-plain`, turn_id: 't1' }, ws, env));
  assert.doesNotMatch(plain, /Core of |Skills: /u);
});

test('the Stop check counts a `Skills:` line as settled, and still asks once without one', () => {
  n += 1;
  const ws = mkdtempSync(join(tmpdir(), 'litmuse-cores-ws-'));
  const env = homeEnv();
  const sid = `cores-stop-${n}`;
  hook('user-prompt-submit', { hook_event_name: 'UserPromptSubmit', prompt: 'lit +debug +refactor the invoice total is wrong, fix it', session_id: sid, turn_id: 't1' }, ws, env);
  const settled = hook('stop', { session_id: sid, turn_id: 't1', last_assistant_message: 'Skills: debugging use | refactor skip: nothing to restructure\nFixed.' }, ws, env);
  assert.equal(settled.status, 0, settled.stderr);
  hook('user-prompt-submit', { hook_event_name: 'UserPromptSubmit', prompt: 'lit +debug the invoice total is wrong, fix it', session_id: `${sid}-b`, turn_id: 't1' }, ws, env);
  const open = hook('stop', { session_id: `${sid}-b`, turn_id: 't1', last_assistant_message: 'Fixed.' }, ws, env);
  assert.equal(open.status, 2);
  assert.match(open.stderr, /debugging/u);
});

test('after the first-write reminder, Stop asks for no cored companion', () => {
  n += 1;
  const ws = mkdtempSync(join(tmpdir(), 'litmuse-cores-ws-'));
  const env = homeEnv();
  const sid = `cores-after-${n}`;
  hook('user-prompt-submit', { hook_event_name: 'UserPromptSubmit', prompt: 'lit +debug the invoice total is wrong, fix it', session_id: sid, turn_id: 't1' }, ws, env);
  const write = { hook_event_name: 'PostToolUse', tool_name: 'write_file', tool_input: { path: 'x.py', content: 'x = 1\n' }, session_id: sid, turn_id: 't1' };
  assert.match(contextOf(hook('post-tool-use', write, ws, env)), /went through/u);
  const end = hook('stop', { session_id: sid, turn_id: 't1', last_assistant_message: 'Fixed.' }, ws, env);
  assert.equal(end.status, 0, end.stderr);
});

test('a plain prompt after a planned lit turn gets no reminder from the old plan', () => {
  n += 1;
  const ws = mkdtempSync(join(tmpdir(), 'litmuse-cores-ws-'));
  const env = homeEnv();
  const sid = `cores-stale-${n}`;
  hook('user-prompt-submit', { hook_event_name: 'UserPromptSubmit', prompt: 'lit +debug the invoice total is wrong, fix it', session_id: sid, turn_id: 't1' }, ws, env);
  hook('user-prompt-submit', { hook_event_name: 'UserPromptSubmit', prompt: 'thanks, now rename the variable', session_id: sid, turn_id: 't2' }, ws, env);
  const write = { hook_event_name: 'PostToolUse', tool_name: 'write_file', tool_input: { path: 'x.py', content: 'x = 1\n' }, session_id: sid, turn_id: 't2' };
  assert.doesNotMatch(contextOf(hook('post-tool-use', write, ws, env)), /Skills: /u);
});

test('a coreless companion gets no reminder, and a `Skills: … use` line does not settle it at Stop', () => {
  n += 1;
  const ws = mkdtempSync(join(tmpdir(), 'litmuse-cores-ws-'));
  const env = homeEnv();
  const sid = `cores-coreless-${n}`;
  assert.equal(planRecord(plan(['lit-commit'])).decide, undefined, 'no cored companion, nothing to decide');
  hook('user-prompt-submit', { hook_event_name: 'UserPromptSubmit', prompt: 'lit +commit tidy the invoice module and commit it', session_id: sid, turn_id: 't1' }, ws, env);
  const write = { hook_event_name: 'PostToolUse', tool_name: 'write_file', tool_input: { path: 'x.py', content: 'x = 1\n' }, session_id: sid, turn_id: 't1' };
  assert.doesNotMatch(contextOf(hook('post-tool-use', write, ws, env)), /Skills: /u);
  const used = hook('stop', { session_id: sid, turn_id: 't1', last_assistant_message: 'Skills: lit-commit use\nDone.' }, ws, env);
  assert.equal(used.status, 2, 'a `use` line does not stand in for loading a coreless skill');
  assert.match(used.stderr, /lit-commit/u);
});

test('the review core names the five lanes of the review skill', () => {
  const skill = readFileSync(join(ROOT, 'plugin', 'skills', 'review-work', 'SKILL.md'), 'utf8');
  const lanes = [...skill.matchAll(/^\| \d \| (\w+) \|/gmu)].map((m) => m[1]);
  assert.deepEqual(lanes, ['goal', 'qa', 'quality', 'security', 'context']);
  const line = SKILL_CORES['review-work'].split('\n').find((l) => l.startsWith('2.'));
  for (const lane of lanes) assert.match(line, new RegExp(`\\b${lane}\\b`), lane);
  assert.match(line, /correct/);
});
