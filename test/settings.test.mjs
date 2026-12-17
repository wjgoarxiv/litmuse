// C15 one settings command: `litmuse config` lists every setting with its value and choices and writes nothing;
// `config <key> <value>` changes one, prints `KEY: value`; a wrong key or value exits 64 and writes nothing.
// C08 `mark`, C14 `permissionMode`, C05 `club`, C13 `autoUpdate` live here too.
import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT } from './helpers.mjs';
import { cardChoice, motionOff } from '../lib/sunset.mjs';

const BIN = join(ROOT, 'bin', 'litmuse.mjs');

function home() {
  const h = realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-settings-')));
  const env = { PATH: process.env.PATH, HOME: h, XDG_DATA_HOME: join(h, 'd'), XDG_STATE_HOME: join(h, 's'), XDG_CONFIG_HOME: join(h, 'c') };
  const cwd = join(h, 'proj');
  mkdirSync(cwd);
  const run = (...args) => spawnSync(process.execPath, [BIN, 'config', ...args], { cwd, env, encoding: 'utf8', input: '' });
  const config = join(h, 'd', 'litmuse', 'config.json');
  return { h, env, cwd, run, config };
}

test('C15 a bare config lists every key with its value and choices, and writes nothing', () => {
  const s = home();
  const r = s.run();
  assert.equal(r.status, 0, r.stderr);
  for (const line of [/agentFile\s+on\s+\(on, off\)/, /autonomy\s+zero-touch\s+\(zero-touch, ask\)/, /receiptGate\s+shadow/, /verifyNudge\s+off/,
    /parkPing\s+on/, /notify\s+off\s+\(off, finish, finish\+sound\)/, /glyphs\s+auto\s+\(auto, round, square\)/, /motion\s+full\s+\(full, subtle, off\)/, /look\s+auto\s+\(auto, framed, plain\)/,
    /accent\s+cyan/, /appearance\s+auto\s+\(auto, dark, light\)/, /band\s+on\s+\(on, off\)/,
    /style\s+off\s+\(eli5, asd-ste100, off\)/, /mark\s+on\s+\(on, meta, off\)/, /club\s+on\s+\(on, off\)/, /permissionMode\s+safe\s+\(safe, balanced, yolo\)/,
    /autoHandoff\s+off/, /autoUpdate\s+off\s+\(host-no:/, /attribution\s+off\s+\(host-no:/]) assert.match(r.stdout, line);
  assert.equal(existsSync(s.config), false, 'listing writes nothing');
});

test('C15 a change prints KEY: value and the next reader sees it', () => {
  const s = home();
  const a = s.run('autonomy', 'ask');
  assert.equal(a.status, 0);
  assert.match(a.stdout, /^AUTONOMY: ask/m);
  assert.equal(JSON.parse(readFileSync(s.config, 'utf8')).autonomy, 'ask');
  assert.match(s.run('mark', 'meta').stdout, /^MARK: meta/m);
  assert.match(s.run('motion', 'off').stdout, /^MOTION: off/m);
  assert.equal(motionOff({ ...s.env }), true, 'the card reads the saved motion');
  assert.equal(motionOff({ ...s.env, LITMUSE_MOTION: 'full' }), false, 'the environment still wins');
  s.run('look', 'plain');
  assert.equal(cardChoice({ ...s.env }), 'plain');
  assert.match(s.run('style', 'eli5').stdout, /^STYLE: eli5/m);
  assert.match(s.run('glyphs', 'round').stdout, /^GLYPHS: round/m);
  assert.match(s.run('autoHandoff', '60').stdout, /^AUTOHANDOFF: 60/m);
  assert.ok(existsSync(join(s.cwd, '.litmuse', 'handoff', 'auto.json')));
  const list = s.run().stdout;
  assert.match(list, /autonomy\s+ask/);
  assert.match(list, /mark\s+meta/);
  assert.match(list, /style\s+eli5/);
  assert.match(list, /autoHandoff\s+60/);
});

test('C15 must never: a wrong value or key exits 64 and leaves the file byte-identical; the error names every key', () => {
  const s = home();
  s.run('autonomy', 'ask');
  const before = readFileSync(s.config);
  const mtime = statSync(s.config).mtimeMs;
  const bad = s.run('autonomy', 'maybe');
  assert.equal(bad.status, 64);
  assert.match(bad.stdout, /zero-touch, ask/);
  assert.equal(s.run('mark', 'yes').status, 64);
  assert.equal(s.run('permissionMode', 'turbo').status, 64);
  assert.equal(s.run('autoUpdate', 'on').status, 64, 'a host-no key cannot be switched on');
  const unknown = s.run('frobnicate', 'on');
  assert.equal(unknown.status, 64);
  for (const key of ['agentFile', 'autonomy', 'receiptGate', 'verifyNudge', 'parkPing', 'notify', 'glyphs', 'motion', 'look', 'accent', 'appearance', 'band', 'style', 'mark', 'club', 'permissionMode', 'autoHandoff']) assert.match(unknown.stdout, new RegExp(key));
  assert.deepEqual(readFileSync(s.config), before);
  assert.equal(statSync(s.config).mtimeMs, mtime);
});

test('C14 permissionMode only prints the Muse flag for the chosen mode; it writes no Muse setting', () => {
  const s = home();
  const r = s.run('permissionMode', 'balanced');
  assert.equal(r.status, 0);
  assert.match(r.stdout, /PERMISSIONMODE: balanced[^]*muse --approval-mode on-request/);
  assert.match(s.run('permissionMode', 'yolo').stdout, /muse --yolo/);
  assert.equal(existsSync(join(s.h, 'c', 'muse')), false, 'no Muse settings were written');
});

test('C15 config is in --help', () => {
  const r = spawnSync(process.execPath, [BIN, '--help'], { encoding: 'utf8', env: { PATH: process.env.PATH, HOME: home().h } });
  assert.match(r.stdout, /config\s+Show every setting, or change one: config <key> <value>/);
});

test('C14 install --permission-mode is checked before anything runs; the chosen mode is saved and only its flag printed', async () => {
  const s = home();
  const { parse } = await import('../lib/flags.mjs');
  assert.equal(parse(['install', '--permission-mode', 'balanced']).flags.permissionMode, 'balanced');
  assert.match(parse(['install', '--permission-mode', 'turbo']).problem, /--permission-mode takes safe, balanced, yolo/);
  assert.match(parse(['doctor', '--permission-mode', 'safe']).problem, /works with install and update/);
  const { installPermissionLine } = await import('../lib/settings.mjs');
  assert.equal(installPermissionLine(s.env, undefined), null, 'must never: no pick, nothing saved');
  assert.equal(existsSync(s.config), false);
  assert.match(installPermissionLine(s.env, 'yolo'), /PERMISSION_MODE: yolo[^]*muse --yolo/);
  assert.equal(JSON.parse(readFileSync(s.config, 'utf8')).permissionMode, 'yolo');
});

test('row 20 commands: each new command is in --help and in both reference guides', () => {
  const help = spawnSync(process.execPath, [BIN, '--help'], { encoding: 'utf8', env: { PATH: process.env.PATH, HOME: home().h } }).stdout;
  const en = readFileSync(join(ROOT, 'docs', 'reference.md'), 'utf8');
  const ko = readFileSync(join(ROOT, 'docs', 'reference_ko-KR.md'), 'utf8');
  for (const cmd of ['config', 'prune', 'sessions', 'invite', 'agent-file project', 'public-read', 'workflow-check', 'workflow-stage', 'prune-versions', '--permission-mode', 'evidence', 'path', 'run']) {
    assert.ok(help.replace(/\s+/g, ' ').includes(cmd), `--help: ${cmd}`);
    for (const [name, doc] of [['reference.md', en], ['reference_ko-KR.md', ko]]) assert.ok(doc.includes(cmd), `${name}: ${cmd}`);
  }
});
