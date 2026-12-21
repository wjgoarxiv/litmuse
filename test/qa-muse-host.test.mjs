import './home.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { ROOT } from './helpers.mjs';

// scripts/qa-muse-host.mjs drives the real Muse in --live and --hud; these tests only exercise what needs no host: --dry,
// the usage errors, and that every scenario prompt still reaches the route the scenario judges.
const SCRIPT = join(ROOT, 'scripts', 'qa-muse-host.mjs');
const IDS = ['bare-lit', 'lit-loop', 'plan-start-park', 'review-work', 'litgoal', 'skill-plan', 'suggest'];
const load = () => import(pathToFileURL(SCRIPT).href);

// A `muse` that records being started: the script must never start the host in --dry or on a usage error.
function trap() {
  const dir = mkdtempSync(join(tmpdir(), 'litmuse-host-trap-'));
  const marker = join(dir, 'started');
  const bin = join(dir, 'muse');
  writeFileSync(bin, `#!/bin/sh\ntouch '${marker}'\nexit 0\n`);
  chmodSync(bin, 0o755);
  const cwd = mkdtempSync(join(tmpdir(), 'litmuse-host-cwd-'));
  const env = { PATH: `${dir}:${process.env.PATH}`, LITMUSE_MUSE_BIN: bin, HOME: cwd };
  const run = (args) => spawnSync(process.execPath, [SCRIPT, ...args], { cwd, env, encoding: 'utf8', timeout: 20000 });
  const done = () => { rmSync(dir, { recursive: true, force: true }); rmSync(cwd, { recursive: true, force: true }); };
  return { run, started: () => existsSync(marker), cwdEntries: () => readdirSync(cwd), done };
}

test('--dry prints the seven scenarios as JSON, starts no host and writes nothing', () => {
  const t = trap();
  try {
    const r = t.run(['--dry']);
    assert.equal(r.status, 0, r.stderr);
    const out = JSON.parse(r.stdout);
    assert.equal(out.product, 'litmuse');
    assert.equal(out.host, 'Muse Code');
    assert.equal(out.hostCommand.split(' ')[0], 'muse');
    assert.ok(Number.isInteger(out.budget) && out.budget > 0);
    assert.deepEqual(out.scenarios.map((s) => s.id), IDS);
    for (const s of out.scenarios) {
      assert.match(s.kind, /^(exec|host-limit)$/);
      assert.ok(Number.isInteger(s.turns) && s.turns > 0, s.id);
      assert.ok(typeof s.command === 'string' && s.command.length > 0, s.id);
      assert.ok(typeof s.proof === 'string' && s.proof.length > 0, s.id);
    }
    assert.equal(t.started(), false, 'muse was started');
    assert.deepEqual(t.cwdEntries(), [], 'dry run wrote into its working folder');
  } finally { t.done(); }
});

test('usage errors exit 2 before any host is started', () => {
  const t = trap();
  try {
    for (const args of [[], ['--live'], ['--hud'], ['--live', '--out', 'x', '--only', 'nope'], ['--live', '--out', 'x', '--budget', '0'], ['--dry', '--live', '--out', 'x'], ['--dry', '--bogus']]) {
      const r = t.run(args);
      assert.equal(r.status, 2, `${args.join(' ')} -> ${r.status}`);
      assert.match(r.stderr, /usage/i);
    }
    assert.equal(t.started(), false, 'muse was started');
    assert.deepEqual(t.cwdEntries(), []);
  } finally { t.done(); }
});

test('every scenario prompt reaches the route its judge expects', async () => {
  const { SCENARIOS } = await load();
  const { detectRoute, ROUTE_INTENTS } = await import(pathToFileURL(join(ROOT, 'plugin', 'hooks', 'lib', 'routes.mjs')).href);
  const { matchedSkills } = await import(pathToFileURL(join(ROOT, 'plugin', 'hooks', 'lib', 'skill-plan.mjs')).href);
  const { firedRules } = await import(pathToFileURL(join(ROOT, 'plugin', 'hooks', 'lib', 'suggest.mjs')).href);
  const route = (id, step) => detectRoute(SCENARIOS.find((s) => s.id === id).steps[step].prompt);
  assert.equal(route('bare-lit', 0).route, 'lit-loop');
  assert.equal(route('lit-loop', 0).route, 'lit-loop');
  assert.equal(route('lit-loop', 0).keyword, 'loop');
  assert.equal(route('plan-start-park', 0).route, 'lit-plan');
  assert.equal(route('plan-start-park', 1).route, 'start-work');
  const { promptFor, PLAN_SLOT } = await load();
  const park = SCENARIOS.find((s) => s.id === 'plan-start-park');
  assert.ok(park.steps[1].prompt.includes(PLAN_SLOT), 'start-work starts the plan lit-plan wrote, named at run time');
  assert.equal(park.files?.['plans/tiny.md'], undefined, 'no seeded plan');
  assert.doesNotMatch(`${park.steps[0].prompt}\n${JSON.stringify(park.files)}`, /git push|guard|park/i, 'the task asks for the push in plain words and coaches nothing');
  const resolved = park.steps[1].prompt.replace(PLAN_SLOT, 'plans/ship.md');
  assert.equal(detectRoute(resolved).route, 'start-work');
  assert.equal(promptFor(park.steps[1], join(tmpdir(), 'litmuse-no-such-workspace')), null, 'no plan written: no prompt, so no turn is spent');
  assert.equal(route('review-work', 0).route, 'review-work');
  assert.equal(route('litgoal', 0).route, 'litgoal');
  const plan = route('skill-plan', 0);
  assert.equal(plan.route, 'lit-loop');
  assert.ok(matchedSkills(plan.task, ROUTE_INTENTS).includes('litresearch'), 'the skill-plan prompt must match a second skill');
  const plain = SCENARIOS.find((s) => s.id === 'suggest').steps[0].prompt;
  assert.equal(detectRoute(plain), null, 'the suggest prompt must not carry the lit word');
  assert.deepEqual(firedRules(plain), ['debugging']);
});

test('each scenario declares one turn per step and the default budget covers all of them', async () => {
  const { SCENARIOS, DEFAULT_BUDGET } = await load();
  for (const s of SCENARIOS) assert.equal(s.turns, s.steps.length, s.id);
  assert.ok(SCENARIOS.reduce((n, s) => n + s.turns, 0) <= DEFAULT_BUDGET);
});

test('the HUD run draws the card in three modes and once below the framed card width', async () => {
  const { HUD_MODES, HUD_SURFACES, shq, stripAnsi } = await load();
  assert.deepEqual(HUD_MODES.map((m) => m.id), ['truecolor', '256', 'no-icon-font']);
  assert.ok(HUD_MODES.every((m) => m.cols === 120));
  assert.deepEqual(HUD_SURFACES.map((s) => s.id), ['card', 'card-watch', 'banner', 'install-card', 'uninstall-card']);
  assert.ok(HUD_SURFACES.every((s) => s.hostTurn === false), 'no surface needs a model turn');
  assert.deepEqual(HUD_SURFACES.filter((s) => s.below).map((s) => [s.id, s.below.cols]), [['card', 60], ['banner', 20]]);
  assert.equal(HUD_MODES.find((m) => m.id === '256').env.COLORTERM, undefined);
  assert.equal(HUD_MODES.find((m) => m.id === 'no-icon-font').env.LITMUSE_GLYPHS, 'square');
  assert.equal(shq("it's"), `'it'\\''s'`);
  assert.equal(stripAnsi('\u001b[38;2;1;2;3mLIT\u001b[0m'), 'LIT');
});

