import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sessionPath } from '../plugin/hooks/lib/common.mjs';
import { classifyCommand } from '../plugin/hooks/lib/shell-verdict.mjs';

// The run guard's friction fixes: a flat `while`/`until` wait loop that only reads runs, a project's own declared npm
// scripts run unless their name or body looks like a release, `lit clear` empties the parked list without refusing
// anything, and full lists still let covered reads and in-grant steps through.

const HERE = dirname(fileURLToPath(import.meta.url));
const HOOKS = join(HERE, '..', 'plugin', 'hooks');

const SCRIPTS = {
  test: 'node --test',
  'test:foo': 'node --test',
  foo: 'node foo.mjs',
  start: 'node start.mjs',
  ship: 'npm publish',
  'chain-ship': 'npm run ship',
  'chain-missing': 'npm run nope',
  hooked: 'node foo.mjs',
  prehooked: 'npm version patch',
  posted: 'node foo.mjs',
  postposted: 'git push origin main --tags',
  tagger: 'git tag v1 && node foo.mjs',
  ghrel: 'gh release create v1',
  cs: 'changeset publish',
  dist: 'npm dist-tag add p@1 latest',
  // References are followed three levels deep: c4 is read, d5 is one level too deep, so d1 is unresolvable.
  d1: 'npm run d2', d2: 'npm run d3', d3: 'npm run d4', d4: 'npm run d5', d5: 'node foo.mjs',
  c1: 'npm run c2', c2: 'npm run c3', c3: 'npm run c4', c4: 'node foo.mjs',
  deploy: 'node deploy.mjs',
  'check:version': 'node tools/check-version-lockstep.mjs',
  'version:check': 'node tools/check-version-lockstep.mjs',
  rv1: 'npm --version', rv2: 'npm -v && node foo.mjs', rv3: 'npm run check:version', rv4: 'npm run version:check',
  rv5: 'pnpm --version', rv6: 'npm-run-all foo c4', rv7: 'npm --loglevel warn run foo',
  rp1: 'npm version patch', rp2: 'pnpm -r publish', rp3: 'yarn npm publish', rp4: 'npm --silent publish',
  rp5: 'npm --registry https://r.example publish', rp6: 'npm --foo bar publish', rp7: 'git commit -m x',
  rp8: 'git reset --hard', rp9: 'git -C . config user.name x', rp10: 'gh -R o/r release create v1',
  rp11: 'npm-run-all foo ship', rp12: "npm-run-all 'lint:*'", rp13: 'npm --prefix ../outside run foo',
  rp14: 'pnpm --filter x build', rp15: 'npm -w packages/x test', rp16: 'node $npm_execpath run foo',
  rp17: 'npm --loglevel warn run ship', rp18: 'yarn run ship', rp19: 'changeset version',
  'bump-it': 'node foo.mjs',
};

function project({ testBody } = {}) {
  const ws = realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-friction-')));
  mkdirSync(join(ws, 'logs'));
  writeFileSync(join(ws, 'logs', 'run.log'), 'working\n');
  mkdirSync(join(ws, 'sub', 'foo-1'), { recursive: true });
  mkdirSync(join(ws, 'packages', 'x'), { recursive: true });
  mkdirSync(join(ws, 'src'));
  writeFileSync(join(ws, 'src', 'a.mjs'), 'x');
  writeFileSync(join(ws, 'package.json'), JSON.stringify({ name: 'p', scripts: { ...SCRIPTS, ...(testBody ? { test: testBody } : {}) } }));
  writeFileSync(join(ws, 'packages', 'x', 'package.json'), JSON.stringify({ name: 'x', scripts: { test: 'node --test', foo: 'node foo.mjs', ship: 'npm publish' } }));
  const out = realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-friction-out-')));
  writeFileSync(join(out, 'package.json'), JSON.stringify({ name: 'o', scripts: { foo: 'node foo.mjs' } }));
  const ctx = { cwd: ws, root: ws, roots: [], grants: [], charter: [], denied: { commands: [], paths: [] }, env: process.env };
  return { ws, out, ctx };
}

const verdict = (ctx, cmd) => {
  const v = classifyCommand(cmd, ctx);
  if (v.action === 'park') return v.held ? 'held' : v.tier;
  return v.action;
};
const expectAll = (ctx, cmds, want) => { for (const c of cmds) assert.equal(verdict(ctx, c), want, c); };

// --- (a) wait loops and ; read chains ------------------------------------------------------------------------

test('a flat until/while loop whose condition and body only read (or sleep) runs', () => {
  const { ws, ctx } = project();
  expectAll(ctx, [
    'until grep -q "done" logs/run.log; do sleep 30; done',
    `until grep -qE "done x|# exit" ${ws}/logs/run.log; do sleep 30; done`,
    'until test -f logs/run.log; do sleep 5; done',
    'while test -f logs/missing.log; do sleep 5; done',
    'until grep -q done logs/run.log 2>/dev/null; do sleep 2; echo waiting; done',
    'while true; do tail -n 1 logs/run.log; sleep 10; done',
  ], 'allow');
});

