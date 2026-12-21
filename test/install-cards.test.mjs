import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';
import { cardsFor, createCards, wrap } from '../lib/install-cards.mjs';
import { roundEndsLine } from '../lib/glyphs.mjs';
import { install } from '../lib/install.mjs';
import { uninstall } from '../lib/uninstall.mjs';
import { readAgentFileSetting } from '../lib/agent-file.mjs';
import { expectedApprovals } from '../lib/approvals.mjs';
import { displayWidth } from '../plugin/lib/rewind/gauge.mjs';
import { FAKE_MUSE, ROOT, collect, museCalls, sandbox as plainSandbox, setMuseState } from './helpers.mjs';

// The installers below ask about approvals and the rules file. A remembered No to the extensions offer keeps that
// third question (and its network clone) out of them; the offer has its own test further down.
function sandbox() {
  const made = plainSandbox();
  const dir = join(made.env.XDG_DATA_HOME, 'litmuse');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'extension-offer.json'), '{"declined":true}\n');
  return made;
}

const TERM = { TERM: 'xterm-256color', COLORTERM: 'truecolor', LANG: 'en_US.UTF-8', LITMUSE_GLYPHS: 'square' };
const ROUND = { TERM: 'xterm-256color', COLORTERM: 'truecolor', LANG: 'en_US.UTF-8', WT_SESSION: '1' };
const CAPS = /[\ue0b4\ue0b6]/u;
const CARD = { tag: 'LIT 1/2', title: 'Approvals', note: 'Approves them; No leaves them off.', yes: 'approve them', no: 'not now' };
const KEY = { left: '\x1b[D', right: '\x1b[C', tab: '\t', enter: '\r', esc: '\x1b', ctrlC: '\x03', ctrlD: '\x04', ctrlZ: '\x1a' };
const strip = (s) => s.replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '').replace(/\r/g, '');

// A window whose keyboard and screen are both in this process.
function window_({ columns = 90, rows = 40, env = TERM, clock } = {}) {
  const stdin = Object.assign(new PassThrough(), { isTTY: true, rawModes: [], setRawMode(on) { this.rawModes.push(on); } });
  const stdout = Object.assign(new EventEmitter(), { isTTY: true, columns, rows, wrote: [], write(s) { this.wrote.push(s); return true; } });
  const proc = Object.assign(new EventEmitter(), { pid: 77, platform: 'linux', signals: [], kill(...a) { this.signals.push(a); } });
  const cards = createCards({ env, stdin, stdout, proc, settleMs: 1, ...(clock ? { now: clock } : {}) });
  return {
    stdin, stdout, proc, cards,
    screen: () => strip(stdout.wrote.join('')),
    raw: () => stdout.wrote.join(''),
    lastCard: () => strip(stdout.wrote.filter((s) => s.includes('Ctrl+C')).at(-1) ?? '').split('\n').filter(Boolean),
  };
}

async function press(w, keys, opts = {}) {
  const asked = w.cards.ask('', { card: CARD, ...opts }).then((answer) => ({ answer }), (error) => ({ error }));
  await wait(15);
  for (const k of keys) {
    if (typeof k === 'function') k();
    else w.stdin.write(k);
    await wait(4);
  }
  return { ...(await Promise.race([asked, wait(700, { waiting: true })])), asked };
}

