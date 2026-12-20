// The install dial for the automatic handoff percent: the question in the installer, `--auto-handoff`, where the answer is
// kept (a user-level default in config.json) and what never changes it. The hook-side precedence is in
// test/auto-handoff-default.test.mjs; the card itself (keys, clamps, every window) is in test/install-cards.test.mjs.
import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import { askPercent } from '../lib/ask.mjs';
import { QUESTIONS, agentGuide } from '../lib/agent-guide.mjs';
import { FLAGS, parse } from '../lib/flags.mjs';
import { install } from '../lib/install.mjs';
import { paths } from '../lib/paths.mjs';
import { uninstall } from '../lib/uninstall.mjs';
import { autoHandoffState } from '../plugin/hooks/lib/auto-handoff.mjs';
import { ROOT, collect, sandbox, walk } from './helpers.mjs';

const BIN = join(ROOT, 'bin', 'litmuse.mjs');
const quiet = () => {};
const cliRun = (env, ...args) => spawnSync(process.execPath, [BIN, ...args], { env, cwd: env.HOME, encoding: 'utf8', input: '' });
const stored = (env) => {
  try { return JSON.parse(readFileSync(paths(env).config, 'utf8')).autoHandoffDefault; } catch { return undefined; }
};
const inForce = (env, cwd = env.HOME) => autoHandoffState({ cwd }, env);

// A cards double: every question goes to a recorded answer, so the order and the count can be read.
function fakeCards(answers = {}) {
  const asked = [];
  const rows = [];
  const cards = {
    ask: async (_q, o) => { asked.push({ kind: 'ask', tag: o.card.tag, title: o.card.title }); return answers[o.card.title] ?? false; },
    dial: async (card) => { asked.push({ kind: 'dial', ...card }); return 'dial' in answers ? answers.dial : card.start; },
    row: (mark, label, value) => rows.push([mark, label, value]),
    text: () => {}, line: () => {}, intro: () => {}, short: (x) => x,
    panel: (panel) => rows.push(['panel', panel.title, JSON.stringify(panel.sections)]),
    work: () => ({ next() {}, done() {}, fail() {} }),
  };
  return { cards, asked, rows };
}
const declined = (env) => {
  mkdirSync(join(env.XDG_DATA_HOME, 'litmuse'), { recursive: true });
  writeFileSync(join(env.XDG_DATA_HOME, 'litmuse', 'extension-offer.json'), '{"declined":true}\n');
};

test('--auto-handoff takes 1-99 or off, on install and update only, and a bad value stops before any change', () => {
  for (const [value, expected] of [['80', '80'], ['5', '5'], ['99', '99'], ['80%', '80'], ['off', 'off'], ['OFF', 'off']]) {
    const { problem, flags } = parse(['install', '--auto-handoff', value]);
    assert.equal(problem, null, value);
    assert.equal(String(flags.autoHandoff).toLowerCase().replace('%', ''), expected);
  }
  assert.equal(parse(['update', '--yes', '--auto-handoff', '70']).problem, null);
  for (const bad of ['0', '100', '7.5', 'abc', '', '08x']) {
    assert.match(parse(['install', '--auto-handoff', bad]).problem ?? '', /--auto-handoff (takes|needs)/, bad);
  }
  assert.match(parse(['install', '--auto-handoff']).problem, /needs a value/);
  assert.match(parse(['doctor', '--auto-handoff', '70']).problem, /works? with install and update/);
  assert.ok(FLAGS.includes('--auto-handoff'));

  const { env, home } = sandbox();
  for (const args of [['install', '--yes', '--auto-handoff', '100'], ['install', '--auto-handoff', 'abc'], ['install', '--auto-handoff'], ['doctor', '--auto-handoff', '70']]) {
    const r = cliRun(env, ...args);
    assert.equal(r.status, 2, args.join(' '));
    assert.match(r.stdout, /--auto-handoff/);
  }
  assert.deepEqual(walk(home), [], 'a bad flag writes nothing');
  assert.match(cliRun(env, '--help').stdout, /--auto-handoff <p>/);
});