test('a wait loop that writes, runs a program, nests, expands or reads a secret keeps its old verdict', () => {
  const { ctx } = project();
  expectAll(ctx, [
    'until rm -rf x; do sleep 1; done',
    'until test -f a; do rm -rf *; done',
    'until node foo.mjs; do sleep 1; done',
    'until test -f a; do npm test; done',
    'while true; do echo hi > out.txt; done',
    'until test -f a; do until test -f b; do sleep 1; done; done',
    'until test -f a; do for f in src/*; do cat $f; done; done',
    'while ! grep -q done logs/run.log; do sleep 5; done',
    'until test -f a; do sed -i s/a/b/ src/a.mjs; done',
    'until test -f a; do touch src/new.txt; done',
  ], 'held');
  expectAll(ctx, ['until grep -q x $(cat f); do sleep 1; done', 'until test -f a; do sleep `echo 1`; done'], 'held');
  assert.equal(verdict(ctx, 'until cat .env; do sleep 1; done'), 'refuse');
  assert.equal(verdict(ctx, 'until test -f a; do cat ~/.ssh/id_rsa; done'), 'refuse');
});

test('a ; chain of reads, a cd followed by &&, and plain date forms run as reads', () => {
  const { ws, ctx } = project();
  expectAll(ctx, [
    'find . -type f -mmin -5 | head; echo ---; ls',
    `date -u +%H:%M; cd ${ws}/sub && ls -d foo-* 2>/dev/null`,
    'date -u', 'date -R', 'date +%s', 'date -u +%Y-%m-%dT%H:%M:%SZ',
  ], 'allow');
  expectAll(ctx, ['date 0101120026', 'date -s 12:00'], 'X');
  assert.equal(verdict(ctx, 'npm run foo; rm -rf x'), 'X');
});

// --- (b) npm scripts --------------------------------------------------------------------------------------------

test('npm test and a declared npm script run in the project, with -- arguments and through --prefix', () => {
  const { ctx } = project();
  expectAll(ctx, [
    'npm test', 'npm test -- --watch=false', 'npm run test:foo -- --grep x', 'npm run foo', 'npm run foo -- src/a.mjs',
    'npm run-script foo', 'npm run start', 'npm run c1', 'npm --prefix packages/x test', 'npm --prefix packages/x run foo',
  ], 'allow');
});

test('undeclared, release-shaped or release-bodied npm scripts, installs and outside folders still park', () => {
  const { ctx, out } = project();
  expectAll(ctx, [
    'npm run nope', 'npm run', 'npm install', 'npm ci', 'npm exec x', 'npm link', 'npm publish', 'npm version patch',
    'npm --prefix /tmp test', `npm --prefix ${out} run foo`,
    'npm run deploy', 'npm run bump-it', 'npm run ship', 'npm run chain-ship', 'npm run chain-missing',
    'npm run hooked', 'npm run posted', 'npm run tagger', 'npm run ghrel', 'npm run cs', 'npm run dist', 'npm run d1',
    'npm --prefix packages/x run ship', 'npm run foo -- ../../elsewhere/x.mjs', 'npm run foo extra',
  ], 'X');
  assert.equal(verdict(ctx, 'npm run foo -- .env'), 'refuse', 'a secret after -- is still refused');
});

test('script bodies: a release subcommand or word after npm/pnpm/yarn, git and gh releases, and unfollowable calls park; version reads run', () => {
  const { ctx } = project();
  expectAll(ctx, ['npm run rv1', 'npm run rv2', 'npm run rv3', 'npm run rv4', 'npm run rv5', 'npm run rv6', 'npm run rv7'], 'allow');
  expectAll(ctx, Array.from({ length: 19 }, (_, i) => `npm run rp${i + 1}`), 'X');
});

test('npm test whose body publishes parks; the plan check still runs as written', () => {
  const { ctx } = project({ testBody: 'npm publish && node --test' });
  assert.equal(verdict(ctx, 'npm test'), 'X');
  assert.equal(verdict({ ...ctx, check: 'npm test' }, 'npm test'), 'allow');
});

// --- (c) lit clear and (d) full lists, through the real hooks ----------------------------------------------------

function hook(name, payload, cwd) {
  const r = spawnSync(process.execPath, [join(HOOKS, `${name}.mjs`)], { input: JSON.stringify(payload), cwd, encoding: 'utf8', env: process.env, timeout: 60_000 });
  let ctx = '';
  try { ctx = JSON.parse(r.stdout).hookSpecificOutput.additionalContext; } catch { ctx = ''; }
  return { code: r.status, stdout: r.stdout, stderr: r.stderr, ctx };
}
let n = 0;
const prompt = (ws, sid, text) => { n += 1; return hook('user-prompt-submit', { prompt: text, session_id: sid, turn_id: `t${n}`, cwd: ws }, ws); };
const stop = (ws, sid) => hook('stop', { session_id: sid, turn_id: 'stop', cwd: ws }, ws);
const bash = (ws, sid, command) => hook('pre-tool-use', { tool_name: 'bash', tool_input: { command }, session_id: sid, cwd: ws }, ws);
const state = (ws, sid) => {
  try { return JSON.parse(readFileSync(sessionPath(ws, sid), 'utf8')); } catch { return null; }
};
const PLAN = '# Plan\n\nStatus: approved\n\n## Todos\n\n- [ ] 1. Build\n- [ ] 2. Docs\n';
function runWorkspace() {
  const { ws } = project();
  mkdirSync(join(ws, 'plans'));
  mkdirSync(join(ws, '.git'));
  writeFileSync(join(ws, 'ok.mjs'), 'process.exit(0);\n');
  writeFileSync(join(ws, 'plans', 'p.md'), PLAN);
  return ws;
}

