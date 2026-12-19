import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { cardReason, cardText, watchView } from '../lib/card-view.mjs';
import { markRows } from '../lib/mark.mjs';
import { clipRow, nearest256, sceneOn } from '../lib/sunset.mjs';
import { displayWidth } from '../plugin/lib/rewind/gauge.mjs';
import { ROOT, sandbox } from './helpers.mjs';

// The status card at 256 colours (the same card as in truecolor, with the nearest palette colours), the frame's right
// edge on one column in every mode and width, one badge, and no line wider than the terminal.
const SGR = /\u001b\[[0-9;]*m/gu;
const bare = (text) => text.replace(SGR, '');
const TRUE_24 = /\u001b\[[0-9;]*[34]8;2;/u;
const PALETTE = /\u001b\[[0-9;]*[34]8;5;\d+/u;
const NOW = Date.UTC(2026, 10, 25);
const V = '1.2.3';
const tty = (columns, rows = 60) => ({ isTTY: true, columns, rows });
const E256 = { TERM: 'xterm-256color', LITMUSE_GLYPHS: 'round' };
const ETRUE = { COLORTERM: 'truecolor', TERM: 'xterm-256color', LITMUSE_GLYPHS: 'round' };
const cells = (text) => [...bare(text)].reduce((n, ch) => n + (/\p{Emoji_Presentation}/u.test(ch) ? 2 : displayWidth(ch)), 0);

const thread = (over = {}) => ({ session: 's', skill: 'start-work', stage: 'work', status: 'active', gauge: '[▉░░] 1/3', ...over });
const card = (over = {}) => ({
  active: true, route: 'start-work', kind: 'ignite', session: 's', activeMs: 90_000, updated: NOW, now: NOW, noColor: false,
  plan: { file: 'plans/todo.md', total: 3, done: 1, next: { row: 2, text: 'Add the flag' }, mtimeMs: NOW },
  lanes: [], goal: null, threads: { rows: [thread()], omitted: 0 }, ...over,
});
const STATES = {
  working: card(),
  idle: card({ active: false, route: null, threads: { rows: [], omitted: 0 } }),
  waiting: card({ waiting: true }),
  failed: card({ lanes: [{ id: 'l1', type: 'litmuse/lit-executor', status: 'failed', elapsedMs: 5000 }] }),
};

test('D-HUD5: at 256 colours the scene and the frame are drawn, as in truecolor', () => {
  assert.equal(sceneOn({ depth: '256', env: {}, cols: 120 }), true);
  assert.equal(sceneOn({ depth: '256', env: {}, cols: 63 }), false);
  assert.equal(sceneOn({ depth: '256', env: { COLORFGBG: '0;15' }, cols: 120 }), false);
  assert.equal(sceneOn({ depth: 'none', env: {}, cols: 120 }), false);
  for (const [name, c] of Object.entries(STATES)) {
    const at256 = cardText(c, { env: E256, stream: tty(120), version: V });
    const atTrue = cardText(c, { env: ETRUE, stream: tty(120), version: V });
    assert.match(bare(at256), /╭/u, `${name}: the frame`);
    assert.match(at256, PALETTE, `${name}: palette colours`);
    // the same card: every glyph on every row is the one truecolor draws; only the colour values differ
    assert.equal(bare(at256), bare(atTrue), name);
  }
});

test('D-HUD1: no 24-bit escape at 256 colours, in the card, the watched frames or the mark', () => {
  for (const [name, c] of Object.entries(STATES)) {
    for (const columns of [64, 100, 120, 160]) {
      assert.doesNotMatch(cardText(c, { env: E256, stream: tty(columns), version: V }), TRUE_24, `${name} ${columns}`);
      const view = watchView(c, { env: E256, stream: tty(columns), version: V, now: NOW });
      for (const t of [null, 0.4, 1.7, 5.1]) assert.doesNotMatch(view.frame(t).join('\n'), TRUE_24, `${name} watch ${columns} t=${t}`);
    }
  }
  assert.doesNotMatch(markRows({ cols: 120, depth: '256' }).join('\n'), TRUE_24);
  // and the truecolor card still prints 24-bit colour: the depth decides, not the card
  assert.match(cardText(STATES.working, { env: ETRUE, stream: tty(120), version: V }), TRUE_24);
});

test('nearest256 picks the closest of the colour cube and the grey ramp', () => {
  assert.equal(nearest256('#000000'), 16);
  assert.equal(nearest256('#ffffff'), 231);
  assert.equal(nearest256('#ff0000'), 196);
  assert.equal(nearest256('#808080'), 244, 'a mid grey takes the ramp, not the cube');
  assert.equal(nearest256('#ff2d8a'), 198);
  for (const hex of ['#1a1030', '#30363d', '#8be9fd', '#ffd24a']) assert.ok(nearest256(hex) >= 16 && nearest256(hex) <= 255, hex);
});

test('D-HUD10: the right edge of every row sits on one column in every mode and width', () => {
  for (const env of [E256, ETRUE, { ...ETRUE, LITMUSE_GLYPHS: 'basic' }]) {
    for (const [name, c] of Object.entries(STATES)) {
      for (const columns of [64, 65, 80, 99, 100, 119, 120, 121, 160]) {
        const edge = Math.min(120, columns - 1);
        const framed = cardText(c, { env, stream: tty(columns), version: V }).split('\n').filter((line) => /\u001b\[\d+G/u.test(line));
        assert.ok(framed.length >= 3, `${name} ${columns}: a framed card has a top, a body and a bottom`);
        for (const line of framed) {
          const [, n] = /\u001b\[(\d+)G/u.exec(line);
          const [left, right] = line.split(/\u001b\[\d+G/u);
          assert.equal(Number(n), edge, `${name} ${columns}: the edge column`);
          assert.equal(cells(left), edge - 1, `${name} ${columns}: the row up to its edge is ${edge - 1} cells wide`);
          assert.equal(cells(right), 1, `${name} ${columns}: one cell after the edge`);
          assert.match(bare(right), /^[╮│╯]$/u);
        }
      }
    }
  }
});

test('one badge: the framed card carries one LIT badge, and the plain card one LIT headline', () => {
  for (const env of [E256, ETRUE]) {
    for (const c of Object.values(STATES)) {
      assert.equal(bare(cardText(c, { env, stream: tty(120), version: V })).split('🔥 LIT').length - 1, 1, 'framed');
      for (const columns of [24, 40, 60, 63]) {
        const depth = env.COLORTERM ? 'truecolor' : '256';
        const lines = cardText(c, { env, stream: tty(columns), version: V }).split('\n').slice(markRows({ cols: columns, depth }).length);
        const lit = lines.filter((line) => /LIT/u.test(bare(line)));
        assert.equal(lit.length, 1, `${columns}: ${JSON.stringify(lit)}`);
        assert.equal(bare(lit[0]).match(/LIT/gu).length, 1, `${columns}: ${bare(lit[0])}`);
      }
    }
  }
});

test('no line is wider than the terminal, at any depth, below the card\'s size limit too', () => {
  for (const env of [E256, ETRUE, { TERM: 'xterm' }, { ...ETRUE, NO_COLOR: '1' }]) {
    for (const c of Object.values(STATES)) {
      for (const columns of [20, 24, 30, 44, 60, 63, 64, 80, 120, 200]) {
        for (const line of cardText(c, { env, stream: tty(columns), version: V }).split('\n')) {
          const edge = /\u001b\[(\d+)G/u.exec(line);
          const wide = edge ? Number(edge[1]) : cells(line);
          assert.ok(wide <= columns, `${JSON.stringify(env)} ${columns} columns: ${wide} cells in ${JSON.stringify(bare(line))}`);
        }
      }
    }
  }
});

test('the framed card says the version it is given, the manifest one on the real command, and none when it has none', async () => {
  const { packageVersion } = await import('../lib/bundle.mjs');
  const real = packageVersion();
  for (const env of [E256, ETRUE]) {
    const edge = (version, columns = 120) => bare(cardText(STATES.working, { env, stream: tty(columns), version })).split('\n').find((line) => line.startsWith('╭'));
    assert.ok(edge(V).includes(`🔥 LIT v${V}`), edge(V));
    assert.ok(edge(real).includes(`🔥 LIT v${real}`), edge(real));
    assert.ok(edge(V, 64).includes('🔥 LIT'), edge(V, 64));
    for (const none of [undefined, 'unknown']) assert.ok(edge(none).includes('🔥 LIT') && !/ v\d|unknown/u.test(edge(none)), edge(none));
  }
});

test('the reason a card is plain or framed is one line of `status`', () => {
  const reason = (env, stream) => cardReason({ env, stream });
  assert.equal(reason(ETRUE, tty(120)), null);
  assert.equal(reason(E256, tty(80)), null);
  assert.match(reason(ETRUE, tty(60)), /^framed card needs 64 columns, this terminal has 60$/);
  assert.match(reason({ TERM: 'xterm' }, tty(120)), /^framed card needs 256 colours or truecolor/);
  assert.match(reason({ ...ETRUE, NO_COLOR: '1' }, tty(120)), /NO_COLOR/);
  assert.match(reason({ ...ETRUE, COLORFGBG: '0;15' }, tty(120)), /light background/);
  assert.match(reason(ETRUE, {}), /not a terminal/);
  // `status` asks the host for its version and its plugin list: through the suite's fake Muse and a throwaway home, never the real one.
  const run = spawnSync(process.execPath, [join(ROOT, 'bin', 'litmuse.mjs'), 'status', '--offline'], { encoding: 'utf8', env: sandbox().env });
  assert.match(run.stdout, /^card: plain, .*not a terminal.*$/m, run.stdout);
  assert.equal(run.stdout.split('\n').filter((l) => /^card: /.test(l)).length, 1);
});

test('clipRow cuts to the width with an ellipsis, keeps the colour, and leaves a row that fits alone', () => {
  assert.equal(clipRow('hello world', 11), 'hello world');
  assert.equal(clipRow('hello world', 6), 'hello…\u001b[0m');
  assert.equal(clipRow('\u001b[1;33mhello world\u001b[0m', 6), '\u001b[1;33mhello…\u001b[0m');
  assert.equal(cells(clipRow('한글 계획 한글 계획', 7)), cells('한글 …'), 'a wide glyph is never split');
  assert.ok(cells(clipRow('🔥 LIT v1.2.3 a long headline', 9)) <= 9);
  assert.equal(clipRow('anything', 0), '');
});

// The background of a 256-colour terminal is unknown unless COLORFGBG says: macOS Terminal.app (256 colours only, a light
// default profile, no COLORFGBG) keeps the plain card unless the user opts in; everywhere else the framed card follows the
// same light/dark rule as truecolor.
const APPLE = { TERM: 'xterm-256color', TERM_PROGRAM: 'Apple_Terminal', LITMUSE_GLYPHS: 'round' };

test('the 256-colour framed card follows the light/dark rule; Terminal.app with no hint keeps the plain card', () => {
  const on = (env, depth = '256', cols = 120) => sceneOn({ depth, env, cols });
  assert.equal(on({ TERM_PROGRAM: 'Apple_Terminal' }), false, 'Terminal.app at 256 colours, no background hint');
  assert.equal(on({ TERM_PROGRAM: 'Apple_Terminal', COLORFGBG: '15;0' }), true, 'it says the ground is dark');
  assert.equal(on({ TERM_PROGRAM: 'Apple_Terminal', COLORFGBG: '0;15' }), false, 'it says the ground is light');
  assert.equal(on({ TERM_PROGRAM: 'Apple_Terminal', LITMUSE_CARD: 'framed' }), true, 'the user opts in');
  assert.equal(on({ TERM_PROGRAM: 'Apple_Terminal', COLORFGBG: '0;15', LITMUSE_CARD: 'framed' }), true, 'an opt-in beats the hint');
  assert.equal(on({ TERM_PROGRAM: 'Apple_Terminal' }, 'truecolor'), true, 'a terminal that announces truecolor is not the 256-only case');
  assert.equal(on({ TERM_PROGRAM: 'iTerm.app' }), true, 'another 256-colour terminal with no hint is treated as dark, like truecolor');
  assert.equal(on({}), true);
  assert.equal(on({ LITMUSE_CARD: 'plain' }), false, 'plain asked for');
  assert.equal(on({ LITMUSE_CARD: 'plain' }, 'truecolor'), false);
  assert.equal(on({ LITMUSE_CARD: 'Plain' }, 'truecolor'), false, 'any case');
  assert.equal(on({ LITMUSE_CARD: 'framed' }, 'none'), false, 'no colour, no frame, whatever is asked');
  assert.equal(on({ LITMUSE_CARD: 'framed' }, '256', 63), false, 'too narrow, whatever is asked');
  assert.equal(on({ LITMUSE_CARD: 'bogus', TERM_PROGRAM: 'Apple_Terminal' }), false, 'an unknown value changes nothing');
  assert.equal(on({ LITMUSE_CARD: 'bogus' }), true);
  const plain = cardText(STATES.working, { env: APPLE, stream: tty(120), version: V });
  assert.doesNotMatch(bare(plain), /╭/u);
  assert.match(bare(cardText(STATES.working, { env: { ...APPLE, LITMUSE_CARD: 'framed' }, stream: tty(120), version: V })), /╭/u);
  assert.match(bare(cardText(STATES.working, { env: { ...APPLE, COLORFGBG: '15;0' }, stream: tty(120), version: V })), /╭/u);
});

test('cardReason names the Terminal.app case and how to opt in, and the plain switch', () => {
  const why = cardReason({ env: APPLE, stream: tty(120) });
  assert.match(why, /^framed card at 256 colours needs a dark background/);
  assert.match(why, /Terminal\.app/);
  assert.match(why, /LITMUSE_CARD=framed/);
  assert.match(why, /COLORFGBG=15;0/);
  assert.equal(cardReason({ env: { ...APPLE, LITMUSE_CARD: 'framed' }, stream: tty(120) }), null);
  assert.match(cardReason({ env: { ...ETRUE, LITMUSE_CARD: 'plain' }, stream: tty(120) }), /^framed card is off: LITMUSE_CARD=plain$/);
  assert.match(cardReason({ env: APPLE, stream: tty(60) }), /needs 64 columns/, 'the width is named before the background');
});

test('the help text keeps every line inside a 120-column terminal', () => {
  const help = spawnSync(process.execPath, [join(ROOT, 'bin', 'litmuse.mjs'), 'help'], { encoding: 'utf8' }).stdout;
  for (const line of help.split('\n')) assert.ok(cells(line) <= 120, `${cells(line)} cells: ${line}`);
});