test('--auto-handoff saves a user default through the real CLI, and the Stop hook and status read it', () => {
  const { env, home } = sandbox();
  const r = cliRun(env, 'install', '--yes', '--auto-handoff', '72');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /^AUTO_HANDOFF: 72% for every project/m);
  assert.equal(stored(env), 72);
  assert.deepEqual(inForce(env), { state: 'on', percent: 72, compact: false, source: 'user' });
  const config = cliRun(env, 'config');
  assert.match(config.stdout, /autoHandoffDefault\s+72/);
  assert.match(config.stdout, /^autoHandoff\s+72/m);
  assert.equal(cliRun(env, 'update', '--yes', '--offline', '--auto-handoff', 'off').status, 0);
  assert.equal(stored(env), 'off');
  assert.deepEqual(inForce(env), { state: 'off', source: 'user' });
  assert.ok(walk(home).some((p) => p.endsWith('config.json')));
});

test('the flag shows its row in the plan, and --dry-run with it writes nothing', async () => {
  const { env, home } = sandbox();
  const out = collect();
  assert.equal(await install({ env, flags: { dryRun: true, autoHandoff: '70' }, interactive: false, print: out.print }), 0);
  assert.match(out.text(), /^ {2}handoff {5,}save 70% for every project in .*config\.json/m);
  assert.deepEqual(walk(home).filter((f) => f !== 'muse-calls.jsonl'), []);
  const none = collect();
  await install({ env, flags: { dryRun: true }, interactive: false, print: none.print });
  assert.doesNotMatch(none.text(), /^ {2}handoff /m, 'with no flag and no question, the plan keeps its old lines');
});

test('a run that never asks never changes the setting: --yes, no terminal, --dry-run', async () => {
  for (const flags of [{ yes: true }, { yes: true, json: true }, {}, { dryRun: true }]) {
    const { env } = sandbox();
    declined(env);
    writeFileSync(paths(env).config, `${JSON.stringify({ autoHandoffDefault: 66, motion: 'off' })}\n`);
    const interactive = Boolean(flags.yes);
    const asked = [];
    const printed = collect();
    const code = await install({
      env, flags, interactive, print: printed.print, ask: async () => false, askPercent: async (q) => { asked.push(q); return 12; },
    });
    assert.equal(code, 0, JSON.stringify(flags));
    assert.deepEqual(asked, [], `${JSON.stringify(flags)} never asks`);
    assert.equal(stored(env), 66, `${JSON.stringify(flags)} keeps the value`);
    assert.doesNotMatch(printed.text(), /AUTO_HANDOFF/);
  }
  const { env } = sandbox();
  await install({ env, flags: { yes: true }, interactive: true, print: quiet, ask: async () => assert.fail('asked') });
  assert.equal(stored(env), undefined, '--yes writes no default');
});

test('with cards the dial is the third question, counts toward the step, starts at the value in force and folds', async () => {
  const { env } = sandbox();
  declined(env);
  const { cards, asked } = fakeCards({ dial: 65 });
  assert.equal(await install({ env, flags: {}, interactive: true, ask: cards.ask, print: quiet, cards }), 0);
  assert.deepEqual(asked.map((a) => [a.kind, a.tag, a.title]), [['ask', 'LIT 1/3', 'Approvals'], ['ask', 'LIT 2/3', 'Rules file'], ['dial', 'LIT 3/3', 'Auto handoff']]);
  const dial = asked.at(-1);
  assert.equal(dial.start, null, 'the product starts at off');
  assert.equal(dial.suggest, 80);
  assert.match(dial.note, /When the chat fills up, LIT writes a handoff note so nothing is lost\. At how much context\?/);
  assert.match(dial.host, /cannot start a compaction in Muse[^]*\/compact/);
  assert.equal(stored(env), 65);
  assert.deepEqual(inForce(env), { state: 'on', percent: 65, compact: false, source: 'user' });

  // The next run starts where the value is, and Enter on it changes nothing.
  const again = fakeCards();
  await install({ env, flags: {}, interactive: true, ask: again.cards.ask, print: quiet, cards: again.cards });
  assert.equal(again.asked.find((a) => a.kind === 'dial').start, 65);
  assert.equal(stored(env), 65);
});

