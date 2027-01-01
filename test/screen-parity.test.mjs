// Row 20 Part 2 (screen parity): H01, H03, H04, H06, H08, C05 (club card look), X27, X31, Y03.
import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT } from './helpers.mjs';
import { cardFacts } from '../lib/card-facts.mjs';
import { cardText, watchView } from '../lib/card-view.mjs';
import { composeCard, cardState } from '../lib/framed-card.mjs';
import { accentHex, motionMode, sceneOn } from '../lib/sunset.mjs';
import { buildCard, fmtQuiet, planProgress, renderCard, waitingOf } from '../lib/stage-card.mjs';
import { colourDepth } from '../lib/mark.mjs';
import { finishNotices, parkPings } from '../lib/park-ping.mjs';
import { contextNow, sessionMeta, turnUsage } from '../plugin/hooks/lib/context-usage.mjs';
import { clubOn, recordInvite } from '../plugin/hooks/lib/invite.mjs';
import { recordLaneStart, stageFile, touchLaneActivity } from '../plugin/hooks/lib/stage.mjs';

const BIN = join(ROOT, 'bin', 'litmuse.mjs');
const NOW = Date.UTC(2026, 11, 16, 12, 0, 0);
const at = new Date(NOW).toISOString();
const words = (rows) => rows.map((row) => row.map((cell) => cell?.ch ?? ' ').join('')).join('\n');

function envBox() {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-screen-')));
  const cwd = join(home, 'proj');
  mkdirSync(cwd, { recursive: true });
  const env = {
    PATH: process.env.PATH,
    HOME: home,
    XDG_DATA_HOME: join(home, 'd'),
    XDG_STATE_HOME: join(home, 's'),
    XDG_CONFIG_HOME: join(home, 'c'),
    LANG: 'en_US.UTF-8',
    LC_ALL: 'en_US.UTF-8',
    TERM: 'xterm-256color',
    COLORTERM: 'truecolor',
  };
  return { home, cwd, env };
}

const baseCard = (over = {}) => ({
  active: true,
  route: 'start-work',
  session: 's1',
  activeMs: 192_000,
  updated: NOW,
  now: NOW,
  noColor: false,
  plan: { file: 'plans/demo.md', total: 3, done: 1, next: { row: 2, text: 'Ship it' }, mtimeMs: NOW, allOpenBlocked: false },
  lanes: [],
  goal: null,
  threads: { rows: [{ session: 's1', skill: 'start-work', stage: 'work', status: 'active', gauge: '1/3' }], omitted: 0 },
  waiting: false,
  parked: [],
  ...over,
});

const baseFacts = (over = {}) => ({
  frames: [{ skill: 'start-work', family: 'main', stage: 'work', status: 'active', n: 1, total: 3, at }],
  skills: ['start-work'],
  tool: null,
  ctx: { used: 120_000, percent: 12, limit: 1_000_000 },
  branch: 'main',
  model: null,
  lastPrompt: null,
  turn: null,
  handoff: null,
  ...over,
});

test('H01 weaker form: model, window size and clipped last prompt appear from session log; never invents 5h/weekly limits', () => {
  const lines = [
    { payload: { kind: 'user', content: `hello\u0007world ${'x'.repeat(300)}` } },
    { payload: { kind: 'run', event: { kind: 'model_completed', model: 'muse-pro', effort: 'high', estimated_prompt_tokens: 400_000 } } },
  ];
  const meta = sessionMeta(lines);
  assert.equal(meta.model, 'muse-pro');
  assert.equal(meta.effort, 'high');
  assert.ok(meta.lastPrompt.length <= 64);
  assert.doesNotMatch(meta.lastPrompt, /[\u0000-\u001f]/u, 'control characters blanked');
  assert.match(meta.lastPrompt, /^hello world /);

  const view = composeCard(baseCard(), baseFacts({ model: { name: 'muse-pro', effort: 'high' }, lastPrompt: meta.lastPrompt }), { width: 110, round: true, working: true });
  const text = words(view.grid(null));
  assert.match(text, /muse-pro \(high\)/);
  assert.match(text, /1m/);
  assert.match(text, /hello world /);
  assert.doesNotMatch(text, /\b5h\b|\b1w\b|weekly/i, 'must never invent 5h/weekly limits');

  const dirty = sessionMeta([{ payload: { kind: 'run', event: { model: 'muse\u0001pro', effort: 'hi\ngh' } } }]);
  assert.equal(dirty.model, 'muse pro');
  assert.equal(dirty.effort, 'hi gh');
  assert.doesNotMatch(`${dirty.model ?? ''}${dirty.effort ?? ''}`, /[\u0000-\u001f\u007f-\u009f]/u);
});

