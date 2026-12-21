import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { readConfig, writeConfig } from '../lib/config.mjs';
import { parse } from '../lib/flags.mjs';
import { composeCard, cardLines } from '../lib/framed-card.mjs';
import { glyphChoice, roundEndsLine, roundGlyphs } from '../lib/glyphs.mjs';
import { ICON_FONT, ownedIconFont, removeIconFont } from '../lib/icon-font.mjs';
import { FONT_FILES, fontFolder } from '../lib/guard.mjs';
import { install } from '../lib/install.mjs';
import { paths } from '../lib/paths.mjs';
import { gauge, progressOf } from '../plugin/lib/rewind/gauge.mjs';
import { FONT_PINS, installFont, startFontInstall } from '../plugin/hooks/lib/font.mjs';
import { collect, sandbox } from './helpers.mjs';

const yes = () => true;
const no = () => false;
const CAPS = /[\ue0b4\ue0b6]/u;
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const FONT = Buffer.from('font bytes '.repeat(50));
const LICENSE = Buffer.from('licence text');

// A zip of `[name, bytes, deflated]` entries (the same shape as the one in icon-font.test.mjs).
function zipOf(entries) {
  const local = [];
  const central = [];
  let at = 0;
  for (const [name, bytes, deflated] of entries) {
    const data = deflated ? deflateRawSync(bytes) : bytes;
    const head = Buffer.alloc(30 + name.length);
    head.writeUInt32LE(0x04034b50, 0);
    head.writeUInt16LE(name.length, 26);
    head.write(name, 30);
    const row = Buffer.alloc(46 + name.length);
    row.writeUInt32LE(0x02014b50, 0);
    row.writeUInt16LE(deflated ? 8 : 0, 10);
    row.writeUInt32LE(data.length, 20);
    row.writeUInt16LE(name.length, 28);
    row.writeUInt32LE(at, 42);
    row.write(name, 46);
    local.push(head, data);
    central.push(row);
    at += head.length + data.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(at, 16);
  return Buffer.concat([...local, ...central, end]);
}
const ZIP = zipOf([['SymbolsNerdFontMono-Regular.ttf', FONT, true], ['LICENSE', LICENSE, false]]);
const PINS = {
  ...ICON_FONT, sha256: sha(ZIP),
  files: ICON_FONT.files.map((f) => ({ ...f, sha256: sha(f.name === FONT_FILES.font ? FONT : LICENSE) })),
};

function box(platform = 'darwin') {
  const { env, home } = sandbox();
  const archive = join(home, 'archive.zip');
  writeFileSync(archive, ZIP);
  const full = { ...env, LITMUSE_ICON_FONT_SOURCE: archive };
  const dir = fontFolder({ env: full, platform });
  const spawned = [];
  const hasFont = () => existsSync(join(dir ?? home, FONT_FILES.font));
  const font = { platform, pins: PINS, fetchImpl: () => assert.fail('downloaded'), hasFont, spawn: (...a) => { spawned.push(a); return {}; } };
  return { env: full, home, dir, font, spawned };
}
const go = async (b, flags = {}) => {
  const out = collect();
  const code = await install({ env: b.env, flags: { yes: true, ...flags }, interactive: false, print: out.print, tty: false, font: b.font });
  return { code, text: out.text(), lines: out.lines, last: out.lines.at(-1) };
};

// R1 (a), (b): the font comes with install and update, with no question and no flag.
test('install with no icon font adds it on macOS and Linux without a flag or a question', async () => {
  for (const platform of ['darwin', 'linux']) {
    const b = box(platform);
    const r = await go(b);
    assert.equal(r.code, 0);
    assert.match(r.text, /^ICON_FONT: added .*SymbolsNerdFontMono-Regular\.ttf$/m, platform);
    assert.deepEqual(readFileSync(join(b.dir, FONT_FILES.font)), FONT);
    assert.match(r.last, /^ROUND_ENDS: check \(/);
    const again = await go(b);
    assert.doesNotMatch(again.text, /ICON_FONT/, 'a font that is here is not mentioned again');
  }
});

test('a dry run names the font it would add and writes nothing', async () => {
  const b = box('darwin');
  const r = await go(b, { dryRun: true });
  assert.match(r.text, /icon font +add SymbolsNerdFontMono-Regular\.ttf .*from .*archive\.zip/);
  assert.equal(existsSync(b.dir), false);
});

test('Windows gets no font and no line about it', async () => {
  const b = box('win32');
  const r = await go(b);
  assert.equal(r.code, 0);
  assert.doesNotMatch(r.text, /ICON_FONT/);
});

test('an offline or failed font download prints one line and the install still exits 0', async () => {
  const b = box('darwin');
  writeFileSync(b.env.LITMUSE_ICON_FONT_SOURCE, 'nothing');
  const r = await go(b);
  assert.equal(r.code, 0);
  assert.equal(r.lines.filter((l) => l.startsWith('ICON_FONT:')).length, 1);
  assert.match(r.text, /^ICON_FONT: not installed \(the archive does not match its pinned SHA-256\)$/m);
  assert.match(r.last, /^ROUND_ENDS: square \(font not installed \(.*SHA-256\); run .*install --yes to try again\)$/);
  assert.doesNotMatch(r.text, /--round|--glyphs/);
});

// R2 (c), (f): auto is the only choice.
test('a saved square or round is read as auto', () => {
  const { env } = sandbox();
  for (const saved of ['square', 'round', 'auto']) {
    writeConfig(env, { glyphs: saved });
    assert.deepEqual(glyphChoice(env), { choice: 'auto', from: 'default' }, saved);
    assert.equal(roundGlyphs({ ...env, WT_SESSION: 'x' }, no), true, `${saved}: the terminal still decides`);
    assert.equal(roundGlyphs({ ...env, SSH_CONNECTION: 'x' }, yes), false, `${saved}: SSH still draws plain`);
  }
});

test('only LITMUSE_GLYPHS=square changes the rule; round and nerd in the variable are auto', () => {
  assert.equal(roundGlyphs({ LITMUSE_GLYPHS: 'square', WT_SESSION: 'x' }, yes), false);
  assert.equal(roundGlyphs({ LITMUSE_GLYPHS: 'Square', TERM_PROGRAM: 'vscode' }, yes), false);
  assert.equal(roundGlyphs({ LITMUSE_GLYPHS: 'round', SSH_CONNECTION: 'x' }, yes), false, 'round is no longer a choice');
  assert.equal(roundGlyphs({ LITMUSE_GLYPHS: 'nerd' }, no), false);
  assert.equal(roundGlyphs({ LITMUSE_GLYPHS: 'auto', WT_SESSION: 'x' }, no), true);
});

test('--glyphs takes only auto, and auto is quiet', async () => {
  for (const value of ['square', 'round', 'oval']) assert.match(parse(['install', '--glyphs', value]).problem, /--glyphs takes auto/, value);
  assert.equal(parse(['install', '--glyphs', 'auto']).problem, null);
  assert.equal(parse(['install', '--yes', '--round']).problem, null, 'an old install line still parses');
  const b = box('win32');
  const dry = await go(b, { glyphs: 'auto', dryRun: true });
  assert.doesNotMatch(dry.text, /round ends/i);
  const r = await go(b, { glyphs: 'auto' });
  assert.doesNotMatch(r.text, /GLYPHS/);
  assert.equal(readConfig(b.env).glyphs, undefined, 'nothing is saved');
});

test('ROUND_ENDS has no saved state and names a fix without --round or --glyphs', () => {
  const { env } = sandbox();
  const line = (over = {}, extra = {}) => roundEndsLine({ env: { ...env, ...extra }, tty: false, platform: 'darwin', iconFont: no, ...over });
  writeConfig(env, { glyphs: 'round' });
  assert.match(line(), /^ROUND_ENDS: square \(no icon font; run npx .* install --yes\)$/, 'a saved round shows nothing');
  assert.match(line({ iconFont: yes }), /^ROUND_ENDS: check \(/);
  assert.match(line({ surface: false }), /^ROUND_ENDS: square \(no surface enabled; run npx .* install --yes\)$/);
  assert.match(line({ iconFont: yes }, { LITMUSE_GLYPHS: 'square' }), /^ROUND_ENDS: square \(LITMUSE_GLYPHS is square; unset it\)$/);
  assert.match(line({}, { SSH_CONNECTION: 'x' }), /^ROUND_ENDS: square \(SSH;/);
  for (const text of [line(), line({ iconFont: yes }), line({ fontWhy: 'no net' }), line({}, { SSH_CONNECTION: 'x' }), line({ platform: 'win32' })]) {
    assert.doesNotMatch(text, /--round|--glyphs|shown/, text);
  }
});

// R3 (d), (e): no brackets, and no caps when the rule says no font.
const NOW = Date.UTC(2026, 10, 25);
const at = new Date(NOW).toISOString();
const frame = { skill: 'start-work', family: 'main', stage: 'work', role: 'spine', status: 'active', n: 1, total: 3, at };
const state = () => [{
  active: true, route: 'start-work', session: 's', activeMs: 192_000, updated: NOW, now: NOW, noColor: false,
  plan: { file: 'plans/todo.md', total: 3, done: 1, next: { row: 2, text: 'Add the flag' }, mtimeMs: NOW },
  lanes: [{ id: 'lit-executor', type: 'litmuse/lit-executor', status: 'running', elapsedMs: 5000 }], goal: null,
  threads: { rows: [{ session: 's', skill: 'start-work', stage: 'work', status: 'active', gauge: gauge(1, 3) }], omitted: 0 },
}, { frames: [frame], skills: ['start-work'], tool: { name: 'bash', ms: 12_000, ok: true }, ctx: { used: 120_000, percent: 42 }, branch: 'main' }];
const drawn = (round) => {
  const [c, f] = state();
  const view = composeCard(c, f, { width: 99, round, working: true, version: '1.2.3' });
  const grid = view.grid(null);
  return { text: grid.map((row) => row.map((cell) => cell?.ch ?? ' ').join('')).join('\n'), ansi: cardLines(grid, 99).join('\n') };
};

test('with no font the card draws no caps and no brackets; with a font it draws round', () => {
  const plain = drawn(false);
  assert.doesNotMatch(plain.ansi, CAPS);
  assert.doesNotMatch(plain.text, /[\][]/u, 'no bracket anywhere on the card');
  const round = drawn(true);
  assert.match(round.ansi, CAPS);
  assert.doesNotMatch(round.text, /[\][]/u);
  assert.equal(roundGlyphs({ HOME: '/nowhere' }, no), false, 'auto with no font and no terminal word is plain');
  assert.equal(roundGlyphs({ HOME: '/nowhere' }, yes), true, 'auto with a font is round');
});

test('a progress gauge is the cells and the count, with no brackets', () => {
  assert.equal(gauge(3, 5), '▉▉▉░░ 3/5');
  assert.equal(gauge(0, 3), '░░░ 0/3');
  assert.equal(gauge(40, 40), '▉▉▉▉▉▉▉▉▉▉ 40/40');
  assert.equal(gauge(1, 40), '▉░░░░░░░░░ 1/40');
  assert.equal(gauge(2, null), '… 2 steps');
  assert.equal(gauge(1, null), '… 1 step');
  assert.equal(gauge(null, null), '… running');
  assert.doesNotMatch(progressOf(2, 3).gauge, /[\][]/u);
});

// R1 session start: a detached font install, at most once a day, never waited for.
const DAY = 24 * 3600 * 1000;
function startBox(platform = 'darwin') {
  const { env, home } = sandbox();
  const calls = [];
  const common = { env, platform, spawnWorker: () => { calls.push('spawn'); return 1; }, hasFont: no };
  return { env, home, calls, common, throttle: join(paths(env).data, 'font-attempt.json') };
}

test('a session start with no font spawns one detached install and records the day', () => {
  const b = startBox();
  assert.equal(startFontInstall({ ...b.common, now: NOW }), 'spawned');
  assert.deepEqual(b.calls, ['spawn']);
  assert.equal(JSON.parse(readFileSync(b.throttle, 'utf8')).at, NOW);
  assert.equal(startFontInstall({ ...b.common, now: NOW + 60_000 }), 'throttled');
  assert.equal(startFontInstall({ ...b.common, now: NOW + DAY - 1 }), 'throttled');
  assert.deepEqual(b.calls, ['spawn'], 'once a day');
  assert.equal(startFontInstall({ ...b.common, now: NOW + DAY }), 'spawned');
  assert.deepEqual(b.calls, ['spawn', 'spawn']);
});

test('a session start spawns nothing where a font is here, on Windows, or when the throttle file is odd', () => {
  const here = startBox();
  assert.equal(startFontInstall({ ...here.common, hasFont: yes, now: NOW }), 'here');
  assert.equal(startFontInstall({ ...here.common, hasFont: () => assert.fail('scanned again'), now: NOW + 1000 }), 'throttled', 'the font folders are read once a day');
  assert.deepEqual(here.calls, []);
  const win = startBox();
  assert.equal(startFontInstall({ ...win.common, platform: 'win32', now: NOW }), 'unsupported');
  assert.equal(existsSync(win.throttle), false);
  const odd = startBox();
  mkdirSync(dirname(odd.throttle), { recursive: true });
  writeFileSync(odd.throttle, 'not json');
  assert.equal(startFontInstall({ ...odd.common, now: NOW }), 'spawned', 'a broken file counts as no record');
  const future = startBox();
  mkdirSync(dirname(future.throttle), { recursive: true });
  writeFileSync(future.throttle, JSON.stringify({ at: NOW + 10 * DAY }));
  assert.equal(startFontInstall({ ...future.common, now: NOW }), 'spawned', 'a stamp from the future does not hold it off');
});

test('the real spawn returns in well under 200 ms while the child keeps running', () => {
  const b = startBox();
  const worker = join(b.home, 'slow-worker.mjs');
  writeFileSync(worker, 'setTimeout(() => {}, 30000);\n');
  const started = performance.now();
  const result = startFontInstall({ env: b.env, platform: 'darwin', now: NOW, hasFont: no, worker });
  const took = performance.now() - started;
  assert.equal(result, 'spawned');
  assert.ok(took < 200, `took ${took} ms`);
  const pid = JSON.parse(readFileSync(b.throttle, 'utf8')).pid;
  assert.ok(Number.isInteger(pid) && pid > 0);
  process.kill(pid);
});


// The worker the hook starts is the plugin's own copy of the font installer: same pins, same files, same list.
test('the worker carries the same pins as the installer', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(FONT_PINS)), JSON.parse(JSON.stringify(ICON_FONT)));
});

test('the worker adds both files and the list that uninstall reads, and adds nothing twice', async () => {
  const b = box('darwin');
  const first = await installFont({ env: b.env, platform: 'darwin', pins: PINS, hasFont: b.font.hasFont });
  assert.equal(first.status, 'added');
  assert.deepEqual(readFileSync(join(b.dir, FONT_FILES.font)), FONT);
  assert.deepEqual(readFileSync(join(b.dir, FONT_FILES.license)), LICENSE);
  assert.deepEqual(ownedIconFont({ env: b.env, platform: 'darwin' }).remove.map((p) => p.split('/').at(-1)), [FONT_FILES.font, FONT_FILES.license]);
  assert.equal((await installFont({ env: b.env, platform: 'darwin', pins: PINS, hasFont: b.font.hasFont })).status, 'here');
  removeIconFont({ env: b.env, platform: 'darwin' });
  assert.equal(existsSync(join(b.dir, FONT_FILES.font)), false, 'uninstall removes what the worker added');
});

test('the worker never fails loudly: a bad archive, a missing source and a hang all end quietly', async () => {
  const b = box('darwin');
  writeFileSync(b.env.LITMUSE_ICON_FONT_SOURCE, 'nothing');
  assert.equal((await installFont({ env: b.env, platform: 'darwin', pins: PINS, hasFont: b.font.hasFont })).status, 'failed');
  assert.equal(existsSync(join(b.dir, FONT_FILES.font)), false);
  assert.equal((await installFont({ env: { ...b.env, LITMUSE_ICON_FONT_SOURCE: join(b.home, 'gone.zip') }, platform: 'darwin', pins: PINS, hasFont: b.font.hasFont })).status, 'failed');
  const keepAlive = setInterval(() => {}, 50); // the timeout timer is unref'd; a real socket keeps the worker alive, so the test must too
  const hang = await installFont({
    env: { ...b.env, LITMUSE_ICON_FONT_SOURCE: undefined }, platform: 'darwin', pins: PINS, hasFont: b.font.hasFont, timeoutMs: 20,
    fetchImpl: (_url, { signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason))),
  });
  clearInterval(keepAlive);
  assert.equal(hang.status, 'failed');
  assert.match(hang.why, /60 seconds|timed out/);
  assert.equal((await installFont({ env: b.env, platform: 'win32', pins: PINS, hasFont: b.font.hasFont })).status, 'unsupported');
});
