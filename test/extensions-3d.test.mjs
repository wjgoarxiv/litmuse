// The pack carries a seventh family, 3dscenes (seven skills), on top of the ten that left LitMuse. The seven have no
// same-name stub here: nothing in the plugin bundle or in a hook names them. Each test builds its own shelf and never
// reaches the network.
import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { sandbox, collect, museCalls, ROOT } from './helpers.mjs';
import { extensionsCommand, extPaths, TOTAL } from '../lib/extensions.mjs';
import { install } from '../lib/install.mjs';
import { doctor } from '../lib/doctor.mjs';
import { MOVED } from '../plugin/hooks/lib/moved.mjs';

const TEN = Object.keys(MOVED);
const THREE_D = ['3d-director', '3d-build', '3d-lookdev', '3d-assets', '3d-web', '3d-review', '3d-plant'];
const ALL = [...TEN, ...THREE_D];

function writeEdition(root, id, version = 'v1') {
  const dir = join(root, 'variants', 'litmuse', id);
  mkdirSync(join(dir, 'references'), { recursive: true });
  writeFileSync(join(dir, 'SKILL.md'), `---\nname: ${id}\ndescription: ${id} edition ${version}\n---\nbody ${version}\n`);
  writeFileSync(join(dir, 'references', 'notes.md'), `notes ${version}\n`);
}

function shelf(ids = ALL, version = 'v1') {
  const root = mkdtempSync(join(tmpdir(), 'litmuse-3d-shelf-'));
  for (const id of ids) writeEdition(root, id, version);
  return root;
}

const g = (args, cwd) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd, encoding: 'utf8' });
const commitAll = (root, msg) => { g(['init', '-q'], root); g(['add', '.'], root); g(['commit', '-qm', msg], root); };

function setup() {
  const { home, env } = sandbox();
  const ws = join(home, 'ws');
  mkdirSync(ws, { recursive: true });
  const p = extPaths(env);
  const run = async (args, flags = {}, { interactive = false, ask } = {}) => {
    const out = collect();
    const code = await extensionsCommand({ args, flags, env, print: out.print, cwd: ws, interactive, ask });
    return { code, text: out.text() };
  };
  const lock = () => JSON.parse(readFileSync(p.lock, 'utf8')).skills;
  return { home, env, ws, p, run, lock, data: join(env.XDG_DATA_HOME, 'litmuse') };
}

const installedIds = (p) => ALL.filter((id) => existsSync(join(p.skills, id, 'SKILL.md')));

test('the catalogue is the ten moved skills, then the seven 3D skills in order: 17 in 7 families', async () => {
  const { run } = setup();
  assert.equal(TOTAL, 17);
  const listed = JSON.parse((await run(['list'], { json: true })).text).extensions;
  assert.deepEqual(listed.map((r) => r.id), ALL);
  assert.deepEqual(listed.slice(10).map((r) => r.family), Array(7).fill('3dscenes'));
  assert.equal(new Set(listed.map((r) => r.family)).size, 7);
  const text = (await run(['list'])).text;
  for (const id of THREE_D) assert.match(text, new RegExp(`${id} +not installed`));
});

test('no 3D skill has a stub, a route word or text in the plugin bundle or a hook', () => {
  for (const id of THREE_D) {
    assert.ok(!existsSync(join(ROOT, 'plugin', 'skills', id)), `${id}: no stub folder`);
    assert.ok(!(id in MOVED), `${id}: not in the hook-side stub table`);
  }
  const lock = JSON.parse(readFileSync(join(ROOT, 'skills.lock.json'), 'utf8'));
  assert.ok(!JSON.stringify(lock).includes('3d-director'), 'the lock names no 3D skill');
});

test('one 3D id installs, lists as installed, updates to current and removes cleanly (no stub to put back)', async () => {
  const { env, p, run, lock } = setup();
  const from = shelf();
  const real = await run(['install', '3d-web'], { from, yes: true });
  assert.equal(real.code, 0, real.text);
  assert.ok(existsSync(join(p.skills, '3d-web', 'SKILL.md')));
  assert.match(lock()['3d-web'].source.path, /variants\/litmuse\/3d-web$/);
  const row = JSON.parse((await run(['list'], { json: true })).text).extensions.find((r) => r.id === '3d-web');
  assert.deepEqual([row.state, row.family], ['installed', '3dscenes']);
  assert.match((await run(['update', '3d-web'], { from, yes: true })).text, /3d-web: current/);
  const gone = await run(['remove', '3d-web'], { yes: true });
  assert.equal(gone.code, 0, gone.text);
  assert.ok(!existsSync(join(p.skills, '3d-web')));
  assert.ok(!lock()['3d-web'], 'Muse dropped its record');
  assert.ok(existsSync(join(p.backups, readdirSync(p.backups)[0], '3d-web', 'SKILL.md')), 'moved aside, never deleted');
  assert.ok(museCalls(env).some((c) => c[1] === 'uninstall' && c.includes('3d-web')));
});

test('--family 3dscenes installs the seven; --all installs all 17; an unknown family names 3dscenes', async () => {
  const { p, run } = setup();
  const from = shelf();
  assert.equal((await run(['install'], { from, yes: true, family: '3dscenes' })).code, 0);
  assert.deepEqual(installedIds(p), THREE_D);
  assert.equal((await run(['install'], { from, yes: true, all: true })).code, 0);
  assert.deepEqual(installedIds(p), ALL);
  const bad = await run(['install'], { from, family: 'nope' });
  assert.equal(bad.code, 2);
  assert.match(bad.text, /the families are .*video-covers, 3dscenes/);
  const wrong = await run(['install', 'not-a-skill'], { from });
  assert.match(wrong.text, /The 17: .*3d-plant\./);
});

