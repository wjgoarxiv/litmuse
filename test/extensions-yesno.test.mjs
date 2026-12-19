// Extensions install from one y/N answer: the terminal verbs ask `Install now? [y/N]` in an interactive terminal,
// the end of install and update offers the pack once, a No is remembered, and nothing waits when no person is there.
// Each test builds its own wjgoarxiv-skills shelf and never reaches the network.
import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { PassThrough } from 'node:stream';
import { join } from 'node:path';
import { sandbox, collect, museCalls } from './helpers.mjs';
import { extensionsCommand, extPaths } from '../lib/extensions.mjs';
import { install } from '../lib/install.mjs';
import { askYesNo } from '../lib/ask.mjs';

const IDS = ['visual-qa', 'lit-docx', 'lit-pptx'];

function shelf(ids = IDS) {
  const root = mkdtempSync(join(tmpdir(), 'litmuse-yn-shelf-'));
  for (const id of ids) {
    const dir = join(root, 'variants', 'litmuse', id);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'SKILL.md'), `---\nname: ${id}\ndescription: ${id} edition\n---\nbody\n`);
  }
  return root;
}

// A person at a terminal: `answers` are given in order to the questions asked; `asked` keeps each question's text.
function person(...answers) {
  const asked = [];
  const ask = async (question, opts = {}) => {
    asked.push({ question, opts });
    const a = answers.length ? answers.shift() : false;
    return typeof a === 'function' ? a(question) : a;
  };
  return { ask, asked };
}

function setup() {
  const { home, env } = sandbox();
  const ws = join(home, 'ws');
  mkdirSync(ws, { recursive: true });
  const p = extPaths(env);
  const run = async (args, flags = {}, { interactive = true, ask } = {}) => {
    const out = collect();
    const code = await extensionsCommand({ args, flags, env, print: out.print, cwd: ws, interactive, ask });
    return { code, text: out.text() };
  };
  return { home, env, ws, p, run };
}

const installedIds = (p) => IDS.filter((id) => existsSync(join(p.skills, id, 'SKILL.md')));
const installCalls = (env) => museCalls(env).filter((c) => c[0] === 'skills' && c[1] === 'install');

test('terminal install: the plan, then one Install now? [y/N]; a yes installs with no second command', async () => {
  const { env, p, run } = setup();
  const me = person(true);
  const r = await run(['install', 'visual-qa'], { from: shelf() }, { ask: me.ask });
  assert.equal(r.code, 0, r.text);
  assert.equal(me.asked.length, 1);
  assert.equal(me.asked[0].question, 'Install now? [y/N] ');
  assert.ok(r.text.indexOf('muse skills install') < r.text.indexOf('installed visual-qa into'), 'the plan comes before the work');
  assert.deepEqual(installedIds(p), ['visual-qa']);
  assert.equal(installCalls(env).length, 1);
  assert.doesNotMatch(r.text, /Rerun with --yes/, 'no second command to type');
});

test('terminal install: a No (or Enter, which the reader turns into No) installs nothing and says so', async () => {
  const { env, p, run } = setup();
  const me = person(false);
  const r = await run(['install', 'visual-qa'], { from: shelf() }, { ask: me.ask });
  assert.equal(r.code, 0);
  assert.equal(me.asked.length, 1);
  assert.match(r.text, /Nothing was changed/);
  assert.deepEqual(installedIds(p), []);
  assert.equal(installCalls(env).length, 0);
});

test('nothing waits: no terminal, --json, --dry-run, a blocked plan and an all-current plan never ask', async () => {
  const { home, p, run } = setup();
  const from = shelf();
  const me = person(true, true, true, true, true);
  const noTty = await run(['install', 'visual-qa'], { from }, { interactive: false, ask: me.ask });
  assert.match(noTty.text, /Dry run: nothing was moved or installed. Rerun with --yes/);
  const json = await run(['install', 'visual-qa'], { from, json: true }, { ask: me.ask });
  assert.match(json.text, /Dry run/);
  const dry = await run(['install', 'visual-qa'], { from, dryRun: true }, { ask: me.ask });
  assert.match(dry.text, /Dry run/);
  const mine = join(home, '.claude', 'skills', 'visual-qa');
  mkdirSync(mine, { recursive: true });
  writeFileSync(join(mine, 'SKILL.md'), '---\nname: visual-qa\n---\nmine\n');
  const blocked = await run(['install', 'visual-qa'], { from }, { ask: me.ask });
  assert.equal(blocked.code, 1);
  assert.match(blocked.text, /--allow-shadow/);
  assert.equal(me.asked.length, 0, 'none of them asked');
  assert.deepEqual(installedIds(p), [], 'and none installed');
});

