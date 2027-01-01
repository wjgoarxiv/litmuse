// H02 / C12: the card's stage map moves on from its entry stage. The hooks send `move` events from what PostToolUse
// already sees: a lit-loop test written (RED), source made to pass (GREEN), the tests run (VERIFY); a lit-plan saved;
// a start-work row ticked; a review lane's reviewer spawned. Everything runs through the real hook scripts.
import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readStack } from '../plugin/hooks/lib/workflow-stack.mjs';

const HOOKS = join(dirname(fileURLToPath(import.meta.url)), '..', 'plugin', 'hooks');
const ENV = { ...process.env, XDG_STATE_HOME: mkdtempSync(join(tmpdir(), 'litmuse-moves-state-')) };

function hook(name, payload, ws) {
  const r = spawnSync(process.execPath, [join(HOOKS, `${name}.mjs`)], { input: JSON.stringify({ cwd: ws, ...payload }), cwd: ws, encoding: 'utf8', env: ENV, timeout: 60_000 });
  assert.equal(r.status, 0, r.stderr);
}
let turns = 0;
const prompt = (ws, sid, text) => hook('user-prompt-submit', { prompt: text, session_id: sid, turn_id: `t${turns += 1}` }, ws);
const after = (ws, sid, tool_name, tool_input) => hook('post-tool-use', { session_id: sid, tool_name, tool_input }, ws);
const top = (ws, sid) => readStack(ws, sid).frames.at(-1);

function workspace() {
  const ws = realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-moves-')));
  for (const dir of ['plans', 'src', 'test']) mkdirSync(join(ws, dir));
  writeFileSync(join(ws, 'package.json'), JSON.stringify({ scripts: { test: 'node --test' } }));
  return ws;
}

test('H02 a lit-loop moves PIN -> RED -> GREEN -> VERIFY from the writes and the test run', () => {
  const ws = workspace();
  prompt(ws, 'loop', 'lit-loop fix the parser');
  assert.equal(top(ws, 'loop').stage, 'PIN');
  after(ws, 'loop', 'write_file', { path: 'src/parser.mjs', content: 'x' });
  assert.equal(top(ws, 'loop').stage, 'PIN', 'source before a test is not RED');
  after(ws, 'loop', 'write_file', { path: 'test/parser.test.mjs', content: 'x' });
  assert.equal(top(ws, 'loop').stage, 'RED');
  after(ws, 'loop', 'edit_file', { path: join(ws, 'src', 'parser.mjs'), old_string: 'x', new_string: 'y' });
  assert.equal(top(ws, 'loop').stage, 'GREEN');
  after(ws, 'loop', 'bash', { command: 'npm test' });
  assert.equal(top(ws, 'loop').stage, 'VERIFY');
});

test('H02 a saved lit-plan finishes its frame; a ticked start-work row moves the count', () => {
  const ws = workspace();
  prompt(ws, 'plan', 'lit plan a cache layer');
  writeFileSync(join(ws, 'plans', 'cache.md'), '# Cache\n\nStatus: approved\n\n## Todos\n\n- [ ] 1. One\n- [ ] 2. Two\n');
  after(ws, 'plan', 'write_file', { path: 'plans/cache.md', content: 'x' });
  const saved = top(ws, 'plan');
  assert.equal(saved.skill, 'lit-plan');
  assert.equal(saved.done, true);
  assert.equal(saved.ref?.plan, 'plans/cache.md');
  prompt(ws, 'plan', 'lit start plans/cache.md');
  writeFileSync(join(ws, 'plans', 'cache.md'), '# Cache\n\nStatus: approved\n\n## Todos\n\n- [x] 1. One\n- [ ] 2. Two\n');
  after(ws, 'plan', 'edit_file', { path: 'plans/cache.md', old_string: '- [ ] 1.', new_string: '- [x] 1.' });
  const work = top(ws, 'plan');
  assert.equal(work.skill, 'start-work');
  assert.deepEqual([work.stage, work.n, work.total, work.unit], ['work', 1, 2, 'task']);
});

test('a written plan records its blocked rows beside the count, the number only, and drops it when none is left', () => {
  const ws = workspace();
  const plan = join(ws, 'plans', 'p.md');
  const save = (...rows) => {
    writeFileSync(plan, `# P\n\nStatus: approved\n\n## Todos\n\n${rows.join('\n')}\n`);
    after(ws, 'held', 'edit_file', { path: 'plans/p.md', old_string: 'x', new_string: 'y' });
    const { n, total, blocked } = top(ws, 'held');
    return [n, total, blocked];
  };
  writeFileSync(plan, '# P\n\nStatus: approved\n\n## Todos\n\n- [ ] 1. One\n');
  prompt(ws, 'held', 'lit start plans/p.md');
  assert.deepEqual(save('- [x] 1. One', '  BLOCKED: old', '- [ ] 2. Two', '  BLOCKED: the quiet key', '- [ ] 3. Three', '  - IMPOSSIBLE: no such host', '- [ ] F1. Four'), [1, 4, 2]);
  assert.ok(!readFileSync(join(ws, '.litmuse', 'workflow-stack', 'held.json'), 'utf8').includes('quiet key'), 'the reason stays in the plan');
  assert.deepEqual(save('- [x] 1. One', '- [ ] 2. Two', '  write `BLOCKED: x` when stuck', '- [ ] 3. Three', '- [ ] F1. Four'), [1, 4, undefined]);
});

test('H02 a review lane is marked running when its reviewer is spawned', () => {
  const ws = workspace();
  prompt(ws, 'rev', 'lit review the diff');
  assert.equal(top(ws, 'rev').stage, 'review');
  after(ws, 'rev', 'subagent_spawn', { subagent_type: 'litmuse/reviewer', objective: 'security lane: check the diff for secrets' });
  assert.equal(top(ws, 'rev').verdicts.security, 'running');
});

test('backlog 9.186 c: when a run closes, its start-work frame leaves the work stage', () => {
  const ws = workspace();
  writeFileSync(join(ws, 'ok.mjs'), 'process.exit(0);\n');
  writeFileSync(join(ws, 'plans', 'p.md'), '# P\n\nStatus: approved\n\n## Todos\n\n- [x] 1. One\n\n## Done when\n\ncheck: `node ok.mjs`\n');
  prompt(ws, 'end', 'lit start plans/p.md');
  assert.equal(top(ws, 'end').stage, 'work');
  spawnSync(process.execPath, [join(HOOKS, 'stop.mjs')], { input: JSON.stringify({ cwd: ws, session_id: 'end', turn_id: 'stop' }), cwd: ws, encoding: 'utf8', env: ENV });
  const frame = top(ws, 'end');
  assert.equal(frame.stage, 'done');
  assert.equal(frame.done, true);
});