test('y and n answer at once; the arrows and Tab move the highlight; Enter takes it, starting at the default', async () => {
  for (const [keys, opts, answer] of [
    [['y'], {}, true], [['N'], { defaultYes: true }, false], [[KEY.enter], {}, false], [[KEY.enter], { defaultYes: true }, true],
    [[KEY.left, KEY.enter], {}, true], [[KEY.right, KEY.enter], {}, true], [[KEY.tab, KEY.tab, KEY.enter], {}, false], [['q', ' ', KEY.enter], {}, false],
  ]) {
    const w = window_();
    assert.equal((await press(w, keys, opts)).answer, answer, JSON.stringify(keys));
    assert.deepEqual(w.stdin.rawModes, [true, false]);
    assert.equal(w.stdin.isPaused(), true);
    assert.match(w.raw(), /\x1b\[\?25l[^]*\x1b\[\?25h/);
    assert.match(w.screen().split('\n').at(-2), answer ? /^ ✓ Approvals +approve them$/ : /^ ✓ Approvals +not now$/);
  }
});

test('the card shows its step, title, one sentence, the marked default and the keys', async () => {
  const w = window_();
  await press(w, ['x', KEY.left, KEY.enter]);
  const card = w.lastCard().join('\n');
  for (const part of ['LIT 1/2', 'Approvals [y/N]', CARD.note, '❯ Yes', 'No (default)', 'y / n answer', '← → switch', 'Enter = Yes', 'Ctrl+C stop']) assert.ok(card.includes(part), part);
});

test('Esc and keys typed before the card is drawn answer nothing', async () => {
  const w = window_();
  w.stdin.write('y\r');
  const { waiting, asked } = await press(w, [KEY.esc]);
  assert.equal(waiting, true);
  await wait(600);
  w.stdin.write('n');
  assert.equal((await asked).answer, false);
});

test('the Enter typed after a letter answer is not taken by the next card, and a later one is', async () => {
  let t = 1000;
  const w = window_({ clock: () => t });
  assert.equal((await press(w, ['y'])).answer, true);
  t += 200;
  const next = await press(w, [KEY.enter], { defaultYes: true });
  assert.equal(next.waiting, true);
  t += 300;
  w.stdin.write(KEY.enter);
  assert.equal((await next.asked).answer, true);
});

test('Ctrl+C, Ctrl+D and a closed terminal stop with the plain prompt\'s words, and the terminal is given back', async () => {
  for (const [key, words] of [[KEY.ctrlC, 'Aborted with Ctrl+C'], [KEY.ctrlD, 'Aborted with Ctrl+D']]) {
    const w = window_();
    const { error } = await press(w, [key]);
    assert.equal(error.message, words);
    assert.deepEqual(w.stdin.rawModes, [true, false]);
    assert.match(w.screen(), /✗ Approvals +stopped/);
    for (const name of ['exit', 'SIGINT', 'SIGTERM', 'SIGHUP']) assert.equal(w.proc.listenerCount(name), 0, name);
    assert.equal(w.stdin.listenerCount('keypress'), 0);
  }
  const w = window_();
  const { error } = await press(w, [() => w.stdin.end()]);
  assert.match(error.message, /terminal closed/);
});

test('a signal gives the terminal back and is passed on; Ctrl+Z suspends and SIGCONT draws the card again', async () => {
  const w = window_();
  await press(w, [() => w.proc.emit('SIGTERM')]);
  assert.deepEqual(w.proc.signals, [[77, 'SIGTERM']]);
  assert.deepEqual(w.stdin.rawModes, [true, false]);

  const z = window_();
  const drawn = [];
  const { answer } = await press(z, [KEY.ctrlZ, () => drawn.push(z.stdout.wrote.length), () => z.proc.emit('SIGCONT'), () => drawn.push(z.stdout.wrote.length), 'y']);
  assert.deepEqual(z.proc.signals, [[0, 'SIGTSTP']]);
  assert.ok(drawn[1] > drawn[0]);
  assert.equal(answer, true);
  assert.deepEqual(z.stdin.rawModes, [true, false, true, false]);
});

test('every card and panel row fits its window and keeps the sentence, both buttons and the way out', async () => {
  const long = { ...CARD, note: 'Muse runs plugin hooks and agents only after you approve them. Yes approves these 21 (10 hooks, 11 agents) now; No prints the commands for later.', list: { hint: 'l list all 21', heading: '', lines: [] } };
  for (const columns of [40, 60, 80, 120]) {
    for (const rows of [12, 16, 24, 40]) {
      const w = window_({ columns, rows });
      await press(w, ['y'], { card: long });
      const card = w.lastCard();
      assert.ok(card.length < rows, `${columns}x${rows}: ${card.length} rows`);
      for (const line of card) assert.ok(displayWidth(line) < columns, `${columns}x${rows}: ${line}`);
      const words = card.join(' ').replace(/[│╭╮╰╯─]/g, ' ').replace(/ +/g, ' ');
      for (const part of [long.note, 'Yes', 'No', 'l list all 21', 'Ctrl+C stop']) assert.ok(words.includes(part), `${columns}x${rows}: ${part}`);
    }
    const w = window_({ columns });
    const path = `/home/someone/${'folder/'.repeat(20)}receipt.json`;
    w.cards.panel({ title: 'LitMuse is ready', sections: [{ head: 'WRITTEN', rows: [{ label: 'receipt', value: path }, { mark: 'warn', value: '한글 경로도 들어갑니다 '.repeat(6) }] }] });
    for (const line of w.screen().split('\n')) assert.ok(displayWidth(line) < columns, line);
    assert.ok(w.screen().replace(/[^!-~]/g, '').includes(path), 'the path is whole');
  }
});

test('a resize while the card is open draws it for the new window', async () => {
  const w = window_({ columns: 100 });
  await press(w, [() => { w.stdout.columns = 50; w.stdout.emit('resize'); }, 'y']);
  for (const line of w.lastCard()) assert.ok(displayWidth(line) < 50, line);
});

const LIST = { hint: 'l list all 3', heading: '3 capabilities are waiting', lines: ['  litmuse:hook:stop  (Stop hook)', '  two', '  three'] };

test('l prints the whole list above the card before any answer, and the card comes back', async () => {
  const w = window_();
  const { answer } = await press(w, ['l', 'n'], { card: { ...CARD, list: LIST } });
  assert.equal(answer, false);
  const screen = w.screen();
  assert.match(screen, / 3 capabilities are waiting\n {3}litmuse:hook:stop \(Stop hook\)\n {3}two\n {3}three\n\n ╭─/);
  assert.match(w.lastCard().join('\n'), /l list all 3/);
  const none = window_();
  assert.equal((await press(none, ['l'])).waiting, true, 'a card with no list ignores the key');
  none.stdin.write('n');
});

// What a person has on screen after the bytes, as rows.
function rowsOf(bytes) {
  const rows = [[]];
  let [y, x] = [0, 0];
  for (const [, n, kind, ch] of bytes.matchAll(/\x1b\[([0-9;?]*)([A-Za-z])|([^])/gu)) {
    if (kind === 'A') y -= Number(n || 1);
    else if (kind === 'J') rows.splice(y + 1, Infinity, ...[]), rows[y].splice(x);
    else if (kind === 'K') rows[y].splice(x);
    else if (kind) continue;
    else if (ch === '\r') x = 0;
    else if (ch === '\n') { y += 1; x = 0; rows[y] ??= []; }
    else if (ch) { rows[y][x] = ch; x += 1; if (displayWidth(ch) === 2) { rows[y][x] = ''; x += 1; } }
  }
  return rows.map((row) => Array.from(row, (ch) => ch ?? ' ').join('').trimEnd());
}

const FORMS = { round: ROUND, square: TERM, c256: { ...ROUND, COLORTERM: '' }, c16: { ...ROUND, COLORTERM: '', TERM: 'xterm' }, none: { ...ROUND, NO_COLOR: '1' }, ascii: { ...ROUND, LANG: 'C' }, light: { ...ROUND, COLORFGBG: '0;15' } };

test('both forms of every card fit every window, with edges in column and caps only in the round form', async () => {
  for (const [form, env] of Object.entries(FORMS)) {
    for (const columns of [40, 60, 80, 100, 120]) {
      for (const rows of [12, 16, 24, 60]) {
        const w = window_({ columns, rows, env });
        await press(w, ['y'], { card: { ...CARD, list: LIST } });
        w.cards.panel({ title: 'A title that is really quite long for this window', sections: [{ head: 'Installed', rows: [{ label: 'Receipt', value: '/a/b '.repeat(40) }, { mark: 'warn', label: 'A label longer than its column is', value: '한글 '.repeat(30) }] }] });
        const work = w.cards.work('Installing', 'Install steps', [['Backups', 'save your Muse settings'], ['Bundle', 'copy the plugin bundle']]);
        work.next();
        work.fail();
        const drawn = [...w.lastCard(), ...rowsOf(w.raw())];
        const width = Math.min(columns - 2, 100);
        for (const line of drawn) {
          assert.ok(displayWidth(line) < columns, `${form} ${columns}: ${line}`);
          if (/^ [╭│╰+|]/.test(line)) assert.equal(displayWidth(line), width + 1, `${form} ${columns}x${rows}: ${line}`);
        }
        assert.equal(CAPS.test(w.raw()), form === 'round', `${form} ${columns}`);
        assert.doesNotMatch(strip(w.raw()), /[░▒▓▯▌▐▄▀]/u);
      }
    }
  }
});

test('a title that does not fit its edge becomes the first row of the card, at the exact width', () => {
  // Width 58: the edge holds a title of 58 - 9 - 5 (the pill) cells.
  for (const [size, rows] of [[44, 1], [45, 2]]) {
    const w = window_({ columns: 60 });
    w.cards.panel({ title: 'x'.repeat(size), sections: [{ rows: [{ value: 'v' }] }] });
    const card = strip(w.raw()).trimEnd().split('\n');
    assert.equal(card[0].includes('x'), rows === 1, `${size}`);
    assert.equal(card[1].includes('x'), rows === 2);
    for (const line of card) assert.equal(displayWidth(line), 59);
  }
});

test('the two forms hold the same text once the caps are gone, and every round fill has both caps', async () => {
  const shown = async (env) => {
    const w = window_({ env });
    await press(w, [KEY.left, 'y']);
    return w.raw();
  };
  const [round, square] = [await shown(ROUND), await shown(TERM)];
  assert.equal(strip(round).replace(/[]/gu, ' '), strip(square));
  for (const line of round.split('\n').filter((l) => /48;2;/.test(l))) {
    const fills = line.match(/\x1b\[38;2;[0-9;]*m\x1b\[0m(?:\x1b\[[0-9;]*48;2;[0-9;]*m[^\x1b]*\x1b\[0m)+\x1b\[38;2;[0-9;]*m/gu) ?? [];
    assert.equal(fills.join('').match(/48;2;/g)?.length, line.match(/48;2;/g).length, line);
  }
});

test('the lit button is an outline around a filled chip; the other is dim, and both are three rows', async () => {
  const w = window_({ columns: 100, env: ROUND });
  await press(w, ['x', KEY.left, KEY.enter]);
  const card = w.lastCard().map((line) => line.replace('', '(').replace('', ')'));
  const at = card.findIndex((line) => line.includes('❯ Yes'));
  assert.match(card[at - 1], /│ ╭─{19}╮ {2}╭─{19}╮ /);
  assert.match(card[at].replace('', '(').replace('', ')'), /│ │ \(❯ Yes {10}\) │ {2}│ {4}No \(default\) {3}│ /);
  assert.match(card[at + 1], /│ ╰─{19}╯ {2}╰─{19}╯ /);
});

test('one blank row between blocks, folds stand together, and every value starts in column 24', async () => {
  const { env } = sandbox();
  let t = 0;
  const w = window_({ columns: 100, rows: 60, env: { ...ROUND, HOME: env.HOME }, clock: () => (t += 1000) });
  const yes = {
    ...w.cards,
    ask: async (q, o) => { const p = w.cards.ask(q, o); await wait(15); w.stdin.write('y'); return p; },
    dial: async (card) => { const p = w.cards.dial(card); await wait(15); w.stdin.write(KEY.enter); return p; },
  };
  // An icon font is already here, so the font step says nothing and the folds are the only rows of their block.
  assert.equal(await install({ env, flags: {}, interactive: true, ask: yes.ask, print: () => {}, cards: yes, font: { hasFont: () => true } }), 0);
  const rows = rowsOf(w.raw());
  assert.doesNotMatch(rows.join('\n').replace(/^\n/, ''), /\n\n\n/);
  const folds = rows.filter((row) => /^ ✓ /.test(row));
  assert.deepEqual(folds.map((row) => row.slice(3, 23).trim()), ['Install steps', 'Approvals', 'Approved', 'Rules file', 'Auto handoff']);
  for (const row of folds) assert.ok(row[23] === ' ' && row[24] !== ' ', row);
  const at = rows.indexOf(folds[0]);
  assert.deepEqual(rows.slice(at - 1, at + 6).map((row) => row === ''), [true, false, false, false, false, false, true]);
  const closing = rows.slice(rows.findIndex((row) => / is installed ─/.test(row)));
  for (const row of closing.filter((r) => /^ │ [✓·!] /.test(r))) assert.ok(row[23] === ' ' && row[24] !== ' ' && row[5] !== ' ', row);
  assert.deepEqual(closing.filter((row) => /^ │ [A-Z]/.test(row)).map((row) => row.slice(3).replace(/ *│$/, '')), ['Installed', 'Next']);
  assert.ok(!rows.join('\n').includes(`${env.HOME}/`), 'paths in cards start with ~');
});

test('the mark is centred over the cards and sized for the window', () => {
  for (const [columns, rows, size] of [[100, 60, 76], [100, 40, 44], [100, 24, 24], [60, 60, 44], [40, 60, 24]]) {
    const w = window_({ columns, rows });
    w.cards.intro('Installs into a folder. One fact.');
    const lines = strip(w.raw()).split('\n');
    const widest = Math.max(...lines.slice(0, -2).map((l) => displayWidth(l.trimStart() === '' ? '' : l)));
    const card = Math.min(columns - 2, 100);
    assert.ok(Math.abs(widest - (1 + Math.floor((card - size) / 2) + size)) <= 2, `${columns}x${rows}: ${widest}`);
    assert.equal(lines.at(-3), '');
    assert.match(lines.at(-2), /^ Installs into/);
  }
});

test('a failed step leaves the work card on screen with the step marked, and a red card after it', async () => {
  const { env, home } = sandbox();
  const bin = join(home, 'muse-invalid.mjs');
  writeFileSync(bin, `#!/usr/bin/env node
if (process.argv[3] === 'validate') { console.log(JSON.stringify({ valid: false, diagnostics: [{ code: 'bad', message: 'for the test' }] })); process.exit(0); }
await import(${JSON.stringify(pathToFileURL(FAKE_MUSE).href)});
`, { mode: 0o755 });
  const { w, cards } = installer([], { env: ROUND });
  const printed = collect();
  assert.equal(await install({ env: { ...env, LITMUSE_MUSE_BIN: bin }, flags: {}, interactive: true, ask: cards.ask, print: printed.print, cards }), 1);
  const rows = rowsOf(w.raw()).join('\n');
  assert.match(rows, /✓ Bundle [^]*✗ Validate [^]*· Muse [^]*INSTALL STOPPED[^]*Stage +Validate[^]*Reason +muse plugins validate rejected/);
  assert.match(printed.text(), /bad: for the test/);
  assert.ok(w.raw().includes('38;2;247;118;142m╭'), 'red border (Tokyo Night #f7768e)');
});

test('colour follows the terminal, and a locale without UTF-8 gets ASCII', async () => {
  const shown = async (env) => {
    const w = window_({ env });
    await press(w, [KEY.left, 'y']);
    return w.raw();
  };
  const tc = await shown(TERM);
  assert.match(tc, /\x1b\[[0-9;]*38;2;187;154;247m/, 'Tokyo Night magenta #bb9af7 for the pink role');
  assert.match(tc, /38;2;22;22;30;48;2;/, 'Tokyo Night ink #16161e on the filled pills');
  const c256 = await shown({ ...TERM, COLORTERM: '' });
  assert.match(c256, /38;5;/);
  assert.doesNotMatch(c256, /38;2;/);
  const c16 = await shown({ ...TERM, COLORTERM: '', TERM: 'xterm' });
  assert.match(c16, /\x1b\[95m/);
  assert.doesNotMatch(c16, /[34]8;[25];/);
  const none = await shown({ ...TERM, NO_COLOR: '1' });
  assert.doesNotMatch(none, /\x1b\[[0-9;]*m/);
  assert.match(none, /╭─ \[LIT 1\/2\] · Approvals[^]*╔/);
  const ascii = await shown({ ...TERM, LANG: 'C', NO_COLOR: '1' });
  assert.doesNotMatch(ascii, /[^\x00-\x7f]/);
  assert.match(ascii, /> Yes/);
});

test('cards need a person at a terminal with room; everything else keeps the plain lines', () => {
  const w = window_();
  const on = (over = {}) => cardsFor({ env: TERM, flags: {}, stdin: w.stdin, stdout: w.stdout, ...over });
  assert.ok(on());
  assert.ok(on({ env: { ...TERM, NO_COLOR: '1' } }));
  for (const [name, over] of Object.entries({
    yes: { flags: { yes: true } }, dryRun: { flags: { dryRun: true } }, ci: { env: { ...TERM, CI: '1' } }, dumb: { env: { ...TERM, TERM: 'dumb' } },
    preset: { env: { ...TERM, LITMUSE_AGENT_FILE: 'on' } }, stdinPipe: { stdin: new PassThrough() }, stdoutPipe: { stdout: new PassThrough() },
    narrow: { stdout: { ...w.stdout, columns: 39 } }, short: { stdout: { ...w.stdout, rows: 11 } }, noRaw: { stdin: { isTTY: true } },
  })) assert.equal(on(over), null, name);
});

test('wrap keeps the indent, counts wide characters and drops nothing', () => {
  assert.deepEqual(wrap('  one two three', 9), ['  one two', '  three']);
  assert.deepEqual(wrap('가나다라', 4), ['가나', '다라']);
  assert.equal(wrap('/a/very/long/path', 5).join(''), '/a/very/long/path');
});

// Answers each card as it is drawn.
function installer(answers, size) {
  const w = window_(size);
  const asked = [];
  const dialed = [];
  const cards = {
    ...w.cards,
    ask: async (q, o) => { asked.push({ q, ...o }); return answers.shift(); },
    // The dial has its own tests below; here it answers with the value it starts at, so the step counts can be read.
    dial: async (card) => { dialed.push(card); return card.start; },
  };
  return { w, cards, asked, dialed };
}

test('a card install asks the same questions in the same order and stores the same answers', async () => {
  const total = expectedApprovals().length;
  const { env } = sandbox();
  const { w, cards, asked, dialed } = installer([false, false]);
  const printed = collect();
  assert.equal(await install({ env, flags: {}, interactive: true, ask: cards.ask, print: printed.print, cards }), 0);
  assert.deepEqual(asked.map((a) => [a.card.tag, a.card.title, a.defaultYes ?? false]), [['LIT 1/3', 'Approvals', false], ['LIT 2/3', 'Rules file', true]]);
  assert.deepEqual(dialed.map((d) => [d.tag, d.title, d.start]), [['LIT 3/3', 'Auto handoff', null]]);
  assert.match(asked[0].card.note, new RegExp(`these ${total} \\(\\d+ hooks, \\d+ agents\\) now`));
  assert.equal(asked[0].card.list.hint, `l list all ${total}`);
  for (const a of expectedApprovals()) assert.ok(asked[0].card.list.lines.some((line) => line.includes(a.id)), `${a.id} can be read before answering`);
  assert.match(asked[1].card.note, /Your own text stays as it is/);
  assert.equal(readAgentFileSetting(env).stored, 'off');
  assert.equal(museCalls(env).filter((c) => c.includes('approve')).length, 0);
  const screen = w.screen();
  for (const a of expectedApprovals()) {
    assert.ok(screen.split('\n').includes(`     muse plugins approve ${a.id}`), `${a.id} command on one line`);
  }
  assert.match(asked[0].card.note, /Muse runs plugin hooks and agents only after you approve them/);
  assert.match(screen, new RegExp(`! Approvals +${total} \\(\\d+ hooks, \\d+ agents\\) still to approve`));
  assert.equal(printed.text(), '');
});

test('the pack offer is the last card question, with a No default; a No is remembered', async () => {
  const { env } = plainSandbox();
  const { cards, asked, dialed } = installer([false, false, false]);
  assert.equal(await install({ env, flags: {}, interactive: true, ask: cards.ask, print: () => {}, cards }), 0);
  assert.deepEqual(asked.map((a) => [a.card.tag, a.card.title, a.defaultYes ?? false]), [['LIT 1/4', 'Approvals', false], ['LIT 2/4', 'Rules file', true], ['LIT 4/4', 'Extensions', false]]);
  assert.deepEqual(dialed.map((d) => d.tag), ['LIT 3/4']);
  assert.match(asked[2].card.note, /wjgoarxiv-skills/);
  assert.match(asked[2].card.note, /nothing of yours is moved or deleted/);
  assert.equal(JSON.parse(readFileSync(join(env.XDG_DATA_HOME, 'litmuse', 'extension-offer.json'), 'utf8')).declined, true);
});

test('the first card has a dim pointer for agents in its empty row and no extra height; ROUND_ENDS closes the cards', async () => {
  for (const [columns, hint] of [[90, 'Agent? See npx --yes @litfamily/litmuse@latest install --agent.'], [40, 'Agent? See install --agent.']]) {
    const { env } = sandbox();
    const { w, cards, asked } = installer([false, false], { columns });
    let printed = 0;
    await install({ env, flags: {}, interactive: true, ask: cards.ask, print: () => { printed += 1; }, cards, tty: true });
    assert.equal(printed, 0);
    assert.deepEqual(asked.map((a) => a.card.tag), ['LIT 1/3', 'LIT 2/3']);
    const rows = rowsOf(w.raw());
    const at = rows.findIndex((row) => row.includes('Agent?'));
    assert.match(rows[at], new RegExp(`^ │ ${hint.replace(/[.?]/g, '\\$&')} +│$`));
    assert.match(rows[at + 1], /^ │ · Host/);
    assert.equal(rows.filter((row) => row.includes('Agent?')).length, 1);
    assert.ok(w.raw().includes(`\x1b[2m${hint}`), 'dim');
    const ends = rows.filter((row) => row.includes('ROUND_ENDS'));
    assert.equal(ends.length, 1);
    assert.equal(ends[0].trim(), roundEndsLine({ env, tty: true }), 'one whole line, whatever the width');
    assert.equal(rows.filter((row) => row.trim()).at(-1), ends[0]);
  }
  const empty = window_({ columns: 40 });
  const full = window_({ columns: 40 });
  for (const [w, hints] of [[empty, []], [full, ['x'.repeat(60), 'short']]]) w.cards.panel({ title: 't', hints, sections: [{ rows: [{ value: 'v' }] }] });
  assert.equal(strip(empty.raw()).split('\n').length, strip(full.raw()).split('\n').length);
});

test('with --yes the cards leave the approvals to the person and never offer --approve', async () => {
  const { env } = sandbox();
  const { w, cards, asked } = installer([]);
  assert.equal(await install({ env, flags: { yes: true }, interactive: true, ask: cards.ask, print: () => {}, cards }), 0);
  assert.equal(asked.length, 0);
  assert.equal(museCalls(env).filter((c) => c.includes('approve')).length, 0);
  const screen = strip(w.raw()).replace(/\s+/g, ' ');
  assert.match(screen, /The person who uses Muse runs these when ready:/);
  assert.doesNotMatch(screen, /--approve/);
});

test('Yes approves exactly what was listed, and a reinstall asks only what is left', async () => {
  const { env } = sandbox();
  const first = installer([true, true]);
  await install({ env, flags: {}, interactive: true, ask: first.cards.ask, print: () => {}, cards: first.cards });
  assert.match(first.w.screen(), /✓ Approved +\d+ \(\d+ hooks, \d+ agents\)/);
  assert.match(first.w.screen(), /LitMuse [\d.]+ is installed[^]*✓ Approvals +every hook and agent is approved/);
  assert.match(first.w.screen(), /✓ Rules file +created\s/);

  // An update re-arms approvals; the block is already there, so only one question is left.
  const again = installer([true]);
  await install({ env, flags: {}, interactive: true, ask: again.cards.ask, print: () => {}, cards: again.cards });
  assert.deepEqual(again.asked.map((a) => [a.card.tag, a.card.title]), [['LIT 1/2', 'Approvals']]);
  assert.deepEqual(again.dialed.map((d) => d.tag), ['LIT 2/2'], 'the dial is asked on every install and update, starting where the value is');
});

test('an approval Muse refuses is shown as failed, and the panel says what is still waiting', async () => {
  const { env, home } = sandbox();
  const bin = join(home, 'muse-refusing.mjs');
  writeFileSync(bin, `#!/usr/bin/env node
if (process.argv[3] === 'approve' && process.argv[4].endsWith(':stop')) { console.error('refused for the test'); process.exit(1); }
await import(${JSON.stringify(pathToFileURL(FAKE_MUSE).href)});
`, { mode: 0o755 });
  const { w, cards } = installer([true, false]);
  await install({ env: { ...env, LITMUSE_MUSE_BIN: bin }, flags: {}, interactive: true, ask: cards.ask, print: () => {}, cards });
  assert.match(w.screen(), /✗ Approve +litmuse:hook:stop: refused for the test/);
  assert.match(w.screen(), /! Approvals +1 \(1 hook\) still to approve[^]*\n {5}muse plugins approve litmuse:hook:stop\n/);
});

test('with one question left out, the others count again', async () => {
  const only = sandbox();
  const one = installer([false]);
  await install({ env: only.env, flags: { noAgentFile: true }, interactive: true, ask: one.cards.ask, print: () => {}, cards: one.cards });
  assert.deepEqual(one.asked.map((a) => a.card.tag), ['LIT 1/2']);
  assert.deepEqual(one.dialed.map((d) => d.tag), ['LIT 2/2']);
});

test('a refused install closes with a failure panel, and its remedy stays copyable', async () => {
  const { env, home } = sandbox();
  const { w, cards } = installer([]);
  const printed = collect();
  assert.equal(await install({ env: { ...env, LITMUSE_MUSE_BIN: join(home, 'no-muse'), PATH: home }, flags: {}, interactive: true, print: printed.print, cards }), 1);
  assert.match(w.screen(), /INSTALL STOPPED[^]*✗ Stage +Check[^]*✗ Reason +muse was not found on PATH/);

  setMuseState(env, { installed: true, source: join(ROOT, 'plugin') });
  const other = installer([]);
  const notes = collect();
  assert.equal(await install({ env, flags: {}, interactive: true, print: notes.print, cards: other.cards }), 1);
  assert.match(other.w.screen(), /✗ Reason +Muse already has LitMuse/);
  assert.match(notes.text(), /muse plugins remove litmuse[^]*No files written\./);
});

test('uninstall shows its plan and its result as panels and asks nothing, as before', async () => {
  const { env } = sandbox();
  await install({ env, flags: { yes: true, approve: true }, print: () => {} });
  const { w, cards, asked } = installer([]);
  assert.equal(await uninstall({ env, flags: {}, interactive: true, print: () => assert.fail('plain line'), cards }), 0);
  assert.equal(asked.length, 0);
  for (const part of [/LitMuse uninstall/, /also clears its approvals/, /✓ Muse plugin +removed from Muse/, /✓ Bundle +removed/, /Rules file +removed/, /stay in each project/]) assert.match(w.screen().replace(/ +│\n +│ +/g, ' '), part);
});

const noTmux = process.platform === 'win32' || spawnSync('tmux', ['-V']).status !== 0;

test('the real installer takes keys in a real terminal, then ends', { skip: noTmux && 'tmux is not installed', timeout: 90_000 }, async () => {
  const { env, home } = sandbox();
  const socket = `litmuse-cards-${process.pid}`;
  const tmux = (...args) => spawnSync('tmux', ['-L', socket, ...args], { encoding: 'utf8' }).stdout ?? '';
  const q = (s) => `'${String(s).replaceAll("'", `'\\''`)}'`;
  const vars = Object.entries({ ...env, TERM: 'xterm-256color', LANG: 'en_US.UTF-8' }).map(([k, v]) => `${k}=${q(v)}`).join(' ');
  const script = join(home, 'go.sh');
  const done = join(home, 'exit-code');
  writeFileSync(script, `cd ${q(home)}\nenv -i ${vars} ${q(process.execPath)} ${q(join(ROOT, 'bin', 'litmuse.mjs'))} install\necho $? > ${q(done)}\nsleep 60\n`);
  const until = async (check, what) => {
    for (let i = 0; i < 200; i += 1) {
      if (check()) return;
      await wait(150);
    }
    assert.fail(`${what}\n${tmux('capture-pane', '-p')}`);
  };
  try {
    tmux('-f', '/dev/null', 'new-session', '-d', '-x', '90', '-y', '30', `sh ${q(script)}`);
    await until(() => /LIT 1\/3[^]*Enter = No/.test(tmux('capture-pane', '-p')), 'the first card');
    tmux('send-keys', 'Right');
    await until(() => /Enter = Yes/.test(tmux('capture-pane', '-p')), 'the highlight');
    tmux('send-keys', 'n');
    await until(() => /LIT 2\/3/.test(tmux('capture-pane', '-p')), 'the second card');
    await wait(500);
    tmux('send-keys', 'n');
    await until(() => /LIT 3\/3[^]*Enter keeps this/.test(tmux('capture-pane', '-p')), 'the dial');
    await wait(500);
    tmux('send-keys', 'Right');
    await until(() => /10%[^]*Enter sets this/.test(tmux('capture-pane', '-p')), 'the knob moved to 10');
    tmux('send-keys', 'Enter');
    await until(() => existsSync(done) && readFileSync(done, 'utf8') !== '', 'the end');
    assert.equal(readFileSync(done, 'utf8').trim(), '0');
    assert.equal(readAgentFileSetting(env).stored, 'off');
    assert.equal(JSON.parse(readFileSync(join(env.XDG_DATA_HOME, 'litmuse', 'config.json'), 'utf8')).autoHandoffDefault, 10, 'the dial answer is the saved default');
  } finally {
    tmux('kill-server');
  }
});

// The auto handoff dial: one card with a track, a knob and the value in force.
const DIAL = {
  tag: 'LIT 3/4', title: 'Auto handoff', start: 80, suggest: 40,
  note: 'When the chat fills up, LIT writes a handoff note so nothing is lost. At how much context?',
  host: 'LitMuse cannot start a compaction in Muse, so at that point the model writes the handoff note and reminds you to type /compact.',
};
const UP = '\x1b[A';
const DOWN = '\x1b[B';

async function turn(w, keys, spec = {}) {
  const asked = w.cards.dial({ ...DIAL, ...spec }).then((value) => ({ value }), (error) => ({ error }));
  await wait(15);
  for (const k of keys) {
    if (typeof k === 'function') k();
    else w.stdin.write(k);
    await wait(4);
  }
  return { ...(await Promise.race([asked, wait(700, { waiting: true })])), asked };
}

test('dial: the arrows move 5 or 1 points, digits and o set a value, Enter takes it, and both ends clamp', async () => {
  const E = KEY.enter;
  const times = (key, n) => Array.from({ length: n }, () => key);
  for (const [keys, spec, value] of [
    [[E], {}, 80], [[E], { start: null }, null], [[KEY.right, E], {}, 85], [[KEY.left, E], {}, 75], [[UP, E], {}, 81], [[DOWN, E], {}, 79],
    [['6', '5', E], {}, 65], [['o', E], {}, null], [['O', E], {}, null], [['7', E], {}, 7], [['0', '5', E], {}, 5], [['9', '9', E], {}, 99], [['1', '0', '0', E], {}, 10],
    [['4', KEY.right, E], {}, 5 + 5], [[...times(KEY.right, 8), E], {}, 95], [[...times(UP, 30), E], {}, 99], [[...times(KEY.left, 20), E], {}, null],
    [[...times(DOWN, 90), E], {}, null], [[KEY.right, E], { start: null }, 10], [[UP, E], { start: null }, 1], [[DOWN, E], { start: 1 }, null],
    [[KEY.left, E], { start: 10 }, null], [[KEY.left, E], { start: 96 }, 95], [[KEY.right, E], { start: 96 }, 96], [[KEY.right, E], { start: 12 }, 15],
    [[KEY.left, E], { start: 12 }, 10], [['x', ' ', E], {}, 80], [['9', 'x', '5', E], {}, 5],
  ]) {
    const w = window_();
    const got = await turn(w, keys, spec);
    assert.equal(got.value, value, `${JSON.stringify(keys)} from ${spec.start === undefined ? 80 : spec.start}`);
    assert.deepEqual(w.stdin.rawModes, [true, false]);
    assert.equal(w.stdin.isPaused(), true);
  }
});

test('dial: Enter folds the card to one row with the value, and an untouched off reads off', async () => {
  const w = window_();
  await turn(w, [KEY.right, KEY.enter]);
  assert.match(w.screen().split('\n').at(-2), /^ ✓ Auto handoff +85%$/);
  const off = window_();
  await turn(off, ['o', KEY.enter]);
  assert.match(off.screen().split('\n').at(-2), /^ ✓ Auto handoff +off$/);
});

test('dial: Ctrl+C, Ctrl+D and a closed terminal stop with the same words, and the terminal is given back', async () => {
  for (const [key, words] of [[KEY.ctrlC, 'Aborted with Ctrl+C'], [KEY.ctrlD, 'Aborted with Ctrl+D']]) {
    const w = window_();
    const { error } = await turn(w, [key]);
    assert.equal(error.message, words);
    assert.deepEqual(w.stdin.rawModes, [true, false]);
    assert.match(w.screen(), /✗ Auto handoff +stopped/);
    for (const name of ['exit', 'SIGINT', 'SIGTERM', 'SIGHUP']) assert.equal(w.proc.listenerCount(name), 0, name);
  }
  const w = window_();
  assert.match((await turn(w, [() => w.stdin.end()])).error.message, /terminal closed/);
});

test('dial: keys typed before the card is drawn, and the Enter that follows a y, are not taken', async () => {
  const w = window_();
  w.stdin.write('9\r');
  const early = await turn(w, [KEY.esc]);
  assert.equal(early.waiting, true);
  w.stdin.write(KEY.enter);
  assert.equal((await early.asked).value, 80);
  let t = 1000;
  const h = window_({ clock: () => t });
  assert.equal((await press(h, ['y'])).answer, true);
  t += 100;
  const next = await turn(h, [KEY.enter]);
  assert.equal(next.waiting, true, 'the habit Enter is dropped');
  t += 400;
  h.stdin.write(KEY.enter);
  assert.equal((await next.asked).value, 80);
});

test('dial: the card shows the step, the note, both ends, the value under the knob, the host line and the keys', async () => {
  const w = window_({ columns: 100, rows: 40 });
  await turn(w, [KEY.enter]);
  const card = w.lastCard();
  const text = card.join('\n');
  for (const part of ['LIT 3/4', 'Auto handoff', DIAL.note, 'off', '99', '80%', DIAL.host, '←/→ 5 points', '↑/↓ 1 point', 'type a number', 'o off', 'Enter keeps this', 'Ctrl+C stop']) assert.ok(text.replace(/ +│\n[^\n]*│ +/g, ' ').includes(part), part);
  assert.doesNotMatch(text, /is a good start/, 'a value is in force, so no suggestion');
  const moved = window_({ columns: 100, rows: 40 });
  await turn(moved, [KEY.right, KEY.enter]);
  assert.match(moved.lastCard().join('\n'), /85%[^]*Enter sets this/);
  assert.doesNotMatch(moved.lastCard().join('\n'), /80%/);
  const fresh = window_({ columns: 100, rows: 40 });
  await turn(fresh, [KEY.enter], { start: null });
  assert.match(fresh.lastCard().join('\n'), /40 is a good start/);
});

test('dial: the knob moves along the track, off is at the left end, and the value stands under it', async () => {
  const track = async (value) => {
    const w = window_({ columns: 100, rows: 40 });
    await turn(w, [], { start: value });
    w.stdin.write(KEY.enter);
    const card = w.lastCard();
    const at = card.findIndex((line) => line.includes('●'));
    assert.ok(at > 0, `a knob for ${value}`);
    return { knob: card[at].indexOf('●'), under: card[at + 1], line: card[at], all: card };
  };
  const [off, low, mid, high] = [await track(null), await track(20), await track(80), await track(99)];
  assert.ok(off.knob < low.knob && low.knob < mid.knob && mid.knob < high.knob, [off, low, mid, high].map((t) => t.knob).join(' < '));
  assert.match(off.under, /off/);
  for (const [t, word] of [[low, '20%'], [mid, '80%'], [high, '99%']]) {
    const centre = t.under.indexOf(word) + word.length / 2;
    assert.ok(Math.abs(centre - (t.knob + 0.5)) <= 2, `${word} stands under the knob: ${centre} vs ${t.knob}`);
  }
  assert.match(mid.line, /◂ +off [━─]*●[━─]* 99 +▸/);
  assert.ok(/━/.test(mid.line.slice(0, mid.knob)), 'the track fills up to the knob');
  assert.doesNotMatch(mid.line.slice(mid.knob + 1), /━/);
});

test('dial: every form fits every window and keeps the sentence, the value and the way out', async () => {
  const hold = (lines) => lines.filter((line) => !/^ [╭╰+]/.test(line)).map((line) => line.replace(/^ [│|] /, '').replace(/ [│|]$/, '')).join(' ').replace(/\s+/g, ' ');
  for (const [form, env] of Object.entries(FORMS)) {
    for (const columns of [40, 60, 80, 120]) {
      for (const rows of [12, 16, 24, 60]) {
        const w = window_({ columns, rows, env });
        await turn(w, ['x'], { start: 65 });
        const card = w.lastCard();
        assert.ok(card.length < rows, `${form} ${columns}x${rows}: ${card.length} rows`);
        const width = Math.min(columns - 2, 100);
        for (const line of card) {
          assert.ok(displayWidth(line) < columns, `${form} ${columns}x${rows}: ${line}`);
          if (/^ [╭│╰+|]/.test(line)) assert.equal(displayWidth(line), width + 1, `${form} ${columns}x${rows}: ${line}`);
        }
        const words = hold(card);
        for (const part of ['65%', 'Enter', 'Ctrl+C']) assert.ok(words.includes(part), `${form} ${columns}x${rows}: ${part}`);
        if (rows >= 24) for (const part of [DIAL.note, DIAL.host]) assert.ok(words.includes(part.replace(/[·—→…]/g, (c) => ({ '·': '-', '—': '-', '→': '->', '…': '...' })[c])), `${form} ${columns}x${rows}: ${part}`);
        assert.equal(CAPS.test(w.raw()), form === 'round', `${form} ${columns}`);
        w.stdin.write(KEY.enter);
        await wait(10);
      }
    }
  }
  const ascii = window_({ env: FORMS.ascii });
  await turn(ascii, [KEY.enter]);
  assert.doesNotMatch(strip(ascii.raw()), /[^\x00-\x7f]/);
  assert.match(strip(ascii.raw()), /Left\/Right 5 points[^]*Up\/Down 1 point/);
  const none = window_({ env: FORMS.none });
  await turn(none, [KEY.enter]);
  assert.doesNotMatch(none.raw(), /\x1b\[[0-9;]*m/);
});

test('dial: a resize while the card is open draws it for the new window', async () => {
  const w = window_({ columns: 100 });
  await turn(w, [() => { w.stdout.columns = 50; w.stdout.emit('resize'); }, KEY.enter]);
  for (const line of w.lastCard()) assert.ok(displayWidth(line) < 50, line);
});