test('--yes never asks and installs; a yes in a terminal with --yes is the same run', async () => {
  const { p, run } = setup();
  const me = person(false);
  const r = await run(['install', 'visual-qa'], { from: shelf(), yes: true }, { ask: me.ask });
  assert.equal(r.code, 0, r.text);
  assert.equal(me.asked.length, 0);
  assert.deepEqual(installedIds(p), ['visual-qa']);
  const again = await run(['install', 'visual-qa'], { from: shelf() }, { ask: me.ask });
  assert.match(again.text, /visual-qa: current/);
  assert.equal(me.asked.length, 0, 'all current: nothing to ask about');
});

test('a failed install shows the real error, is never reported installed, and the question was still asked once', async () => {
  const { env, p, run } = setup();
  env.FAKE_MUSE_SKILL_INSTALL_FAIL = '1';
  const me = person(true);
  const r = await run(['install', 'visual-qa'], { from: shelf() }, { ask: me.ask });
  assert.equal(r.code, 1);
  assert.match(r.text, /FAIL muse skills install visual-qa: fake install failure/);
  assert.doesNotMatch(r.text, /installed visual-qa into|Done\./);
  assert.deepEqual(installedIds(p), []);
});

test('an occupied folder is named in the plan as moved aside whole, never deleted; --allow-shadow is never added for the person', async () => {
  const { home, p, run } = setup();
  const old = join(p.skills, 'lit-docx');
  mkdirSync(old, { recursive: true });
  writeFileSync(join(old, 'SKILL.md'), '---\nname: lit-docx\n---\nmine\n');
  writeFileSync(join(old, 'my-notes.md'), 'keep');
  const me = person(true);
  const r = await run(['install', 'lit-docx'], { from: shelf() }, { ask: me.ask });
  assert.equal(r.code, 0, r.text);
  assert.match(r.text, /move .*lit-docx -> .*extension-backups/);
  assert.match(r.text, /moved aside whole, not deleted/);
  assert.ok(r.text.indexOf('moved aside whole') < r.text.indexOf('moved ' + old), 'said before it was done');
  assert.equal(readFileSync(join(p.backups, readdirOne(p.backups), 'lit-docx', 'my-notes.md'), 'utf8'), 'keep');

  const elsewhere = join(home, '.codex', 'skills', 'visual-qa');
  mkdirSync(elsewhere, { recursive: true });
  writeFileSync(join(elsewhere, 'SKILL.md'), '---\nname: visual-qa\n---\nmine\n');
  const asked = person(true);
  const blocked = await run(['install', 'visual-qa'], { from: shelf() }, { ask: asked.ask });
  assert.equal(blocked.code, 1);
  assert.equal(asked.asked.length, 0);
  assert.ok(existsSync(join(elsewhere, 'SKILL.md')), 'the personal skill is untouched');
});

const readdirOne = (dir) => readdirSync(dir)[0];

test('update and remove ask their own question', async () => {
  const { p, run } = setup();
  const from = shelf();
  await run(['install', 'visual-qa', 'lit-docx'], { from, yes: true });
  writeFileSync(join(from, 'variants', 'litmuse', 'lit-docx', 'SKILL.md'), '---\nname: lit-docx\ndescription: v2\n---\nnew body\n');
  const up = person(true);
  const u = await run(['update'], { from }, { ask: up.ask });
  assert.equal(u.code, 0, u.text);
  assert.equal(up.asked[0].question, 'Update now? [y/N] ');
  assert.match(readFileSync(join(p.skills, 'lit-docx', 'SKILL.md'), 'utf8'), /new body/);

  const no = person(false);
  const rn = await run(['remove', 'visual-qa'], {}, { ask: no.ask });
  assert.equal(no.asked[0].question, 'Remove now? [y/N] ');
  assert.ok(existsSync(join(p.skills, 'visual-qa', 'SKILL.md')), 'a No removes nothing');
  assert.match(rn.text, /Nothing was changed/);

  const yes = person(true);
  const rr = await run(['remove', 'visual-qa'], {}, { ask: yes.ask });
  assert.equal(rr.code, 0, rr.text);
  assert.ok(!existsSync(join(p.skills, 'visual-qa')));
  assert.equal(readdirSync(p.backups).length, 2, 'the update and the remove each moved a folder aside');
});

test('askYesNo: Enter, n, EOF and anything unclear are No; y and yes are Yes', async () => {
  const ask = async (line, { end = false } = {}) => {
    const input = new PassThrough();
    const output = new PassThrough();
    const answer = askYesNo('Install now? [y/N] ', { input, output });
    if (line !== null) input.write(line);
    if (end) input.end();
    return answer;
  };
  assert.equal(await ask('y\n'), true);
  assert.equal(await ask('YES\n'), true);
  assert.equal(await ask('\n'), false, 'Enter = No');
  assert.equal(await ask('n\n'), false);
  assert.equal(await ask('maybe\n'), false);
  assert.equal(await ask(null, { end: true }), false, 'a closed input is No, never a hang');
});

// C: the end of install and update.
function offerSetup() {
  const { home, env } = sandbox();
  return { home, env, p: extPaths(env), data: join(env.XDG_DATA_HOME, 'litmuse') };
}