test('lit clear drops the parked and held steps, refuses nothing, and the same step can park again', () => {
  const ws = runWorkspace();
  prompt(ws, 'cl1', 'lit start plans/p.md');
  bash(ws, 'cl1', 'git push origin a');
  bash(ws, 'cl1', 'printf %s $HELD_ONE');
  assert.equal(state(ws, 'cl1').run.parked.length, 2);
  const r = prompt(ws, 'cl1', 'lit clear');
  assert.match(r.ctx, /Cleared 2 parked steps? with `lit clear`; none ran and none is refused\./);
  const run = state(ws, 'cl1').run;
  assert.equal(run.parked.length, 0);
  assert.deepEqual(run.denied.commands, [], 'lit clear refuses nothing');
  const again = bash(ws, 'cl1', 'git push origin a');
  assert.notEqual(again.code, 0);
  assert.match(again.stderr + again.stdout, /parked this step/, 'the cleared step parks again instead of being refused');
  assert.equal(state(ws, 'cl1').run.parked.length, 1);
  assert.match(prompt(ws, 'cl1', 'lit 비우기').ctx, /Cleared 1 parked step with `lit clear`/);
  assert.match(prompt(ws, 'cl1', 'lit clear').ctx, /Nothing was parked, so `lit clear` cleared nothing\./);
});

test('lit deny is unchanged: it drops the steps and keeps refusing them', () => {
  const ws = runWorkspace();
  prompt(ws, 'cl2', 'lit start plans/p.md');
  bash(ws, 'cl2', 'git push origin a');
  assert.match(prompt(ws, 'cl2', 'lit deny').ctx, /Dropped 1 parked step/);
  assert.match(bash(ws, 'cl2', 'git push origin a').stderr, /the user answered `lit deny` to this exact step/);
});

test('lit clear with no run clears 0 and starts nothing; the wrap-up names it after lit deny', () => {
  const none = runWorkspace();
  const r = prompt(none, 'cl3', 'lit clear');
  assert.match(r.ctx, /no start-work run is open in this session, so `lit clear` cleared 0 parked steps/);
  assert.doesNotMatch(r.ctx, /LIT IGNITED/);
  assert.equal(state(none, 'cl3')?.run ?? null, null);
  const ws = runWorkspace();
  prompt(ws, 'cl4', 'lit start plans/p.md');
  bash(ws, 'cl4', 'git push origin a');
  stop(ws, 'cl4'); stop(ws, 'cl4');
  const inbox = stop(ws, 'cl4').stderr;
  assert.match(inbox, /`lit deny` drops every parked step, held ones too\n {2}`lit clear` empties the list without refusing anything/);
});

test('with every list full, covered reads and in-grant steps still run; only a step that needs parking is refused', () => {
  const ws = runWorkspace();
  const shared = realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-friction-shared-')));
  writeFileSync(join(ws, 'plans', 'p.md'), PLAN.replace('Status: approved\n', `Status: approved\nScope roots: ${shared} (read)\n`));
  prompt(ws, 'fl1', 'lit start plans/p.md');
  for (let i = 0; i < 32; i += 1) bash(ws, 'fl1', `touch ${shared}/b${i}.txt`);
  for (let i = 0; i < 16; i += 1) bash(ws, 'fl1', `git push origin x${i}`);
  for (let i = 0; i < 32; i += 1) bash(ws, 'fl1', `printf %s $HELD_${i}`);
  const run = state(ws, 'fl1').run;
  assert.equal(run.parked.filter((s) => !s.held && s.tier === 'B').length, 32);
  assert.equal(run.parked.filter((s) => !s.held && s.tier === 'X').length, 16);
  assert.equal(run.parked.filter((s) => s.held).length, 32);
  for (const cmd of ['cat src/a.mjs', 'ls', 'git status', 'node ok.mjs', 'npm test', 'npm run foo',
    'until test -f logs/run.log; do sleep 1; done', 'find . -name a.mjs | head; echo ---; ls src']) {
    const r = bash(ws, 'fl1', cmd);
    assert.equal(r.code, 0, `${cmd}: ${r.stderr}`);
  }
  const full = bash(ws, 'fl1', 'git push origin late');
  assert.notEqual(full.code, 0);
  assert.match(full.stderr, /`lit deny` to drop them/);
  assert.match(full.stderr, /`lit clear` empties the list without refusing anything/);
});