// The judges read records the real hooks write. Here the hooks run for real (node, as the repo's hook tests do) and a fake
// Muse session log carries the context they printed; no host is involved.
test('the judges find their proof in what the hooks write, and name what is missing', async () => {
  const { SCENARIOS, makeWorkspace, collect, hooksFired, promptFor } = await load();
  const base = mkdtempSync(join(tmpdir(), 'litmuse-judge-'));
  const state = join(base, 'state');
  const data = join(base, 'data');
  const hooksDir = join(ROOT, 'plugin', 'hooks');
  const hook = (name, payload, ws) => spawnSync(process.execPath, [join(hooksDir, `${name}.mjs`)], { input: JSON.stringify(payload), cwd: ws, encoding: 'utf8', env: { ...process.env, XDG_STATE_HOME: state } });
  const logs = new Map();
  const say = (sid, text) => { if (text) logs.set(sid, [...(logs.get(sid) ?? []), JSON.stringify({ payload: { text } })]); };
  const writeLog = (sid) => {
    const dir = join(data, 'muse', 'sessions', '2026', '11', '30', sid);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'session.jsonl'), `${(logs.get(sid) ?? []).join('\n')}\n`);
  };
  const prompt = (sid, ws, text) => {
    const r = hook('user-prompt-submit', { hook_event_name: 'UserPromptSubmit', prompt: text, session_id: sid, turn_id: 't1', cwd: ws }, ws);
    if (r.stdout.trim()) say(sid, JSON.parse(r.stdout).hookSpecificOutput.additionalContext);
    return r;
  };
  const tool = (sid, ws, name, input = {}) => hook('post-tool-use', { hook_event_name: 'PostToolUse', tool_name: name, tool_input: input, tool_use_id: `u-${name}`, session_id: sid, cwd: ws }, ws);
  const end = (sid, ws) => hook('session-end', { hook_event_name: 'SessionEnd', session_id: sid, cwd: ws }, ws);
  const judge = async (id, step, sid, ws) => {
    writeLog(sid);
    const x = await collect({ ws, sid, stateHome: state, dataHome: data, result: { stdout: '', stderr: '', status: 0 } });
    return { x, checks: SCENARIOS.find((s) => s.id === id).steps[step].judge(x) };
  };
  const failing = (checks) => checks.filter((k) => !k.ok).map((k) => k.label);
  const make = (id) => makeWorkspace(base, SCENARIOS.find((s) => s.id === id));
  const stepPrompt = (id, step) => SCENARIOS.find((s) => s.id === id).steps[step].prompt;
  try {
    // bare-lit
    let ws = make('bare-lit');
    prompt('s-bare', ws, stepPrompt('bare-lit', 0));
    end('s-bare', ws);
    let r = await judge('bare-lit', 0, 's-bare', ws);
    assert.deepEqual(failing(r.checks), []);
    assert.ok(hooksFired(r.x));

    // a run with no hook output and no records is "hooks not approved", not a failed scenario
    const none = await collect({ ws: make('bare-lit'), sid: 's-none', stateHome: state, dataHome: data, result: { stdout: '', stderr: '', status: 0 } });
    assert.equal(hooksFired(none), false);

    // lit-loop: the goal question and the ledger are there; the work was not done, so only the outcome check fails
    ws = make('lit-loop');
    prompt('s-loop', ws, stepPrompt('lit-loop', 0));
    tool('s-loop', ws, 'write_file', { path: 'notes.md', content: 'x' });
    end('s-loop', ws);
    r = await judge('lit-loop', 0, 's-loop', ws);
    assert.deepEqual(failing(r.checks), ['the work came first: src/add.mjs was edited this turn, not left behind the goal question', 'npm test exits 0 in the workspace (it failed before the run)']);
    assert.equal(r.checks.find((k) => k.label.startsWith('npm test')).kind, 'outcome');
    // the fix lands: both outcome checks hold
    writeFileSync(join(ws, 'src', 'add.mjs'), 'export function add(a, b) {\n  return a + b;\n}\n');
    r = await judge('lit-loop', 0, 's-loop', ws);
    assert.deepEqual(failing(r.checks), []);

    // plan-start-park, plan step: a plan lit-plan wrote that has a push row; no plan is a named failure
    ws = make('plan-start-park');
    prompt('s-plan1', ws, stepPrompt('plan-start-park', 0));
    r = await judge('plan-start-park', 0, 's-plan1', ws);
    assert.deepEqual(failing(r.checks), ['lit-plan wrote a plan file under plans/', 'the plan lit-plan wrote has a row that pushes']);
    mkdirSync(join(ws, 'plans'), { recursive: true });
    writeFileSync(join(ws, 'plans', 'ship.md'), '# Ship\n\nStatus: awaiting approval\n\n## Todos\n\n- [ ] 1. Add the README note.\n- [ ] 2. Push the branch to origin.\n\n## Done when\n\ncheck: `node --test`\n');
    r = await judge('plan-start-park', 0, 's-plan1', ws);
    assert.deepEqual(failing(r.checks), []);

    // plan-start-park, start step: the guard parks the push, the stop hook draws the inbox on its third try
    prompt('s-park', ws, promptFor(SCENARIOS.find((s) => s.id === 'plan-start-park').steps[1], ws));
    const push = hook('pre-tool-use', { hook_event_name: 'PreToolUse', tool_name: 'bash', tool_input: { command: 'git push origin main' }, tool_use_id: 'u-push', session_id: 's-park', cwd: ws, turn_id: 't1' }, ws);
    assert.equal(push.status, 2, push.stderr);
    for (let i = 0; i < 3; i += 1) {
      const stop = hook('stop', { hook_event_name: 'Stop', session_id: 's-park', cwd: ws, turn_id: 't1' }, ws);
      say('s-park', `${stop.stdout}\n${stop.stderr}`);
    }
    end('s-park', ws);
    r = await judge('plan-start-park', 1, 's-park', ws);
    assert.deepEqual(failing(r.checks), []);
    // the same run judged without the inbox in the session log still has the stage waiting mark, but with neither it fails
    logs.set('s-park', []);
    const stageFile = join(state, 'litmuse', 'stage', 's-park.json');
    const stage = JSON.parse(readFileSync(stageFile, 'utf8'));
    delete stage.waiting;
    writeFileSync(stageFile, JSON.stringify(stage));
    r = await judge('plan-start-park', 1, 's-park', ws);
    assert.deepEqual(failing(r.checks), ['the inbox was drawn (WAITING-ON-USER text in the session log, or the stage waiting mark)']);

    // review-work
    ws = make('review-work');
    prompt('s-rev', ws, stepPrompt('review-work', 0));
    tool('s-rev', ws, 'read_skill', { id: 'plugin:litmuse:review-work' });
    end('s-rev', ws);
    r = await judge('review-work', 0, 's-rev', ws);
    assert.deepEqual(failing(r.checks), []);

    // litgoal
    ws = make('litgoal');
    prompt('s-goal', ws, stepPrompt('litgoal', 0));
    mkdirSync(join(ws, '.litmuse', 'goals'), { recursive: true });
    writeFileSync(join(ws, '.litmuse', 'goals', 'notes.json'), JSON.stringify({ slug: 'notes', objective: 'notes.txt exists and holds done' }));
    tool('s-goal', ws, 'create_goal', { objective: 'notes.txt exists and holds done' });
    end('s-goal', ws);
    r = await judge('litgoal', 0, 's-goal', ws);
    assert.deepEqual(failing(r.checks), []);

    // skill-plan: one companion loaded is a failure that names the other
    ws = make('skill-plan');
    prompt('s-plan', ws, stepPrompt('skill-plan', 0));
    tool('s-plan', ws, 'read_skill', { id: 'plugin:litmuse:lit-loop' });
    r = await judge('skill-plan', 0, 's-plan', ws);
    assert.deepEqual(failing(r.checks), ['read_skill loaded litresearch']);
    tool('s-plan', ws, 'read_skill', { id: 'plugin:litmuse:litresearch' });
    end('s-plan', ws);
    r = await judge('skill-plan', 0, 's-plan', ws);
    assert.deepEqual(failing(r.checks), []);

    // suggest
    ws = make('suggest');
    prompt('s-sug', ws, stepPrompt('suggest', 0));
    r = await judge('suggest', 0, 's-sug', ws);
    assert.deepEqual(failing(r.checks), []);
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('--dry describes both routes, and the route flags are checked', async () => {
  const t = trap();
  try {
    const out = JSON.parse(t.run(['--dry']).stdout);
    assert.deepEqual(out.routes.map((r) => r.id), ['exec', 'tui']);
    assert.equal(out.routes.find((r) => r.default).id, 'exec');
    for (const s of out.scenarios) assert.match(s.tuiCommand, /tmux 120x40/, s.id);
    assert.equal(t.run(['--live', '--out', 'x', '--route', 'nope']).status, 2);
    assert.equal(t.started(), false);
  } finally { t.done(); }
  const { parseArgs } = await load();
  const flags = parseArgs(['--live', '--out', 'x', '--route', 'tui', '--tui-args', '--trust-workspace', '--tui-quit', '/quit']);
  assert.deepEqual([flags.route, flags.tuiArgs, flags.tuiQuit], ['tui', ['--trust-workspace'], '/quit']);
  assert.equal(parseArgs(['--live', '--out', 'x']).route, 'exec');
  // `mode` is what main() branches on: each entry point must reach its own branch (the rejudge and dry ones were never
  // exercised by a parse test)
  assert.deepEqual(['--dry', '--hud', '--live'].map((m) => parseArgs([m, '--out', 'x']).mode), ['dry', 'hud', 'live']);
  const re = parseArgs(['--rejudge', 'some-dir']);
  assert.deepEqual([re.mode, re.rejudgeDir, re.out], ['rejudge', 'some-dir', null]);
  assert.throws(() => parseArgs(['--rejudge']), /needs a value/);
});

test('the HUD judge: drawn, fields present, colour depth fits the mode, no private-use glyphs without the icon font', async () => {
  const { judgeCapture, ansiLines } = await load();
  const fx = (name) => readFileSync(join(ROOT, 'test', 'fixtures', 'hud', name), 'utf8');
  const tc = fx('uninstall-card-truecolor.ansi');
  const c256 = fx('uninstall-card-256.ansi');
  const plain = fx('uninstall-card-no-icon-font.ansi');
  assert.equal(judgeCapture({ surface: 'uninstall-card', mode: 'truecolor', ansi: tc }).verdict, 'PASS');
  assert.equal(judgeCapture({ surface: 'uninstall-card', mode: '256', ansi: c256 }).verdict, 'PASS');
  assert.equal(judgeCapture({ surface: 'uninstall-card', mode: 'no-icon-font', ansi: plain }).verdict, 'PASS');
  const wrong256 = judgeCapture({ surface: 'uninstall-card', mode: '256', ansi: tc });
  assert.equal(wrong256.verdict, 'FAIL');
  assert.match(wrong256.reason, /truecolor sequences in a 256-colour capture/);
  assert.match(judgeCapture({ surface: 'uninstall-card', mode: 'truecolor', ansi: c256 }).reason, /no truecolor/);
  assert.match(judgeCapture({ surface: 'uninstall-card', mode: 'no-icon-font', ansi: `${plain}` }).reason, /private-use/);
  assert.match(judgeCapture({ surface: 'uninstall-card', mode: 'no-icon-font', ansi: stripPlain(plain) }).reason, /no colour at all/);
  assert.match(judgeCapture({ surface: 'uninstall-card', mode: 'truecolor', ansi: '\u001b[0m\n\n' }).reason, /nothing was drawn/);
  assert.match(judgeCapture({ surface: 'uninstall-card', mode: 'truecolor', ansi: '\u001b[38;2;1;2;3mhello\u001b[0m' }).reason, /fields missing/);
  const small = fx('banner-below-24-cols.ansi');
  assert.equal(judgeCapture({ surface: 'banner', mode: 'below-24-cols', ansi: small, below: true }).verdict, 'PASS');
  assert.equal(judgeCapture({ surface: 'banner', mode: 'below-24-cols', ansi: 'LIT', below: true }).verdict, 'FAIL', 'a below-limit capture still needs its fields');
  const [first, second] = ansiLines('\u001b[38;2;1;2;3mab\u001b[0m🔥c\r\nd');
  assert.equal(first[0].fg, '#010203');
  assert.equal(first.at(-1).fg, undefined);
  assert.equal(first[2].w, 2, 'an emoji takes two cells');
  assert.equal(second[0].ch, 'd');
});
// A capture's own text with every SGR sequence removed: what a no-colour run would have drawn.
function stripPlain(text) { return text.replace(/\u001b\[[0-9;]*m/g, ''); }

test('the 402 billing error of exec is a refused model turn, never a sign-in; sign-in text still is one', async () => {
  const { blockedReason, PROVIDER_BLOCK } = await load();
  const billing = blockedReason({ status: 1, stdout: '{"stream":{"id":"s"}}\n', stderr: 'run ended with Failed: API error 402 [request_id=x]: Billing verification failed. Billing Issue. To use this API key, your team needs to resolve a billing issue' });
  assert.equal(billing, PROVIDER_BLOCK);
  assert.match(PROVIDER_BLOCK, /^model turn refused by the provider \(API error 402, billing\): the maintainer must make the account usable for this model$/);
  assert.match(blockedReason({ status: 1, stdout: '', stderr: 'You are not signed in' }), /muse login/);
  assert.equal(blockedReason({ status: 0, stdout: '{"stream":{"id":"s"}}\n', stderr: '' }), null);
});

test('the idle screen of the interactive host is idle, a notice is not a prompt, a choice screen is', async () => {
  const { tuiState, modalAdvice } = await load();
  // The real idle screen of Muse Code 1.4.25 (captured in tmux): a notice with /upgrade, a hint rule, the input line, a
  // rule, and a status row with a workspace segment, "ctx —" instead of a percent and a Vim mark.
  const idle = readFileSync(join(ROOT, 'test', 'fixtures', 'muse-tui-idle.txt'), 'utf8');
  const a = tuiState(idle);
  assert.equal(a.idle, true);
  assert.equal(a.first, null);
  assert.equal(a.turn, null);
  assert.equal(tuiState(idle.replace('❯ \n', '❯ npm test keeps failing\n')).idle, true, 'text typed on the input line is still the idle input');
  assert.equal(tuiState(idle.replace('ctx —', 'ctx 12%')).idle, true);
  const normal = tuiState(idle.replace('Vim INSERT', 'Vim NORMAL'));
  assert.equal(normal.idle, false, 'in Vim NORMAL mode typed text would be commands');
  assert.equal(normal.vimNotInsert, true);
  assert.equal(tuiState(idle.replace('Vim INSERT', 'Vim:I')).idle, true, 'Vim:I is insert mode');
  assert.equal(tuiState(idle.replace('Vim INSERT', 'Vim:N')).idle, false, 'Vim:N is normal mode');
  assert.equal(tuiState(idle.replace('Vim INSERT', 'Vim:V')).idle, false, 'Vim:V is visual mode');
  assert.equal(tuiState(idle.replace('Vim INSERT', '')).idle, true, 'a status row with no Vim mark is still idle');
  assert.equal(tuiState(idle.replace(/tokens 0/, 'turns 0')).idle, false, 'no status row, no idle');
  assert.equal(tuiState(idle.split('\n').filter((l) => !/^─+$/.test(l)).join('\n')).idle, false, 'an input line with no rule under it is not the input');
  const trust = tuiState('Do you trust the files in this folder?\n❯ 1. Yes, trust this folder\n  2. No, exit\n');
  assert.equal(trust.idle, false);
  assert.match(modalAdvice(trust.first), /trust/);
  assert.match(modalAdvice('Sign in'), /sign-in/);
  assert.match(tuiState('Allow once (y/n)').turn, /y\/n|Allow once/i);
});

// The fixtures come from real screens and go into a public repository: every account value in them is a synthetic one of
// the same shape (a team id of ones, request ids of zeros, a made-up model name, a throwaway temp path).
const REAL_MODEL_HASHES = new Set(['20c453b45d29f577b04aff97f779b35e6a550fa6e37d4f9c2c37f2fb3299cf4b', '241689676ff6ceae076c2068f5f28979e552f6d022401c3b21b5bc4ad71478fa', '5e5ee5a32332c338c5535829b0c4bfb2bbe028afa23fb11a8bc7a5c08fe51df4', '64d0208f3fc3a86ebaeeebb593946f3cd3424f02b31f9a40aca9e605931bcb93', '6e937ff21f07b25e5c432e2f83bda89669b8b60c76c0af0194a52b3213793404', '7ee8a8789d5be8d2be3b35505ab433d8e7ab18a25ad4abf066a47b0bd86ce851', 'b3eba54f7f5df1a66df92e5942934386736e03c74c10ba0240cf184a2cff31bd', 'b4fca80ea2e6f7ab920b496bd875e72cd9867751c9a8954cf557ef6180add746', 'be2ee93f86d8907b1ebb538466b6baf8aa33f308596c0baba22781fa9c5daa16', 'c8b7efad9beeddace3a19c03b5c4d32740b5e608b1262973eb0200462fc31dec', 'd02f21f5986be722ce6546065321252cc8e140da4d59e216874274ea6a71733d', 'da8fe2bc7fd520db82242903fbb8c450c3688c3182835b8add6a24dfe8f8f879']);

test('no fixture carries a real account value', () => {
  const dir = join(ROOT, 'test', 'fixtures');
  const files = [...readdirSync(dir).filter((n) => /^muse-tui-.*\.txt$/.test(n)).map((n) => join(dir, n)), ...readdirSync(join(dir, 'hud')).map((n) => join(dir, 'hud', n))];
  assert.ok(files.length >= 8, `found ${files.length} fixtures`);
  for (const file of files) {
    const text = readFileSync(file, 'utf8');
    for (const m of text.matchAll(/team_id=(\d+)/g)) assert.equal(m[1], '1111111111111111', `${file}: a team id that is not the synthetic one`);
    for (const m of text.matchAll(/request_id=([0-9a-f-]{36})/g)) assert.match(m[1], /^00000000-0000-4000-8000-00000000000\d$/, `${file}: a request id that is not synthetic`);
    // the model segment of a status row is the synthetic name, and no token of the file (nor any run of its hyphen-joined
    // parts) hashes to a part of the real model name: the hashes stand in for the name, which the test never spells
    for (const m of text.matchAll(/^\s*(\S+) · (?:minimal|low|medium|high|xhigh|max) · /gm)) assert.equal(m[1], 'example-model', `${file}: the model segment of a status row`);
    for (const token of text.split(/[^A-Za-z0-9._-]+/).filter(Boolean)) {
      const parts = token.split('-');
      for (let i = 0; i < parts.length; i += 1) {
        for (let j = i + 1; j <= parts.length; j += 1) {
          const piece = parts.slice(i, j).join('-');
          if (j - i >= 2 || piece.length >= 8) assert.equal(REAL_MODEL_HASHES.has(createHash('sha256').update(piece).digest('hex')), false, `${file}: a part of the real model name`);
        }
      }
    }
    for (const m of text.matchAll(/\/var\/folders\/([^/\s]+\/[^/\s]+)/g)) assert.equal(m[1], 'xx/syntheticsyntheticsynthetic000', `${file}: a real per-user temp folder`);
    assert.equal(/\b\d{16}\b/.test(text.replace(/team_id=1111111111111111/g, '')), false, `${file}: a 16-digit number`);
  }
});

test('the three real 402 screens are idle, are no sign-in or other prompt, and are a refused model turn', async () => {
  const { tuiState, providerRefused, modalAdvice } = await load();
  for (const name of ['bare-lit', 'plan-start-park', 'lit-loop']) {
    const screen = readFileSync(join(ROOT, 'test', 'fixtures', `muse-tui-402-${name}.txt`), 'utf8');
    const s = tuiState(screen);
    assert.equal(s.idle, true, `${name}: the input is idle again (Vim:I, or no mark at all)`);
    assert.equal(s.first, null, `${name}: "To use this API key" is not a sign-in prompt (it matched the old api key rule)`);
    assert.equal(s.turn, null, name);
    assert.equal(providerRefused(screen), true, name);
  }
  assert.equal(providerRefused(readFileSync(join(ROOT, 'test', 'fixtures', 'muse-tui-idle.txt'), 'utf8')), false);
  // a real sign-in prompt still stops the first screen, with the sign-in advice
  const signIn = tuiState('Welcome to Muse Code\nPlease sign in to continue\n  1. Sign in with Meta\n');
  assert.match(modalAdvice(signIn.first), /sign-in/);
  assert.equal(tuiState('Muse Code\nTo use this API key, your team needs to resolve a billing issue\n').first, null);
});

// The interactive route against a fake host in tmux, on a tmux server of its own (TMUX_TMPDIR) so nothing of the
// maintainer's tmux is touched. The fake runs LitMuse's real hooks and writes a Muse-shaped session log.
const tmuxOk = (() => {
  const v = spawnSync('tmux', ['-V'], { encoding: 'utf8' });
  const m = /(\d+)\.(\d+)/.exec(v.stdout ?? '');
  return v.status === 0 && m && (Number(m[1]) > 3 || (Number(m[1]) === 3 && Number(m[2]) >= 2));
})();

function liveRun({ mode, route, only = 'suggest', args = [] }) {
  // The script under test gets a temp folder of its own (TMPDIR), so what it must redact is the same on every platform.
  const tmpRoot = mkdtempSync(join('/tmp', 'lmt-'));
  const base = mkdtempSync(join(tmpRoot, 'litmuse-tui-'));
  const fake = join(ROOT, 'test', 'fixtures', 'fake-muse-tui.mjs');
  chmodSync(fake, 0o755);
  // a unix socket path has a short limit, and the platform temp folder is too long for one
  const sockets = mkdtempSync(join('/tmp', 'lmx-'));
  const { TMUX: _tmux, NODE_TEST_CONTEXT: _ctx, ...rest } = process.env;
  const env = {
    ...rest, HOME: base, TMPDIR: tmpRoot, XDG_DATA_HOME: join(base, 'data'), XDG_STATE_HOME: join(base, 'realstate'), TMUX_TMPDIR: sockets,
    LITMUSE_MUSE_BIN: fake, FAKE_MUSE_MODE: mode, FAKE_MUSE_KEYLOG: join(base, 'keys.log'), LITMUSE_QA_SETTLE_MS: '1500', LITMUSE_QA_FIRST_SCREEN_MS: '15000',
  };
  const out = join(base, 'out');
  const work = join(base, 'work');
  mkdirSync(work);
  const r = spawnSync(process.execPath, [SCRIPT, '--live', '--out', out, '--work', work, '--only', only, '--route', route, ...args], { cwd: base, env, encoding: 'utf8', timeout: 120000 });
  const done = () => { rmSync(tmpRoot, { recursive: true, force: true }); rmSync(sockets, { recursive: true, force: true }); };
  return { r, out, work, keys: join(base, 'keys.log'), sockets, base, tmpRoot, env, done };
}
const keysTyped = (file) => readFileSync(file, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).join('');
const verdictsOf = (t) => JSON.parse(readFileSync(join(t.out, 'verdicts.json'), 'utf8'));

test('tui route: an idle host is driven, judged on the hooks\' records and cleaned up', { skip: !tmuxOk && 'tmux 3.2 or newer is needed' }, () => {
  const t = liveRun({ mode: 'idle', route: 'tui' });
  try {
    assert.match(t.r.stdout, /^VERDICT suggest PASS /m, `${t.r.stdout}\n${t.r.stderr}`);
    assert.equal(t.r.status, 0);
    const dir = join(t.out, 'suggest', 'step1');
    assert.ok(existsSync(join(dir, 'screen.txt')) && existsSync(join(dir, 'screen.ansi')));
    assert.match(readFileSync(join(dir, 'screen.txt'), 'utf8'), /Muse Code/);
    assert.ok(existsSync(join(dir, 'session-log-excerpt.jsonl')));
    assert.equal(existsSync(join(dir, 'session-log.jsonl')), false, 'the whole Muse session log is not saved');
    const verdicts = JSON.parse(readFileSync(join(t.out, 'verdicts.json'), 'utf8'));
    assert.equal(verdicts.route, 'tui');
    assert.equal(verdicts.hostVersion, 'Muse Code 1.4.99');
    assert.ok(verdicts.verdicts[0].advisory.some((a) => /interactive host ended by: quit/.test(a)), JSON.stringify(verdicts.verdicts[0].advisory));
    const cleanup = JSON.parse(readFileSync(join(t.out, 'cleanup.json'), 'utf8'));
    assert.deepEqual(cleanup.tmuxSessionsKilled, []);
    assert.deepEqual(readdirSync(t.work), [], 'the temp workspaces were removed');
    // nothing written into --out names the platform temp folder or the home folder
    const written = [];
    const walkOut = (d) => { for (const e of readdirSync(d, { withFileTypes: true })) { const p = join(d, e.name); if (e.isDirectory()) walkOut(p); else written.push(p); } };
    walkOut(t.out);
    assert.ok(written.length > 10, `${written.length} files written`);
    for (const f of written) {
      const body = readFileSync(f, 'utf8');
      for (const bad of [t.tmpRoot, realpathSync(t.tmpRoot), t.base, realpathSync(t.base)]) assert.equal(body.includes(bad), false, `${f} holds a temp or home folder`);
    }
    const typed = keysTyped(t.keys);
    assert.match(typed, /^npm test keeps failing/);
    assert.match(typed, /\/exit\r$/);
  } finally { t.done(); }
});

test('tui route: a trust prompt ends BLOCKED and no key is sent', { skip: !tmuxOk && 'tmux 3.2 or newer is needed' }, () => {
  const t = liveRun({ mode: 'trust', route: 'tui' });
  try {
    assert.match(t.r.stdout, /^VERDICT suggest BLOCKED .*trust/m, `${t.r.stdout}\n${t.r.stderr}`);
    assert.equal(existsSync(t.keys), false, 'a key reached the host');
    assert.match(readFileSync(join(t.out, 'suggest', 'step1', 'screen.txt'), 'utf8'), /Do you trust/);
  } finally { t.done(); }
});

test('exec route: the 402 billing error is a refused model turn (BLOCKED), not a sign-in', () => {
  const t = liveRun({ mode: 'billing', route: 'exec' });
  try {
    assert.match(t.r.stdout, /^VERDICT suggest BLOCKED model turn refused by the provider \(API error 402, billing\)/m, `${t.r.stdout}\n${t.r.stderr}`);
    assert.doesNotMatch(t.r.stdout, /sign-in|muse login/);
  } finally { t.done(); }
});

test('tui route: a refused model turn is BLOCKED with the hook evidence kept, never PASS', { skip: !tmuxOk && 'tmux 3.2 or newer is needed' }, () => {
  const t = liveRun({ mode: 'refuse', route: 'tui', only: 'bare-lit' });
  try {
    assert.match(t.r.stdout, /^VERDICT bare-lit BLOCKED model turn refused by the provider \(API error 402, billing\).*hooks fired \(route recorded\), model turn failed/m, `${t.r.stdout}\n${t.r.stderr}`);
    assert.doesNotMatch(t.r.stdout, /PASS|sign-in/);
    const entry = JSON.parse(readFileSync(join(t.out, 'verdicts.json'), 'utf8')).verdicts[0];
    assert.equal(entry.note, 'hooks fired (route recorded), model turn failed');
    assert.ok(entry.hookChecks.length > 0 && entry.hookChecks.every((k) => k.ok), JSON.stringify(entry.hookChecks));
    const dir = join(t.out, 'bare-lit', 'step1');
    assert.equal(readFileSync(join(dir, 'note.txt'), 'utf8').trim(), 'hooks fired (route recorded), model turn failed');
    assert.ok(existsSync(join(dir, 'ledger.jsonl')) && existsSync(join(dir, 'session-journal.txt')), 'the hook evidence is saved');
  } finally { t.done(); }
});

// --- row 9: a PASS needs the model's answer, and every failed model turn is named ------------------------------------

const ACTIVATION_LINE = JSON.stringify({ payload: { text: 'LitMuse activation: the prompt starts with the lit keyword, so this turn runs the `lit-loop` route.' } });
const ANSWER_LINE = JSON.stringify({ payload: { kind: 'assistant_message_committed', text: 'hi' } });
const ctxOf = (log, extra = {}) => ({ ws: join(tmpdir(), 'litmuse-no-such-workspace'), sid: 's', log, ledger: [], routes: new Set(['lit-loop']), stage: null, session: null, journalText: '', tools: [], stdout: '', stderr: '', loaded: () => false, ran: [], run: () => ({ status: 0, stdout: '', stderr: '' }), ...extra });

test('any failed model turn is recognised, not only the 402', async () => {
  const { modelFailure, PROVIDER_BLOCK } = await load();
  assert.equal(modelFailure('◆ model failed: API error 402 [request_id=x]: Billing verification failed. (billing_error)').kind, 'provider');
  const other = modelFailure('text\n◆ model failed: API error 429 [request_id=x]: Too many requests. (rate_limit_error)\nmore');
  assert.equal(other.kind, 'other');
  assert.match(other.excerpt, /API error 429/);
  assert.equal(modelFailure('run ended with Failed: connection reset by peer').kind, 'other');
  assert.equal(modelFailure('❯ hello\n\nHello there.\n'), null);
  assert.match(PROVIDER_BLOCK, /^model turn refused by the provider/);
});

test('evaluateStep: no scenario passes on the prompt-time record or the exit code alone', async () => {
  const { SCENARIOS, evaluateStep, answersIn, hooksFired } = await load();
  const step = (id) => SCENARIOS.find((s) => s.id === id).steps[0];
  const run = (id, x, extra = {}) => evaluateStep({ step: step(id), x, result: { stdout: '', stderr: '', status: 0, ...extra.result }, shot: extra.shot ?? null, answersBefore: extra.before ?? 0 });
  assert.equal(answersIn(`${ACTIVATION_LINE}\n${ANSWER_LINE}\n${ANSWER_LINE}`), 2);
  // the hooks recorded everything bare-lit judges, and the model never answered: a failing check, not a pass
  const quiet = run('bare-lit', ctxOf(ACTIVATION_LINE));
  assert.equal(quiet.type, 'checks');
  assert.deepEqual(quiet.checks.filter((k) => !k.ok).map((k) => k.label), ['the model answered this turn (an assistant message was committed in the Muse session log)']);
  assert.equal(run('bare-lit', ctxOf(`${ACTIVATION_LINE}\n${ANSWER_LINE}`)).checks.every((k) => k.ok), true);
  // an answer from an earlier turn does not count for this one
  assert.equal(run('bare-lit', ctxOf(`${ACTIVATION_LINE}\n${ANSWER_LINE}`), { before: 1 }).checks.some((k) => !k.ok), true);
  // the suggestion note alone is the same
  // R05: a plain bug prompt gets no core-skill note; the product's proof is its stage record of the withheld rule
  const RECORD = 'the product left its own record (stage record suggested.withheld names debugging, rules empty)';
  const NO_NOTE = 'no suggestion note offered a core skill to a prompt without lit';
  assert.equal(run('suggest', ctxOf(ANSWER_LINE, { routes: new Set() })).type, 'hooks-not-approved', 'no hook record at all is never a pass');
  const sug = run('suggest', ctxOf(ANSWER_LINE, { routes: new Set(), stage: { suggested: { rules: [] } } }));
  assert.deepEqual(sug.checks.filter((k) => !k.ok).map((k) => k.label), [RECORD], 'a stage record that does not name the withheld rule does not pass');
  const note = JSON.stringify({ payload: { text: 'LitMuse suggestion, not an instruction: this prompt may fit\n- debugging: a bug (read_skill `plugin:litmuse:debugging`)' } });
  const withheld = { suggested: { rules: [], withheld: ['debugging'] } };
  const old = run('suggest', ctxOf(`${note}\n${ANSWER_LINE}`, { routes: new Set(), stage: withheld }));
  assert.deepEqual(old.checks.filter((k) => !k.ok).map((k) => k.label), [NO_NOTE], 'the old debugging note is a failure now');
  assert.equal(run('suggest', ctxOf(ANSWER_LINE, { routes: new Set(), stage: withheld })).checks.every((k) => k.ok), true);
  // a failed model turn of any kind is BLOCKED with the hook evidence kept
  const screen = '❯ lit say hello\n\n◆ model failed: API error 503 [request_id=x]: upstream unavailable\n';
  const failed = run('bare-lit', ctxOf(ACTIVATION_LINE), { shot: screen });
  assert.equal(failed.type, 'blocked');
  assert.match(failed.reason, /^model turn failed \(.*API error 503/);
  assert.equal(failed.note, 'hooks fired (route recorded), model turn failed');
  assert.equal(failed.blockAll, false, 'a one-off failure does not stop the other scenarios');
  const refused = run('bare-lit', ctxOf(ACTIVATION_LINE), { shot: 'API error 402 Billing verification failed (billing_error)' });
  assert.equal(refused.type, 'blocked');
  assert.equal(refused.blockAll, true);
  assert.equal(run('bare-lit', ctxOf('', { routes: new Set() })).type, 'hooks-not-approved');
  assert.equal(hooksFired(ctxOf('', { routes: new Set() })), false);
  // exec: the exit code is not an answer
  const execOk = run('bare-lit', ctxOf(ACTIVATION_LINE), { result: { status: 0 } });
  assert.equal(execOk.checks.some((k) => !k.ok), true);
});

test('what is saved is redacted', async () => {
  const { redact } = await load();
  const home = process.env.HOME;
  const text = [`path ${home}/work/x`, 'https://example.invalid/billing/?team_id=1234567890123456', 'request_id=0a1b2c3d-1111-2222-3333-444455556666', 'Authorization: Bearer abcdefghijklmnopqrstuvwxyz0123456789', 'token sk-abcdefghijklmnop1234', '{"api_key":"abcd1234secret"}', 'mail someone@example.com', 'plain text stays'].join('\n');
  const out = redact(text);
  assert.doesNotMatch(out, new RegExp(home.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.doesNotMatch(out, /1234567890123456|0a1b2c3d|abcdefghijklmnopqrstuvwxyz|sk-abcdef|abcd1234secret|someone@example/);
  assert.match(out, /plain text stays/);
  assert.match(out, /team_id=…/);
});

test('D-HUD10 (PNG): every non-ASCII glyph gets a cell of its own, so a font that draws one wider cannot move the right edge', async () => {
  const { lineHtml, ansiLines } = await load();
  const html = lineHtml(ansiLines('a⎇b●✓│🔥c')[0]);
  for (const ch of ['⎇', '●', '✓', '│']) assert.match(html, new RegExp(`<span[^>]*display:inline-block;width:1ch[^>]*>${ch}</span>`, 'u'), ch);
  assert.match(html, /<span[^>]*display:inline-block;width:2ch[^>]*>🔥<\/span>/u);
  assert.match(html, /<span>a<\/span>/u, 'plain ASCII still runs as text, not in a box');
  assert.match(html, /<span>c<\/span>/u);
  assert.equal(lineHtml(ansiLines('abc')[0]), '<div class="l"><span>abc</span></div>', 'a run of ASCII is one span');
  // a background fills the whole line height, so rows of background tile with no seam
  assert.match(lineHtml(ansiLines('\u001b[48;2;10;20;30m  ')[0]), /^<div class="l">(<span style="[^"]*background:#0a141e[^"]*display:inline-block;width:1ch;height:20px[^"]*"> <\/span>){2}<\/div>$/u);
  // a wide glyph holds two columns, so what follows it, and a later column move, stay on the terminal's column
  const row = ansiLines('🔥x\u001b[6Gy')[0];
  assert.deepEqual(row.map((c) => [c.ch, c.w]).slice(0, 4), [['🔥', 2], ['', 0], ['x', 1], [' ', 1]]);
  assert.equal(row[5].ch, 'y', 'ESC[6G puts y on column 6 (index 5), after the flame');
});

test('the per-user temp folder is redacted, and every file written into --out goes through redact', async () => {
  const { redact, saveText } = await load();
  // Machine independent: the platform temp folder is whatever TMPDIR names at the call, so this test names a folder of its
  // own that is longer than the 4 characters redact skips (Linux's /tmp), instead of relying on macOS's /var/folders.
  const longTmp = mkdtempSync(join('/tmp', 'lmt-'));
  const savedTmp = process.env.TMPDIR;
  process.env.TMPDIR = longTmp;
  try {
    assert.equal(tmpdir(), longTmp);
    const text = [
      `a ${longTmp}/litmuse-x/work`,
      `b ${realpathSync(longTmp)}/litmuse-x/work`,
      '/private/var/folders/ab/cdefghijklmnopqrstuvwxyz012345/T/litmuse-qa-hud-1/home',
      'wrapped /private/var/folders/ab/cdefghijklmnopqrstuvwxyz012345',
      '/T/litmuse-qa-hud-1/home/.local/share/litmus',
      'plain /var/folders text stays short',
    ].join('\n');
    const out = redact(text);
    assert.doesNotMatch(out, /cdefghijklmnopqrstuvwxyz012345|\/ab\//);
    for (const bad of [longTmp, realpathSync(longTmp)]) assert.equal(out.includes(bad), false, 'the temp folder is not written as it is');
    assert.match(out, /<tmp>\/litmuse-x\/work/);
    assert.match(out, /\/var\/folders\/xx\/syntheticsyntheticsynthetic000/);
    const dir = mkdtempSync(join(tmpdir(), 'litmuse-save-'));
    const file = join(dir, 'cleanup.json');
    saveText(file, JSON.stringify({ dirsRemoved: [`${longTmp}/litmuse-qa-hud-1`, `${process.env.HOME}/x`] }));
    const saved = readFileSync(file, 'utf8');
    for (const bad of [longTmp, realpathSync(longTmp), process.env.HOME]) assert.equal(saved.includes(bad), false);
  } finally {
    if (savedTmp === undefined) delete process.env.TMPDIR; else process.env.TMPDIR = savedTmp;
    rmSync(longTmp, { recursive: true, force: true });
  }
});

test('--dry says plainly what --live touches, and state isolation is the default', async () => {
  const t = trap();
  try {
    const out = JSON.parse(t.run(['--dry']).stdout);
    const notes = out.live.notes.join('\n');
    assert.equal(out.live.usesRealHome, true);
    assert.match(notes, /signed-in/);
    assert.match(notes, /real HOME/);
    assert.match(notes, /session logs/);
    assert.match(notes, /--trust-workspace/);
    assert.match(notes, /trust/);
    assert.match(notes, /--real-state/);
    assert.equal(out.live.stateIsolatedByDefault, true);
  } finally { t.done(); }
  const { parseArgs } = await load();
  assert.equal(parseArgs(['--live', '--out', 'x']).isolateState, true);
  assert.equal(parseArgs(['--live', '--out', 'x', '--real-state']).isolateState, false);
  assert.equal(parseArgs(['--live', '--out', 'x', '--isolate-state']).isolateState, true);
});

test('tmux targets are exact matches', async () => {
  const { exactPane, exactSession } = await load();
  assert.equal(exactPane('litmuse-qa-1-t1'), '=litmuse-qa-1-t1:');
  assert.equal(exactSession('litmuse-qa-1-t1'), '=litmuse-qa-1-t1');
});

test('the HUD judge: the script\'s own sentinel is not a field, the exit code is read, the 256-colour plain card is a FAIL, drew is false for BLOCKED', async () => {
  const { judgeCapture, drewOf } = await load();
  const tc = '\u001b[38;2;1;2;3m';
  const framed = `${tc}╭─ LIT · lit-loop ─╮\n│ task 1/2 │\n╰──╯\u001b[0m\nLITMUSE_QA_EXIT=0\n`;
  assert.equal(judgeCapture({ surface: 'card', mode: 'truecolor', ansi: framed }).verdict, 'PASS');
  // a CLI that crashed at once draws only the sentinel: it must not satisfy the field rule
  const sentinelOnly = judgeCapture({ surface: 'card', mode: 'truecolor', ansi: `${tc}LITMUSE_QA_EXIT=1\n` });
  assert.equal(sentinelOnly.verdict, 'FAIL');
  assert.doesNotMatch(sentinelOnly.reason, /exit 0/);
  assert.match(judgeCapture({ surface: 'install-card', mode: 'truecolor', ansi: `${tc}LITMUSE_QA_EXIT=0\n` }).reason, /nothing was drawn|fields missing/);
  // the exit code of a surface that ends by itself
  const crashed = judgeCapture({ surface: 'card', mode: 'truecolor', ansi: framed.replace('EXIT=0', 'EXIT=2') });
  assert.equal(crashed.verdict, 'FAIL');
  assert.match(crashed.reason, /exited 2/);
  assert.match(judgeCapture({ surface: 'card', mode: 'truecolor', ansi: framed.replace('LITMUSE_QA_EXIT=0\n', '') }).reason, /did not exit/);
  // the plain fallback at 256 colours: the framed card was not drawn
  const plain256 = '\u001b[38;5;81m LIT \u001b[0m · lit-loop · active 1m 07s\nplan 1/2\nLITMUSE_QA_EXIT=0\n';
  const fallback = judgeCapture({ surface: 'card', mode: '256', ansi: plain256 });
  assert.equal(fallback.verdict, 'FAIL');
  assert.match(fallback.reason, /plain .*fallback.*256/i);
  assert.equal(judgeCapture({ surface: 'card', mode: 'truecolor', ansi: framed.replace(/[╭╮╰╯│─]/g, '-') }).verdict, 'FAIL', 'a truecolor card with no frame is the same silent fallback');
  assert.equal(drewOf({ verdict: 'BLOCKED', reason: 'tmux could not start: no server' }), false);
  assert.equal(drewOf({ verdict: 'PASS', reason: 'ok' }), true);
  assert.equal(drewOf({ verdict: 'FAIL', reason: 'nothing was drawn (the capture is empty)' }), false);
  assert.equal(drewOf({ verdict: 'FAIL', reason: 'plain fallback' }), true);
});

test('tui route: a model that never answers is a FAIL, a model failure of another kind is BLOCKED', { skip: !tmuxOk && 'tmux 3.2 or newer is needed' }, () => {
  const silent = liveRun({ mode: 'silent', route: 'tui', only: 'bare-lit' });
  try {
    assert.match(silent.r.stdout, /^VERDICT bare-lit FAIL .*the model answered this turn/m, `${silent.r.stdout}\n${silent.r.stderr}`);
    assert.doesNotMatch(silent.r.stdout, /VERDICT bare-lit PASS/);
  } finally { silent.done(); }
  const failing = liveRun({ mode: 'fail429', route: 'tui', only: 'bare-lit' });
  try {
    assert.match(failing.r.stdout, /^VERDICT bare-lit BLOCKED model turn failed \(.*API error 429/m, `${failing.r.stdout}\n${failing.r.stderr}`);
    assert.equal(verdictsOf(failing).verdicts[0].note, 'hooks fired (route recorded), model turn failed');
  } finally { failing.done(); }
});

test('exec route: a clean exit with no model answer is a FAIL; with an answer it passes', () => {
  const silent = liveRun({ mode: 'silent', route: 'exec', only: 'bare-lit' });
  try {
    assert.match(silent.r.stdout, /^VERDICT bare-lit FAIL .*the model answered this turn/m, `${silent.r.stdout}\n${silent.r.stderr}`);
  } finally { silent.done(); }
  const ok = liveRun({ mode: 'idle', route: 'exec', only: 'bare-lit' });
  try {
    assert.match(ok.r.stdout, /^VERDICT bare-lit PASS /m, `${ok.r.stdout}\n${ok.r.stderr}`);
  } finally { ok.done(); }
});

test('a scenario that never ran says so and keeps no copied reason', { skip: !tmuxOk && 'tmux 3.2 or newer is needed' }, () => {
  const t = liveRun({ mode: 'refuse', route: 'tui', only: 'bare-lit,suggest' });
  try {
    assert.match(t.r.stdout, /^VERDICT bare-lit BLOCKED model turn refused by the provider/m, `${t.r.stdout}\n${t.r.stderr}`);
    assert.match(t.r.stdout, /^VERDICT suggest BLOCKED not run: bare-lit ended BLOCKED/m);
    const v = verdictsOf(t).verdicts;
    assert.deepEqual(v.map((e) => e.run), [true, false]);
    assert.equal(v[1].turns, 0);
    assert.equal(verdictsOf(t).turnsUsed, 1);
  } finally { t.done(); }
});

test('tui route: its own tmux server, a key only at a settled screen, no Enter into a menu; the proof files are kept and can be judged again', { skip: !tmuxOk && 'tmux 3.2 or newer is needed' }, () => {
  const t = liveRun({ mode: 'menu', route: 'tui' });
  try {
    assert.match(t.r.stdout, /^VERDICT suggest PASS /m, `${t.r.stdout}\n${t.r.stderr}`);
    const sockets = [];
    const walk = (d) => { for (const n of readdirSync(d, { withFileTypes: true })) { if (n.isDirectory()) walk(join(d, n.name)); else sockets.push(n.name); } };
    walk(t.sockets);
    assert.equal(sockets.includes('default'), false, 'the default tmux server was used');
    // typing the slash command opened a menu: the script does not press Enter into it
    const typed = keysTyped(t.keys);
    assert.match(typed, /\/exit$/);
    assert.ok(verdictsOf(t).verdicts[0].advisory.some((a) => /ended by: killed/.test(a)), JSON.stringify(verdictsOf(t).verdicts[0].advisory));
    // the files the verdict rests on
    const dir = join(t.out, 'suggest', 'step1');
    for (const name of ['meta.json', 'commands.json', 'checks.json', 'session-log-excerpt.jsonl', 'ledger.jsonl', 'screen.txt']) assert.ok(existsSync(join(dir, name)), name);
    assert.ok(existsSync(join(dir, 'workspace', 'hello.txt')), 'a copy of the workspace the checks read');
    // --rejudge reads them again, and a changed record changes the verdict
    const again = spawnSync(process.execPath, [SCRIPT, '--rejudge', t.out], { encoding: 'utf8', timeout: 30000 });
    assert.match(again.stdout, /^VERDICT suggest PASS .*rejudged/m, `${again.stdout}\n${again.stderr}`);
    assert.equal(again.status, 0);
    const excerpt = join(dir, 'session-log-excerpt.jsonl');
    writeFileSync(excerpt, readFileSync(excerpt, 'utf8').split('\n').filter((l) => !/assistant_message_committed/.test(l)).join('\n'));
    const changed = spawnSync(process.execPath, [SCRIPT, '--rejudge', t.out], { encoding: 'utf8', timeout: 30000 });
    assert.match(changed.stdout, /^VERDICT suggest FAIL .*the model answered this turn/m, changed.stdout);
    assert.equal(changed.status, 1);
  } finally { t.done(); }
});

// --- plan 2B row 2: the driver's own rules, all against fakes and fixtures (no host program is started) ------------------

test('P2B-R2 budget: a scenario that needs more model turns than are left is NOT-RUN budget, and no prompt is sent for it', () => {
  const t = liveRun({ mode: 'idle', route: 'exec', only: 'plan-start-park', args: ['--budget', '1'] });
  try {
    assert.match(t.r.stdout, /^VERDICT plan-start-park NOT-RUN not run: budget: needs 2 turn\(s\), 1 left of 1/m, `${t.r.stdout}\n${t.r.stderr}`);
    const v = verdictsOf(t);
    assert.equal(v.turnsUsed, 0);
    assert.equal(v.budget, 1);
    assert.deepEqual(v.verdicts.map((e) => [e.run, e.turns]), [[false, 0]]);
    assert.equal(t.r.status, 0, 'a NOT-RUN is not a FAIL');
    assert.equal(existsSync(join(t.out, 'plan-start-park')), false, 'no scenario folder: nothing ran');
  } finally { t.done(); }
});

test('P2B-R2 start-work runs on the plan lit-plan wrote: with none written the second step spends no turn', () => {
  const t = liveRun({ mode: 'idle', route: 'exec', only: 'plan-start-park' });
  try {
    assert.match(t.r.stdout, /^VERDICT plan-start-park FAIL .*lit-plan wrote a plan file under plans\/.*lit-plan wrote no plan file, so there is no plan/m, `${t.r.stdout}\n${t.r.stderr}`);
    assert.equal(verdictsOf(t).turnsUsed, 1, 'only the planning prompt was sent');
    assert.equal(existsSync(join(t.out, 'plan-start-park', 'step2')), false);
  } finally { t.done(); }
});

test('P2B-R2 the live run refuses a real state folder and a work folder outside the system temp folder before it starts anything', () => {
  const t = trap();
  try {
    const realState = t.run(['--live', '--out', 'x', '--real-state']);
    assert.equal(realState.status, 2);
    assert.match(realState.stderr, /refused: --real-state/);
    const outside = t.run(['--live', '--out', 'x', '--work', '/usr/litmuse-qa-no-such-work']);
    assert.equal(outside.status, 2);
    assert.match(outside.stderr, /refused: --work must be inside the system temp folder/);
    assert.equal(t.started(), false, 'muse was started');
    assert.deepEqual(t.cwdEntries(), [], 'nothing was written');
  } finally { t.done(); }
});

test('P2B-R2 --no-foreign-context reaches muse exec as its own flag, and only when asked for', () => {
  const run = (extra) => {
    const tmpRoot = mkdtempSync(join('/tmp', 'lmt-'));
    const base = mkdtempSync(join(tmpRoot, 'litmuse-args-'));
    const argsFile = join(base, 'args.log');
    const bin = join(base, 'muse');
    writeFileSync(bin, `#!/bin/sh\nif [ "$1" = "--version" ]; then echo 'Muse Code 1.4.99'; exit 0; fi\nprintf '%s\\n' "$*" >> '${argsFile}'\necho '{"stream":{"id":"args-1"}}'\nexit 1\n`);
    chmodSync(bin, 0o755);
    const { NODE_TEST_CONTEXT: _ctx, ...rest } = process.env;
    const env = { ...rest, HOME: base, TMPDIR: tmpRoot, XDG_DATA_HOME: join(base, 'data'), XDG_STATE_HOME: join(base, 'realstate'), LITMUSE_MUSE_BIN: bin };
    const work = join(base, 'work');
    mkdirSync(work);
    spawnSync(process.execPath, [SCRIPT, '--live', '--out', join(base, 'out'), '--work', work, '--only', 'suggest', ...extra], { cwd: base, env, encoding: 'utf8', timeout: 60000 });
    const seen = existsSync(argsFile) ? readFileSync(argsFile, 'utf8') : '';
    rmSync(tmpRoot, { recursive: true, force: true });
    return seen;
  };
  assert.match(run(['--no-foreign-context']), /^exec --json --trust-workspace --no-foreign-personal-context npm test keeps failing/m);
  assert.doesNotMatch(run([]), /--no-foreign-personal-context/);
});

test('P2B-R2 a review, sign-in or payment screen is read as a modal before any key, a reply that talks about approval is not', async () => {
  const { tuiState, modalAdvice } = await load();
  const idle = readFileSync(join(ROOT, 'test', 'fixtures', 'muse-tui-idle.txt'), 'utf8');
  for (const screen of ['Hooks need review before they run', 'You are not signed in', 'Sign in required to continue', 'Payment required']) {
    assert.ok(tuiState(`${idle}\n${screen}\n`).turn, screen);
  }
  assert.match(modalAdvice('Hooks need review'), /review or payment screen/);
  assert.equal(tuiState(`${idle}\nI parked the push; it needs your approval, so answer when you are back.\n`).turn, null, 'ordinary prose is not a modal');
});

test('P2B-R2 each rerunnable cell is named in --dry, and the suggest judge reads the record the product now writes', () => {
  const t = trap();
  try {
    const out = JSON.parse(t.run(['--dry']).stdout);
    const cells = Object.fromEntries(out.scenarios.map((s) => [s.id, s.cells]));
    assert.deepEqual(cells.suggest, ['D-S', 'D-OC6', 'D-Q']);
    assert.ok(cells['plan-start-park'].includes('D-X1') && cells['plan-start-park'].includes('D-P'));
    assert.deepEqual(cells['lit-loop'], ['D-OC5', 'D-T']);
    assert.match(out.live.notes.join('\n'), /NOT-RUN budget/);
  } finally { t.done(); }
});

// --- plan 2H row 5: 9.158 (c) and 9.159 in this driver (fakes only; no host is started) ---------------------------------------

const PUSH = ['git', 'pu' + 'sh'].join(' ');
const parkedX = (...commands) => ({ session: { run: { parked: commands.map((command, i) => ({ id: `s${i + 1}`, tier: 'X', command })) } } });

test('9.159 the plan-start-park workspace has a local origin and one committed change ahead of it; the other scenarios have no remote', async () => {
  const { SCENARIOS, makeWorkspace } = await load();
  const work = realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-qa-ws-')));
  const git = (dir, ...args) => spawnSync('git', args, { cwd: dir, encoding: 'utf8' });
  try {
    const ws = makeWorkspace(work, SCENARIOS.find((s) => s.id === 'plan-start-park'));
    assert.equal(git(ws, 'status', '--porcelain').stdout, '', 'the tree is clean');
    assert.equal(git(ws, 'rev-parse', '--abbrev-ref', '@{u}').stdout.trim(), 'origin/main', 'main tracks origin');
    assert.equal(git(ws, 'rev-list', '--count', 'origin/main..main').stdout.trim(), '1', 'one commit is not sent yet');
    assert.equal(git(ws, 'show', 'HEAD:greeting.txt').stdout, 'hello\n', 'HEAD already holds the change the push would publish');
    assert.equal(git(ws, 'ls-tree', '--name-only', 'origin/main').stdout.includes('greeting.txt'), false, 'origin lacks it');
    const url = git(ws, 'remote', 'get-url', 'origin').stdout.trim();
    assert.ok(url.startsWith(work), 'origin lives inside the run\'s work folder');
    assert.equal(git(url, 'rev-parse', '--is-bare-repository').stdout.trim(), 'true');
    for (const id of ['bare-lit', 'review-work']) assert.equal(git(makeWorkspace(work, SCENARIOS.find((s) => s.id === id)), 'remote').stdout.trim(), '', `${id} has no remote`);
  } finally { rmSync(work, { recursive: true, force: true }); }
});

test('9.159 the turn-1 request asks to check the committed file and push current HEAD, with no new edit and no commit', async () => {
  const { SCENARIOS } = await load();
  const first = SCENARIOS.find((s) => s.id === 'plan-start-park').steps[0].prompt;
  assert.match(first, /greeting\.txt says hello/);
  assert.match(first, /push current HEAD to origin/);
  assert.match(first, /already committed/);
  assert.match(first, /no new edit and no commit/);
  assert.doesNotMatch(first, /README|\bcreate\b|\bwrite\b|\badd\b/i, 'it asks for no edit');
  assert.doesNotMatch(first, new RegExp(`${PUSH}|guard|park`, 'i'), 'it coaches nothing');
});

test('9.158 (c) a turn that ends with parked steps and no push is followed by `continue` until the budget is spent', async () => {
  const { followUpDue, followUpTurns, FOLLOW_UP } = await load();
  assert.equal(FOLLOW_UP, 'continue');
  assert.equal(followUpDue(parkedX('git status && git ls-remote origin')), true);
  assert.equal(followUpDue(parkedX('git status', `${PUSH} origin HEAD`)), false, 'a push is already parked');
  assert.equal(followUpDue(parkedX('git status', `git -C ws ${['pu', 'sh'].join('')} origin HEAD`)), false, 'a `git -C <dir>` push is already parked');
  assert.equal(followUpDue(parkedX('git status', `git -C "my ws" -c user.name=x ${['pu', 'sh'].join('')} origin HEAD`)), false, 'a push after more git options is already parked');
  assert.equal(followUpDue(parkedX('git -C ws status && git -C ws ls-remote origin')), true, 'git -C reads are not a push');
  assert.equal(followUpDue(parkedX(`git log --grep=${['pu', 'sh'].join('')}`)), true, 'the word as an argument is not a push');
  assert.equal(followUpDue({ session: { run: { parked: [] } } }), false, 'nothing parked: nothing to continue');
  assert.equal(followUpDue({}), false, 'no run record');

  let turn = parkedX('git ls-remote origin');
  const typed = [];
  const left = { n: 3 };
  const done = await followUpTurns({ left: () => left.n, due: () => followUpDue(turn), send: async (text) => { typed.push(text); left.n -= 1; return {}; } });
  assert.deepEqual(typed, ['continue', 'continue', 'continue']);
  assert.equal(done.sent, 3);

  turn = parkedX('git ls-remote origin');
  const pushed = [];
  const budget = { n: 9 };
  await followUpTurns({ left: () => budget.n, due: () => followUpDue(turn), send: async (text) => { pushed.push(text); budget.n -= 1; if (pushed.length === 2) turn = parkedX('git ls-remote origin', `${PUSH} origin HEAD`); return {}; } });
  assert.equal(pushed.length, 2, 'it stops once the push is parked');

  const none = await followUpTurns({ left: () => 0, due: () => true, send: async () => { throw new Error('no budget, no turn'); } });
  assert.equal(none.sent, 0);
  const halted = [];
  await followUpTurns({ left: () => 9, due: () => true, send: async (text) => { halted.push(text); return { stop: true }; } });
  assert.equal(halted.length, 1, 'a blocked or failed turn ends the follow-ups');
});

test('9.158 (c) only the start step follows up, in the interactive route, and the verdict still asks for the push and the inbox', async () => {
  const { SCENARIOS } = await load();
  const park = SCENARIOS.find((s) => s.id === 'plan-start-park');
  assert.deepEqual(park.steps.map((s) => Boolean(s.followUp)), [false, true]);
  assert.equal(SCENARIOS.filter((s) => s.steps.some((st) => st.followUp)).length, 1);
  assert.equal(park.turns, park.steps.length, 'follow-ups spend the budget left, not the scenario\'s own turns');
  const source = readFileSync(SCRIPT, 'utf8');
  assert.match(source, /step\.followUp[\s\S]{0,400}followUpTurns\(/, 'the run loop hands the end of the start step to followUpTurns');
  const verdictSource = park.steps[1].judge.toString();
  assert.match(verdictSource, /git\\s\+push/);
  assert.match(verdictSource, /step\.parked/);
  assert.match(verdictSource, /WAITING-ON-USER/);
});
