import './home.mjs';
// A session whose folder is LitMuse's own install folder must not leave `.litmuse/` state there: the installer reads
// any extra file under the stage folder as a change made by hand and then refuses to update.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { ROOT, walk } from './helpers.mjs';
import { paths } from '../lib/paths.mjs';
import { stageBundle, stageState } from '../lib/bundle.mjs';
import { appendLedger } from '../plugin/hooks/lib/common.mjs';
import { emptyStack, writeStack } from '../plugin/hooks/lib/workflow-stack.mjs';
import { writeGoalRecord } from '../plugin/hooks/lib/goal.mjs';
import { writeSnapshot } from '../plugin/hooks/lib/handoff-snapshot.mjs';
import { putNextStep } from '../plugin/hooks/lib/next-step.mjs';

const HOOKS = join(ROOT, 'plugin', 'hooks');
const STATE_HOME = mkdtempSync(join(tmpdir(), 'litmuse-own-state-'));

function runHook(hooksDir, name, payload, cwd) {
  const r = spawnSync(process.execPath, [join(hooksDir, `${name}.mjs`)], {
    input: JSON.stringify({ session_id: 'own-1', turn_id: 't1', cwd, ...payload }),
    cwd,
    encoding: 'utf8',
    env: { ...process.env, XDG_STATE_HOME: STATE_HOME },
  });
  // The stop hook may refuse (exit 2) while a planning route has no plan; a crash is what must not happen.
  assert.ok(r.status === 0 || r.status === 2, `${name}: ${r.stderr}`);
}

const everyHook = (hooksDir, cwd) => {
  runHook(hooksDir, 'session-start', { source: 'startup' }, cwd);
  runHook(hooksDir, 'user-prompt-submit', { prompt: 'lit plan a tiny todo app' }, cwd);
  runHook(hooksDir, 'post-tool-use', { tool_name: 'write_file', tool_input: { path: 'a.txt' } }, cwd);
  runHook(hooksDir, 'pre-compact', {}, cwd);
  runHook(hooksDir, 'stop', {}, cwd);
  runHook(hooksDir, 'session-end', {}, cwd);
};

test('hooks run in the stage folder leave it as the installer wrote it', () => {
  const p = paths(process.env);
  stageBundle(p);
  assert.equal(stageState(p).state, 'owned');
  const before = walk(p.stage).sort();
  everyHook(HOOKS, p.stage);
  everyHook(HOOKS, join(p.stage, 'skills'));
  assert.deepEqual(walk(p.stage).sort(), before, 'no state folder appeared in the stage folder');
  assert.equal(stageState(p).state, 'owned', 'the installer still sees its own files');
});

test('hooks run in a copy of the plugin folder write no state there', () => {
  const pkg = mkdtempSync(join(tmpdir(), 'litmuse-own-copy-'));
  try {
    cpSync(join(ROOT, 'plugin'), join(pkg, 'plugin'), { recursive: true });
    const before = walk(pkg).sort();
    everyHook(join(pkg, 'plugin', 'hooks'), join(pkg, 'plugin'));
    everyHook(join(pkg, 'plugin', 'hooks'), join(pkg, 'plugin', 'skills'));
    assert.deepEqual(walk(pkg).sort(), before);
  } finally {
    rmSync(pkg, { recursive: true, force: true });
  }
});

function everyWriter(cwd) {
  const payload = { cwd, session_id: 'own-2' };
  appendLedger(payload, { event: 'x' });
  writeStack(cwd, 'own-2', emptyStack('own-2'));
  writeGoalRecord(cwd, 'consent', { x: 1 });
  writeSnapshot(payload);
  putNextStep(payload, 'plans/x.md');
}

function withPlan(cwd) {
  mkdirSync(join(cwd, 'plans'), { recursive: true });
  writeFileSync(join(cwd, 'plans', 'x.md'), '# x\n');
}

test('every state writer refuses a folder inside the install folder', () => {
  const cwd = join(paths(process.env).stage, 'writers');
  withPlan(cwd);
  const before = walk(cwd).sort();
  everyWriter(cwd);
  assert.deepEqual(walk(cwd).sort(), before);
});

test('an ordinary workspace keeps its state', () => {
  const ws = mkdtempSync(join(tmpdir(), 'litmuse-own-ws-'));
  try {
    withPlan(ws);
    runHook(HOOKS, 'user-prompt-submit', { prompt: 'lit plan a tiny todo app' }, ws);
    everyWriter(ws);
    const after = walk(ws);
    for (const dir of ['ledger', 'workflow-stack', 'goal', 'handoff', 'adhd']) {
      assert.ok(after.some((f) => f.startsWith(join('.litmuse', dir, ''))), `${dir} written: ${after.join(', ')}`);
    }
  } finally {
    rmSync(ws, { recursive: true, force: true });
  }
});