test('H03 turn weight and cache rate: sums requests, hides when empty, omits cache % when no cache fields, resets on new turn', () => {
  const two = [
    { payload: { kind: 'user', content: 'run tests' } },
    { payload: { kind: 'run', event: { kind: 'model_completed', usage: { input_tokens: 1000, cache_creation_input_tokens: 200, cache_read_input_tokens: 8000 } } } },
    { payload: { kind: 'run', event: { kind: 'model_completed', usage: { input_tokens: 500, cache_creation_input_tokens: 0, cache_read_input_tokens: 9000 } } } },
  ];
  const r = turnUsage(two);
  assert.deepEqual(r, { added: 1700, read: 17000, total: 18700, cachePercent: 91 });

  const noCache = [
    { payload: { kind: 'user', content: 'hi' } },
    { payload: { kind: 'run', event: { kind: 'model_completed', usage: { input_tokens: 1500 } } } },
  ];
  const r2 = turnUsage(noCache);
  assert.equal(r2.added, 1500);
  assert.equal(r2.cachePercent, null, 'must never show cache % without cache fields');

  const junk = turnUsage([{ payload: { kind: 'run', event: { kind: 'model_completed', usage: { input_tokens: 1000, cache_read_input_tokens: 'nope' } } } }]);
  assert.equal(junk.added, 1000);
  assert.equal(junk.cachePercent, null, 'a cache key with a junk value is not a cache figure');

  const bad = [
    { payload: { kind: 'run', event: { kind: 'model_completed', usage: { input_tokens: -5, cache_read_input_tokens: 'nan' } } } },
  ];
  assert.equal(turnUsage(bad), null, 'negative/text counts treated as 0 and hidden when total is 0');

  const reset = [
    ...two,
    { payload: { kind: 'user', content: 'next turn' } },
  ];
  assert.equal(turnUsage(reset), null, 'new turn resets figures');

  const ambiguous = [{ payload: { kind: 'run', event: { kind: 'model_completed', usage_includes_cache: 'unknown', usage: { input_tokens: 1000, cache_read_input_tokens: 100 } } } }];
  const amb = turnUsage(ambiguous);
  assert.ok(amb.added > 0);
  assert.equal(amb.cachePercent, null, 'a provider that does not say whether cache is inside the input hides the cache percent');

  const withCacheText = words(composeCard(baseCard(), baseFacts({ turn: r }), { width: 118, round: true, working: true }).grid(null));
  assert.match(withCacheText, /turn \+1\.7k · cache 91%/);
  const noCacheText = words(composeCard(baseCard(), baseFacts({ turn: r2 }), { width: 118, round: true, working: true }).grid(null));
  assert.match(noCacheText, /turn \+1\.5k/);
  assert.doesNotMatch(noCacheText, /cache/i);
});