test('doctor counts the 3D skills in the total', async () => {
  const { env, run } = setup();
  await run(['install', '3d-web', '3d-plant'], { from: shelf(), yes: true });
  const d = collect();
  await doctor({ env, flags: { offline: true }, print: d.print });
  assert.match(d.text(), /INFO extensions: 2 of 17 installed, nothing to fix/);
});

test('help names the 3D family and the count', async () => {
  const { run } = setup();
  const h = (await run(['help'])).text;
  assert.match(h, /3dscenes/);
  assert.match(h, /The 17 /);
});

// The end-of-install offer.
const isPackQuestion = (q) => /extensions/i.test(q);
const answering = (packAnswer, asked = [], cards = []) => async (q, opts) => {
  asked.push(q);
  if (isPackQuestion(q)) { cards.push(opts?.card); return packAnswer; }
  return false;
};

test('a person with the ten who never said no is offered only the missing seven, and the offer names 3D scenes', async () => {
  const { env, p, run } = setup();
  const from = shelf();
  await run(['install', ...TEN], { from, yes: true });
  assert.deepEqual(installedIds(p), TEN);
  const asked = [];
  const cards = [];
  const out = collect();
  await install({ env, flags: { from }, interactive: true, ask: answering(false, asked, cards), print: out.print });
  const q = asked.filter(isPackQuestion);
  assert.deepEqual(q, ['Install 7 LitFamily extensions now? [y/N] ']);
  assert.match(cards[0].note, /3D scenes/);
  assert.match(cards[0].note, /Blender/);
  assert.match(cards[0].note, /Yes installs 7 of them/);
  assert.deepEqual(installedIds(p), TEN, 'Enter (No) installs nothing');
  assert.ok(existsSync(join(env.XDG_DATA_HOME, 'litmuse', 'extension-offer.json')), 'the No is kept');
});

test('a person who said No before is not asked again, even though the pack grew', async () => {
  const { env, p, run, data } = setup();
  const from = shelf();
  await run(['install', ...TEN], { from, yes: true });
  mkdirSync(data, { recursive: true });
  writeFileSync(join(data, 'extension-offer.json'), `${JSON.stringify({ declined: true, at: '2026-12-01T00:00:00.000Z' })}\n`);
  const asked = [];
  await install({ env, flags: { from }, interactive: true, ask: answering(true, asked), print: () => {} });
  assert.equal(asked.filter(isPackQuestion).length, 0);
  assert.deepEqual(installedIds(p), TEN);
});

test('a yes to the offer installs the missing seven and nothing else', async () => {
  const { env, p, run } = setup();
  const from = shelf();
  await run(['install', ...TEN], { from, yes: true });
  const out = collect();
  await install({ env, flags: { from }, interactive: true, ask: answering(true), print: out.print });
  assert.deepEqual(installedIds(p), ALL);
  assert.match(out.text(), /installed 3d-director into/);
  assert.doesNotMatch(out.text(), /installed lit-pptx into/);
});

test('a first install with nothing here offers all 17 and names the families', async () => {
  const { env } = setup();
  const cards = [];
  await install({ env, flags: { from: shelf() }, interactive: true, ask: answering(false, [], cards), print: () => {} });
  assert.match(cards[0].note, /Yes installs 17 of them/);
  assert.match(cards[0].note, /decks, documents, sheets, figures, design, video covers and 3D scenes/i);
});

test('the one line after install and the notice name 17 skills and 3D scenes', async () => {
  const { env } = setup();
  const out = collect();
  await install({ env, flags: { yes: true }, interactive: false, print: out.print });
  assert.match(out.text(), /17 skills \(decks, documents, sheets, figures, design, video covers and 3D scenes\) are LitFamily extensions/);
  assert.match(out.text(), /extensions install --all \(it asks y\/N\)/);
});

// A cached copy of the shelf that is older than the 3D editions.
test('a real install --yes fetches the cached clone before it looks for a 3D edition', async () => {
  const { env, p, run } = setup();
  const origin = shelf(TEN);
  commitAll(origin, 'ten');
  env.LITMUSE_EXTENSIONS_REPO = `file://${origin}`;
  assert.equal((await run(['install', 'visual-qa'], { yes: true })).code, 0);
  assert.ok(!existsSync(join(p.cache, 'variants', 'litmuse', '3d-web')), 'the cache predates the 3D editions');
  for (const id of THREE_D) writeEdition(origin, id);
  g(['add', '.'], origin);
  g(['commit', '-qm', '3d'], origin);
  const dry = await run(['install', '3d-web']);
  assert.match(dry.text, /Compared with the cached copy; --yes fetches first/);
  const r = await run(['install', '3d-web'], { yes: true });
  assert.equal(r.code, 0, r.text);
  assert.ok(existsSync(join(p.skills, '3d-web', 'SKILL.md')));
});

test('the offer finds the 3D editions in a cached clone that predates them', async () => {
  const { env, p, run } = setup();
  const origin = shelf(TEN);
  commitAll(origin, 'ten');
  env.LITMUSE_EXTENSIONS_REPO = `file://${origin}`;
  assert.equal((await run(['install', ...TEN], { yes: true })).code, 0);
  assert.deepEqual(installedIds(p), TEN);
  for (const id of THREE_D) writeEdition(origin, id);
  g(['add', '.'], origin);
  g(['commit', '-qm', '3d'], origin);
  const asked = [];
  const out = collect();
  await install({ env, flags: {}, interactive: true, ask: answering(true, asked), print: out.print });
  assert.deepEqual(asked.filter(isPackQuestion), ['Install 7 LitFamily extensions now? [y/N] ']);
  assert.deepEqual(installedIds(p), ALL, out.text());
});