test('Enter on an untouched dial that started at off writes no setting', async () => {
  const { env } = sandbox();
  declined(env);
  const { cards } = fakeCards();
  await install({ env, flags: {}, interactive: true, ask: cards.ask, print: quiet, cards });
  assert.equal(stored(env), undefined);
});

test('"off" on the dial is saved as an explicit user off, and the dial can undo a default', async () => {
  const { env } = sandbox();
  declined(env);
  writeFileSync(paths(env).config, `${JSON.stringify({ autoHandoffDefault: 60 })}\n`);
  const { cards } = fakeCards({ dial: null });
  await install({ env, flags: {}, interactive: true, ask: cards.ask, print: quiet, cards });
  assert.equal(stored(env), 'off');
  assert.deepEqual(inForce(env), { state: 'off', source: 'user' });
});

test('a saved default that does not add up is replaced by the answer, even an untouched one', async () => {
  const { env } = sandbox();
  declined(env);
  writeFileSync(paths(env).config, `${JSON.stringify({ autoHandoffDefault: 500 })}\n`);
  const { cards, asked } = fakeCards();
  await install({ env, flags: {}, interactive: true, ask: cards.ask, print: quiet, cards });
  assert.equal(asked.at(-1).start, null);
  assert.equal(stored(env), 'off');
});

test('the other settings in config.json survive the dial', async () => {
  const { env } = sandbox();
  declined(env);
  writeFileSync(paths(env).config, `${JSON.stringify({ glyphs: 'round', autonomy: 'ask' })}\n`);
  const { cards } = fakeCards({ dial: 80 });
  await install({ env, flags: {}, interactive: true, ask: cards.ask, print: quiet, cards });
  const saved = JSON.parse(readFileSync(paths(env).config, 'utf8'));
  assert.deepEqual([saved.glyphs, saved.autonomy, saved.autoHandoffDefault], ['round', 'ask', 80]);
});

test('the flag skips the dial, a terminal run shows the row and the closing panel, and the plan carries the same words', async () => {
  const { env } = sandbox();
  declined(env);
  const { cards, asked, rows } = fakeCards();
  await install({ env, flags: { autoHandoff: '75' }, interactive: true, ask: cards.ask, print: quiet, cards });
  assert.deepEqual(asked.map((a) => a.kind), ['ask', 'ask'], 'no dial card with the flag');
  assert.deepEqual(asked.map((a) => a.tag), ['LIT 1/2', 'LIT 2/2']);
  assert.equal(stored(env), 75);
  assert.ok(rows.some(([mark, label, value]) => mark === 'done' && label === 'Auto handoff' && value === '75% for every project'), JSON.stringify(rows));
  const panels = rows.filter((r) => r[0] === 'panel').map((r) => r[2]).join('\n');
  assert.match(panels, /save 75% for every project/i, 'the plan');
});