test('H04 accent, appearance, motion subtle and colour depth env override; NO_COLOR and TERM=dumb emit no escapes', () => {
  const box = envBox();
  assert.equal(colourDepth({ env: { ...box.env, NO_COLOR: '1' }, isTTY: true }), 'none');
  assert.equal(colourDepth({ env: { ...box.env, TERM: 'dumb' }, isTTY: true }), 'none');
  assert.equal(colourDepth({ env: { ...box.env, LITMUSE_HUD_COLOR_DEPTH: '256' }, isTTY: true }), '256');
  assert.equal(colourDepth({ env: { ...box.env, LITMUSE_HUD_COLOR_DEPTH: 'plain' }, isTTY: true }), 'none');
  assert.equal(colourDepth({ env: { ...box.env, NO_COLOR: '1', LITMUSE_HUD_COLOR_DEPTH: 'truecolor' }, isTTY: true }), 'none', 'NO_COLOR always wins');
  assert.equal(colourDepth({ env: { ...box.env, COLORTERM: '', TERM: 'xterm-256color' }, isTTY: true }), '256');
  assert.equal(colourDepth({ env: { ...box.env, LITMUSE_HUD_COLOR_DEPTH: '16' }, isTTY: true }), 'none', 'a 16-colour force stays plain: the mark needs the 256-colour cube');

  const runCfg = (...args) => spawnSync(process.execPath, [BIN, 'config', ...args], { cwd: box.cwd, env: box.env, encoding: 'utf8', input: '' });
  assert.equal(runCfg('motion', 'subtle').status, 0);
  assert.equal(runCfg('accent', 'pink').status, 0);
  assert.equal(runCfg('appearance', 'light').status, 0);
  assert.equal(motionMode(box.env), 'subtle');
  assert.equal(accentHex(box.env), '#ff2d8a');
  assert.equal(sceneOn({ depth: 'truecolor', env: box.env, cols: 100 }), false, 'appearance light keeps the framed scene off');
  assert.equal(runCfg('look', 'framed').status, 0);
  assert.equal(sceneOn({ depth: 'truecolor', env: box.env, cols: 100 }), false, 'appearance light keeps the framed scene off even when look is framed');
  assert.equal(sceneOn({ depth: 'truecolor', env: { ...box.env, LITMUSE_CARD: 'framed', LITMUSE_HUD_APPEARANCE: 'light' }, cols: 100 }), false);
  assert.match(readFileSync(join(box.env.XDG_DATA_HOME, 'litmuse', 'config.json'), 'utf8'), /"motion": "subtle"/);
  const plainOut = cardText(baseCard({ noColor: true }), { env: { ...box.env, NO_COLOR: '1' }, stream: { isTTY: true, columns: 100 }, cwd: box.cwd, version: '1.1.0', now: NOW });
  assert.doesNotMatch(plainOut, /\u001b\[/u, 'must never emit ANSI escapes under NO_COLOR');
});

test('a non-UTF-8 locale gives plain card output even when the terminal announces colour', () => {
  const box = envBox();
  const c = { ...box.env, LC_ALL: 'C', LANG: 'C', TERM: 'xterm-256color', COLORTERM: 'truecolor' };
  assert.equal(colourDepth({ env: c, isTTY: true }), 'none');
  assert.equal(colourDepth({ env: { ...c, LITMUSE_HUD_COLOR_DEPTH: 'truecolor' }, isTTY: true }), 'none', 'a forced depth does not beat a non-UTF-8 locale');
  assert.equal(colourDepth({ env: { ...box.env, LC_ALL: 'en_US.UTF-8' }, isTTY: true }), 'truecolor');
  const out = cardText(baseCard(), { env: c, stream: { isTTY: true, columns: 100 }, cwd: box.cwd, version: '1.1.0', now: NOW });
  assert.doesNotMatch(out, /\u001b\[/u);
});

test('H06 notify setting: off gives no finish notice; finish emits once for done or 3m+ turn; parkPing supports osc777', () => {
  const box = envBox();
  const doneCard = baseCard({ plan: { file: 'plans/demo.md', total: 3, done: 3, next: null, mtimeMs: NOW } });
  assert.equal(finishNotices(doneCard, box.env, { now: NOW }), '', 'default notify off emits nothing');

  mkdirSync(join(box.env.XDG_DATA_HOME, 'litmuse'), { recursive: true });
  writeFileSync(join(box.env.XDG_DATA_HOME, 'litmuse', 'config.json'), JSON.stringify({ notify: 'finish', parkPing: 'osc777' }));
  const n1 = finishNotices(doneCard, box.env, { now: NOW });
  assert.match(n1, /LIT complete · plans\/demo\.md/);
  assert.equal(finishNotices(doneCard, box.env, { now: NOW }), '', 'deduplicated: never notifies twice for same completion');

  const longTurn = baseCard({ activeMs: 4 * 60_000, updated: NOW - 20 * 60_000 });
  const n2 = finishNotices(longTurn, box.env, { now: NOW, working: false });
  assert.match(n2, /LIT turn finished · start-work · 4m 00s/);

  const osc777 = parkPings({ session: 's1', parked: [{ id: 'p1', text: 'git push' }] }, box.env);
  assert.match(osc777, /^\u001b\]777;notify;LIT waiting;git push/u);
  const escaped = parkPings({ session: 's1', parked: [{ id: 'p2', text: 'git\u0007push' }] }, box.env);
  assert.match(escaped, /LIT waiting;git push · type lit approve/);
  assert.doesNotMatch(escaped, /git\u0007push/);
});

test('H08 waiting rows and parked steps: parked with open task is NOT YOUR TURN; all-blocked shows approval needed or waiting on you', () => {
  const box = envBox();
  mkdirSync(join(box.cwd, 'plans'), { recursive: true });
  writeFileSync(join(box.cwd, 'plans', 'p1.md'), '- [x] 1. Done\n- [ ] 2. Open task\n');
  const openPlan = planProgress(box.cwd, 'plans/p1.md');
  assert.equal(openPlan.allOpenBlocked, false);

  const runningWithParked = baseCard({ plan: openPlan, parked: [{ id: 'p1', text: 'git push' }, { id: 'p2', text: 'npm publish' }] });
  assert.equal(waitingOf(runningWithParked), false, 'must never show YOUR TURN when an open task can still run');
  const txt1 = words(composeCard(runningWithParked, baseFacts(), { width: 100, round: true, working: true }).grid(null));
  assert.match(txt1, /2 parked/);
  assert.doesNotMatch(txt1, /YOUR TURN/);

  writeFileSync(join(box.cwd, 'plans', 'p2.md'), '- [x] 1. Done\n- [ ] 2. BLOCKED: needs approval\n');
  const blockedPlan = planProgress(box.cwd, 'plans/p2.md');
  assert.equal(blockedPlan.allOpenBlocked, true);

  // The run writes the mark on the line below the row; one row without it can still run.
  const noted = (...rows) => { writeFileSync(join(box.cwd, 'plans', 'p3.md'), `- [x] 1. Done\n${rows.join('\n')}\n`); return planProgress(box.cwd, 'plans/p3.md'); };
  const allNoted = noted('- [ ] 2. Ship it', '  BLOCKED: needs approval', '- [ ] 3. Tell them', '  - IMPOSSIBLE: the list is gone');
  assert.deepEqual([allNoted.allOpenBlocked, allNoted.blockedCount], [true, 2]);
  assert.equal(cardState(baseCard({ plan: allNoted, parked: [] }), baseFacts(), false).id, 'turn');
  const someNoted = noted('- [ ] 2. Ship it', '  BLOCKED: needs approval', '- [ ] 3. Tell them');
  assert.deepEqual([someNoted.allOpenBlocked, someNoted.blockedCount], [false, 1]);
  assert.equal(waitingOf(baseCard({ plan: someNoted, parked: [] })), false);
  const ticked = noted('- [x] 2. Ship it', '  BLOCKED: needed approval');
  assert.deepEqual([ticked.allOpenBlocked, ticked.blockedCount], [false, 0]);

  const needsApproval = baseCard({ plan: blockedPlan, parked: [{ id: 'p1', text: 'git push', runnable: true }] });
  assert.equal(waitingOf(needsApproval), true);
  assert.equal(cardState(needsApproval, baseFacts(), false).id, 'turn');
  const txt2 = words(composeCard(needsApproval, baseFacts(), { width: 100, round: true, working: false }).grid(null));
  assert.match(txt2, /paused · approval needed/);
  assert.match(txt2, /YOUR TURN/);

  const waitingOnly = baseCard({ plan: blockedPlan, parked: [] });
  assert.equal(waitingOf(waitingOnly), true);
  const txt3 = words(composeCard(waitingOnly, baseFacts(), { width: 100, round: true, working: false }).grid(null));
  assert.match(txt3, /paused · waiting on you/);

  const asked = baseCard({ waiting: true, parked: [] });
  assert.equal(waitingOf(asked), true);
  const txt4 = words(composeCard(asked, baseFacts(), { width: 100, round: true, working: false }).grid(null));
  assert.match(txt4, /YOUR TURN/);
  assert.match(txt4, /paused · waiting on you/);
});

test('C05 club look on the card: recorded invite turns card gold; config club off restores normal look', () => {
  const box = envBox();
  recordInvite('alice', box.env);
  assert.equal(clubOn(box.env), true);
  const clubView = composeCard(baseCard(), baseFacts(), { width: 100, round: true, working: false, club: clubOn(box.env) });
  const clubRows = clubView.grid(null);
  assert.match(words(clubRows), /★ club/);
  const hasGold = clubRows[0].some((cell) => cell?.fg === '#f5c542' || cell?.fg === '#ffd970');
  assert.equal(hasGold, true, 'club card uses gold border/accent');

  const runCfg = (...args) => spawnSync(process.execPath, [BIN, 'config', ...args], { cwd: box.cwd, env: box.env, encoding: 'utf8', input: '' });
  assert.equal(runCfg('club', 'off').status, 0);
  assert.equal(clubOn(box.env), false);
  const normalView = composeCard(baseCard(), baseFacts(), { width: 100, round: true, working: false, club: clubOn(box.env) });
  assert.doesNotMatch(words(normalView.grid(null)), /★ club/);
});

test('X27 quiet-helper warning: lane silent for 12m turns amber with quiet for 12m and wake it?', () => {
  const stalledCard = baseCard({
    lanes: [{ id: 'l1', type: 'litmuse/lit-executor', status: 'running', elapsedMs: 12 * 60_000, quietMs: 12 * 60_000, stalled: true }],
  });
  const rows = composeCard(stalledCard, baseFacts(), { width: 100, round: true, working: true }).grid(null);
  const text = words(rows);
  assert.match(text, /quiet for 12m/);
  assert.match(text, /wake it\?/);
  const laneRow = rows.find((r) => r.map((c) => c?.ch ?? ' ').join('').includes('quiet for 12m'));
  assert.ok(laneRow.some((c) => c?.fg === '#ffaf3c'), 'stalled lane row is amber');

  const freshCard = baseCard({
    lanes: [{ id: 'l1', type: 'litmuse/lit-executor', status: 'running', elapsedMs: 12 * 60_000, quietMs: 30_000, stalled: false }],
  });
  assert.doesNotMatch(words(composeCard(freshCard, baseFacts(), { width: 100, round: true, working: true }).grid(null)), /quiet for/);

  const box = envBox();
  const sid = 'q27';
  const payload = { session_id: sid, cwd: box.cwd, agent_id: 'a1', agent_type: 'litmuse/lit-executor' };
  recordLaneStart(payload, box.env);
  const file = stageFile(box.cwd, sid, box.env);
  const rec = JSON.parse(readFileSync(file, 'utf8'));
  rec.lanes[0].lastActivityAt -= 12 * 60_000;
  rec.lanes[0].startedAt -= 12 * 60_000;
  writeFileSync(file, JSON.stringify(rec));
  const stalledLive = buildCard({ cwd: box.cwd, session: sid, env: box.env });
  assert.equal(stalledLive.lanes[0].stalled, true);
  assert.match(fmtQuiet(stalledLive.lanes[0].quietMs), /quiet for 12m/);
  touchLaneActivity(payload, box.env);
  const beaten = buildCard({ cwd: box.cwd, session: sid, env: box.env });
  assert.equal(beaten.lanes[0].stalled, false);

  const hookPayload = { session_id: 'beat27', cwd: box.cwd, agent_id: 'a9', agent_type: 'litmuse/lit-executor', tool_name: 'read_file', tool_input: { path: 'a.mjs' } };
  recordLaneStart(hookPayload, box.env);
  const beatFile = stageFile(box.cwd, 'beat27', box.env);
  const planted = JSON.parse(readFileSync(beatFile, 'utf8'));
  planted.lanes[0].lastActivityAt = Date.now() - 12 * 60_000;
  planted.lanes[0].startedAt = planted.lanes[0].lastActivityAt;
  writeFileSync(beatFile, JSON.stringify(planted));
  const hook = spawnSync(process.execPath, [join(ROOT, 'plugin', 'hooks', 'post-tool-use.mjs')], { input: JSON.stringify(hookPayload), env: box.env, encoding: 'utf8' });
  assert.equal(hook.status, 0, hook.stderr);
  const refreshed = JSON.parse(readFileSync(beatFile, 'utf8'));
  assert.ok(refreshed.lanes[0].lastActivityAt > planted.lanes[0].lastActivityAt, 'post-tool-use refreshes the lane it names');
});

test('X31 weaker form: handoff@60% when auto-handoff is on, handoff ⚠ when invalid, hidden when off', () => {
  const onText = words(composeCard(baseCard(), baseFacts({ handoff: { percent: 60 } }), { width: 118, round: true, working: true }).grid(null));
  assert.match(onText, /handoff@60%/);
  const badText = words(composeCard(baseCard(), baseFacts({ handoff: { invalid: true } }), { width: 118, round: true, working: true }).grid(null));
  assert.match(badText, /handoff ⚠/);
  const offText = words(composeCard(baseCard(), baseFacts({ handoff: null }), { width: 118, round: true, working: true }).grid(null));
  assert.doesNotMatch(offText, /handoff/);
});

test('Y03 band setting: config band off hides the card between tasks and shows it while a route is active', () => {
  const box = envBox();
  const runCfg = (...args) => spawnSync(process.execPath, [BIN, 'config', ...args], { cwd: box.cwd, env: box.env, encoding: 'utf8', input: '' });
  assert.equal(runCfg('band', 'off').status, 0);
  assert.match(runCfg('band', 'off').stdout, /^BAND: off/m);

  const idleCard = baseCard({ active: false, route: null, plan: null, threads: { rows: [], omitted: 0 } });
  const hidden = cardText(idleCard, { env: box.env, stream: { isTTY: true, columns: 100 }, cwd: box.cwd, version: '1.1.0', now: NOW });
  assert.equal(hidden, '', 'band off hides card between tasks');

  const watched = watchView(idleCard, { env: box.env, stream: { isTTY: true, columns: 100, rows: 24 }, cwd: box.cwd, version: '1.1.0', now: NOW });
  assert.equal(watched.moving, false);
  assert.deepEqual(watched.frame(0), []);

  const activeOut = cardText(baseCard(), { env: box.env, stream: { isTTY: true, columns: 100 }, cwd: box.cwd, version: '1.1.0', now: NOW });
  assert.ok(activeOut.length > 0, 'band off still shows the card while a route is active');
});

test('X33 terminal safe form: motion off holds one still frame; the app draws no backdrop from here', () => {
  const box = envBox();
  const runCfg = (...args) => spawnSync(process.execPath, [BIN, 'config', ...args], { cwd: box.cwd, env: box.env, encoding: 'utf8', input: '' });
  assert.equal(runCfg('motion', 'off').status, 0);
  const watched = watchView(baseCard(), { env: box.env, stream: { isTTY: true, columns: 100, rows: 24 }, cwd: box.cwd, version: '1.1.0', now: NOW });
  assert.equal(watched.moving, false);
  const still = watched.frame(null);
  assert.ok(still.length > 1);
  assert.equal(still.join('\n'), watched.frame(null).join('\n'));
});

test('H08 a reply that starts WAITING-ON-USER puts YOUR TURN on the card until the next prompt', () => {
  const box = envBox();
  const hook = (name, payload) => spawnSync(process.execPath, [join(ROOT, 'plugin', 'hooks', `${name}.mjs`)], {
    input: JSON.stringify(payload), cwd: box.cwd, encoding: 'utf8', env: box.env,
  });
  const sid = 'h08w';
  hook('user-prompt-submit', { prompt: 'lit loop fix the card', session_id: sid, turn_id: 't1', cwd: box.cwd });
  hook('stop', { session_id: sid, turn_id: 't1', cwd: box.cwd, last_assistant_message: 'WAITING-ON-USER: pick a look' });
  const card = buildCard({ cwd: box.cwd, session: sid, env: box.env, now: NOW });
  assert.equal(card.waiting, true);
  const text = renderCard(card);
  assert.match(text, /YOUR TURN/);
  assert.match(text, /waiting on you/);
  hook('user-prompt-submit', { prompt: 'the framed one', session_id: sid, turn_id: 't2', cwd: box.cwd });
  const after = buildCard({ cwd: box.cwd, session: sid, env: box.env, now: NOW });
  assert.equal(after.waiting, false);
  assert.doesNotMatch(renderCard(after), /waiting on you/);
});