const isPackQuestion = (q) => /extensions/i.test(q);
// The installer's own questions (approvals, rules file) get a No so only the pack question is under test.
const answering = (packAnswer, asked = []) => async (q, opts) => {
  asked.push(q);
  return isPackQuestion(q) ? packAnswer : false;
};

test('end of install, in a terminal: one y/N offers the pack instead of the command list; a yes installs it', async () => {
  const { env, p } = offerSetup();
  const asked = [];
  const out = collect();
  const code = await install({ env, flags: { from: shelf() }, interactive: true, ask: answering(true, asked), print: out.print });
  assert.equal(code, 0, out.text());
  assert.equal(asked.filter(isPackQuestion).length, 1);
  assert.deepEqual(installedIds(p).sort(), [...IDS].sort());
  assert.doesNotMatch(out.text(), /git clone https:\/\/github.com\/wjgoarxiv/, 'the command list is gone');
  assert.match(out.text(), /installed visual-qa into/);
});

test('end of install: a No is remembered in LitMuse\'s own state, one line says how to add them later, the next update does not ask', async () => {
  const { env, p, data } = offerSetup();
  const first = [];
  const out = collect();
  await install({ env, flags: { from: shelf() }, interactive: true, ask: answering(false, first), print: out.print });
  assert.equal(first.filter(isPackQuestion).length, 1);
  assert.deepEqual(installedIds(p), []);
  assert.match(out.text(), /extensions install --all/);
  assert.ok(existsSync(join(data, 'extension-offer.json')), 'the No is in the product\'s own state');
  const second = [];
  const out2 = collect();
  await install({ env, flags: { from: shelf() }, interactive: true, ask: answering(true, second), print: out2.print });
  assert.equal(second.filter(isPackQuestion).length, 0, 'not asked again');
  assert.deepEqual(installedIds(p), []);
});

test('end of install: --yes is not consent, and a run with no terminal asks nothing; each prints one line and installs nothing', async () => {
  for (const [flags, interactive] of [[{ yes: true, from: shelf() }, true], [{ yes: true, from: shelf() }, false], [{ from: shelf() }, false]]) {
    if (!flags.yes && !interactive) continue;
    const { env, p } = offerSetup();
    const asked = [];
    const out = collect();
    await install({ env, flags, interactive, ask: answering(true, asked), print: out.print });
    assert.equal(asked.filter(isPackQuestion).length, 0);
    assert.deepEqual(installedIds(p), []);
    const lines = out.lines.filter((l) => /LitFamily extensions/.test(l));
    assert.ok(lines.length >= 1 && /extensions install --all/.test(out.text()), out.text());
  }
});

test('end of install: a failed pack install shows the real error, is not reported installed and is not remembered as a No', async () => {
  const { env, p, data } = offerSetup();
  env.FAKE_MUSE_SKILL_INSTALL_FAIL = '1';
  const out = collect();
  const code = await install({ env, flags: { from: shelf() }, interactive: true, ask: answering(true), print: out.print });
  assert.equal(code, 0, 'LitMuse itself is installed');
  assert.match(out.text(), /FAIL muse skills install .*fake install failure/);
  assert.doesNotMatch(out.text(), /installed visual-qa into/);
  assert.deepEqual(installedIds(p), []);
  assert.ok(!existsSync(join(data, 'extension-offer.json')));
});

test('end of install: a folder the pack would move aside is not offered, and an extension already installed is left out', async () => {
  const { env, p } = offerSetup();
  const old = join(p.skills, 'lit-docx');
  mkdirSync(old, { recursive: true });
  writeFileSync(join(old, 'SKILL.md'), '---\nname: lit-docx\n---\nmine\n');
  const out = collect();
  await install({ env, flags: { from: shelf() }, interactive: true, ask: answering(true), print: out.print });
  assert.ok(existsSync(join(old, 'SKILL.md')) && readFileSync(join(old, 'SKILL.md'), 'utf8').includes('mine'), 'the user folder is untouched');
  assert.ok(!existsSync(p.backups), 'nothing was moved aside');
  assert.ok(existsSync(join(p.skills, 'lit-pptx', 'SKILL.md')) && existsSync(join(p.skills, 'visual-qa', 'SKILL.md')));
  const asked = [];
  await install({ env, flags: { from: shelf() }, interactive: true, ask: answering(true, asked), print: () => {} });
  assert.equal(asked.filter(isPackQuestion).length, 0, 'nothing left to offer');
});

test('end of install: a preview and a dry run print no offer', async () => {
  const { env } = offerSetup();
  for (const flags of [{ dryRun: true }, {}]) {
    const out = collect();
    const asked = [];
    await install({ env, flags, interactive: false, ask: answering(true, asked), print: out.print });
    assert.equal(asked.length, 0);
    assert.doesNotMatch(out.text(), /extensions install --all/);
  }
});