test('a plain terminal gets one question with the value in brackets; Enter, a number, off or nonsense', async () => {
  const run = async (answer, seed) => {
    const { env } = sandbox();
    declined(env);
    if (seed !== undefined) {
      mkdirSync(join(env.XDG_DATA_HOME, 'litmuse'), { recursive: true });
      writeFileSync(paths(env).config, `${JSON.stringify({ autoHandoffDefault: seed })}\n`);
    }
    const questions = [];
    const out = collect();
    await install({ env, flags: { noAgentFile: true, approve: true }, interactive: true, ask: async () => false, askPercent: async (q, o) => { questions.push([q, o.current]); return answer === 'enter' ? o.current : answer; }, print: out.print });
    return { env, questions, out };
  };
  const fresh = await run(70);
  assert.equal(fresh.questions.length, 1);
  assert.match(fresh.questions[0][0], /Auto handoff/);
  assert.match(fresh.questions[0][0], /1-99 or off/);
  assert.match(fresh.questions[0][0], /80 is a good start/);
  assert.match(fresh.questions[0][0], /\[off\] $/);
  assert.equal(fresh.questions[0][1], null);
  assert.equal(stored(fresh.env), 70);
  assert.match(fresh.out.text(), /^AUTO_HANDOFF: 70% for every project/m);

  const keep = await run('enter', 55);
  assert.match(keep.questions[0][0], /\[55%\] $/);
  assert.doesNotMatch(keep.questions[0][0], /good start/);
  assert.equal(stored(keep.env), 55);
  assert.match(keep.out.text(), /^AUTO_HANDOFF: 55% for every project \(unchanged\)/m);

  const off = await run(null, 55);
  assert.equal(stored(off.env), 'off');
  assert.match(off.out.text(), /^AUTO_HANDOFF: off/m);

  const untouched = await run('enter');
  assert.equal(stored(untouched.env), undefined);
});

test('askPercent reads a number, off, % or Enter, and a closed input keeps the value', async () => {
  const ask = async (text, current = null) => {
    const input = new PassThrough();
    const output = new PassThrough();
    const done = askPercent('Q? ', { current, input, output });
    if (text === undefined) input.end();
    else input.end(`${text}\n`);
    return done;
  };
  assert.equal(await ask('70'), 70);
  assert.equal(await ask('70%'), 70);
  assert.equal(await ask(' 5 '), 5);
  assert.equal(await ask('off', 40), null);
  assert.equal(await ask('OFF', 40), null);
  assert.equal(await ask('', 40), 40);
  assert.equal(await ask('', null), null);
  for (const nonsense of ['0', '100', 'abc', '7.5', '-1']) assert.equal(await ask(nonsense, 40), 40, nonsense);
  assert.equal(await ask(undefined, 40), 40, 'a closed terminal keeps it');
});

test('a symlinked or foreign config.json stops the install before any change, as it always did', async () => {
  const { env } = sandbox();
  mkdirSync(join(env.XDG_DATA_HOME, 'litmuse'), { recursive: true });
  const target = join(env.HOME, 'elsewhere.json');
  writeFileSync(target, '{}');
  symlinkSync(target, paths(env).config);
  const out = collect();
  assert.equal(await install({ env, flags: { yes: true, autoHandoff: '70' }, interactive: false, print: out.print }), 1);
  assert.match(out.text(), /symbolic link/);
  assert.equal(readFileSync(target, 'utf8'), '{}');
});

test('uninstall leaves the saved default where it leaves the other settings in config.json', async () => {
  const { env } = sandbox();
  await install({ env, flags: { yes: true, approve: true, autoHandoff: '70', glyphs: 'round' }, interactive: false, print: quiet });
  const before = readFileSync(paths(env).config, 'utf8');
  assert.equal(JSON.parse(before).autoHandoffDefault, 70);
  assert.equal(await uninstall({ env, flags: { yes: true }, interactive: false, print: quiet }), 0);
  assert.equal(readFileSync(paths(env).config, 'utf8'), before, 'uninstall removes no user setting, this one included');
});

test('the guide names the question and its flag, and the install guide plus both README prompts carry it', () => {
  const question = QUESTIONS.find((q) => q.flag === '--auto-handoff 80');
  assert.ok(question, 'the guide asks it');
  assert.equal(question.base, 'off');
  assert.ok(agentGuide().includes(question.ask));
  for (const file of ['README.md', 'README_ko-KR.md']) {
    const text = readFileSync(join(ROOT, file), 'utf8');
    assert.ok(text.includes('--auto-handoff 80'), file);
  }
});
