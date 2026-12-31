// The fire word on the framed card: it stands only where the card would say the general word LIVE, changes every ten
// seconds when the card is drawn anyway, moves no row and no column, and `config spinner off` brings LIVE back.
import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { cardText, watchView } from '../lib/card-view.mjs';
import { FIRE_WORDS } from '../lib/fire-words.mjs';
import { composeCard, say } from '../lib/framed-card.mjs';
import { install } from '../lib/install.mjs';
import { paths } from '../lib/paths.mjs';
import { ROOT, collect, sandbox } from './helpers.mjs';

const BIN = join(ROOT, 'bin', 'litmuse.mjs');
const NOW = Date.UTC(2026, 11, 31);
const at = new Date(NOW).toISOString();
const card = (over = {}) => ({
  active: true, route: 'debugging', session: 's', activeMs: 192_000, updated: NOW, now: NOW, noColor: false,
  plan: null, lanes: [], goal: null, threads: { rows: [], omitted: 0 }, ...over,
});
const facts = (over = {}) => ({ frames: [], skills: ['debugging'], tool: { name: 'bash', ms: 12_000, ok: true }, ctx: { used: 120_000, percent: 12 }, branch: 'main', ...over });
const frame = (stage) => ({ skill: 'start-work', family: 'main', stage, role: 'spine', status: 'active', n: 1, total: 3, at });
const draw = (c, f, over = {}) => composeCard(c, f, { width: 99, round: true, working: true, spinner: true, version: '1.2.3', ...over }).grid(null)
  .map((row) => row.map((cell) => cell?.ch ?? ' ').join(''));
const top = (c, f, over) => draw(c, f, over)[0];
const wordOf = (edge) => /([A-Z][A-Z ]*[A-Z]) [●○]/u.exec(edge)?.[1] ?? null;
const slot = (n) => NOW + n * 10_000;

test('the list is plain capitals without a sign, no word twice, none over 18 cells', () => {
  assert.ok(FIRE_WORDS.length >= 20);
  assert.equal(new Set(FIRE_WORDS).size, FIRE_WORDS.length);
  for (const word of FIRE_WORDS) {
    assert.match(word, /^[A-Z]+(?: [A-Z]+)*$/u);
    assert.ok(say(word).length <= 18, word);
  }
});

test('a working card with no stage says a fire word in place of LIVE, the next one ten seconds later', () => {
  const said = FIRE_WORDS.map((_, i) => wordOf(top(card({ now: slot(i) }), facts())));
  assert.deepEqual([...said].sort(), [...FIRE_WORDS].sort(), 'one round shows every word once');
  assert.equal(wordOf(top(card({ now: NOW + 9_999 }), facts())), said[0], 'the same word for ten seconds');
  assert.doesNotMatch(top(card(), facts()), /LIVE/u);
  assert.equal(top(card(), facts()).split('🔥').length - 1, 1, 'the flame of the pill stays the only one');
});

test('every other word stays: stage, rest, your turn, done, error, context, rewind, review', () => {
  const stays = [
    ['WORK ●', card({ route: 'start-work' }), facts({ frames: [frame('work')] })],
    ['LIVE ○', card(), facts(), { working: false }],
    ['YOUR TURN ●', card({ waiting: true }), facts()],
    ['DONE ✓', card({ route: 'start-work', plan: { file: 'plans/a.md', total: 1, done: 1, next: null, mtimeMs: NOW } }), facts({ frames: [frame('done')] })],
    ['LANE FAILED ✗', card({ lanes: [{ id: 'a', type: 'litmuse/lit-executor', status: 'failed', elapsedMs: 1 }] }), facts()],
    ['CONTEXT ●', card(), facts({ ctx: { used: 900_000, percent: 90 } })],
    ['REWIND <<', card({ route: 'lit-adhd' }), facts()],
    ['REVIEW 0/5 ●', card({ route: 'review-work' }), facts()],
    ['READY ○', card({ active: false, route: null, session: null }), facts({ skills: [], tool: null })],
  ];
  for (const [word, c, f, over] of stays) {
    assert.ok(top(c, f, over).includes(word), `${word}: ${top(c, f, over)}`);
    assert.deepEqual(draw(c, f, over), draw(c, f, { ...over, spinner: false }), word);
  }
  assert.match(draw(card(), facts()).join('\n'), /✓ bash · 0:12 ago/u, 'the last tool stays');
});

test('height, width and everything left of the word stay as with LIVE, at every width and moment', () => {
  const routes = ['debugging', 'lit-scientific-visualization', 'x'.repeat(40), '가나다 '.repeat(12)];
  let words = 0;
  for (const route of routes) {
    for (let width = 63; width <= 120; width += 1) {
      const old = draw(card({ route }), facts(), { width, spinner: false });
      for (let i = 0; i < FIRE_WORDS.length; i += 5) {
        const rows = draw(card({ route, now: slot(i) }), facts(), { width });
        assert.deepEqual(rows.slice(1), old.slice(1), `${route} ${width}`);
        const head = (edge) => edge.slice(0, edge.indexOf(route.slice(0, 5)) + 5);
        assert.equal(head(rows[0]), head(old[0]), `${route} ${width}: the version and the title stay`);
        assert.equal(say(rows[0]).length, say(old[0]).length);
        if (old[0].includes('LIVE ●')) assert.match(rows[0], / [A-Z ]+ ● ─╮$/u, `${route} ${width}: a word is always there`);
        words += old[0].includes('LIVE ●') && !rows[0].includes('LIVE') ? 1 : 0;
      }
    }
  }
  assert.ok(words > 0);
});

test('with room for none of the words the card keeps LIVE', () => {
  const tight = Array.from({ length: 40 }, (_, n) => card({ route: 'x'.repeat(n + 10) }))
    .map((c) => [top(c, facts(), { width: 63, version: undefined, spinner: false }), top(c, facts(), { width: 63, version: undefined })])
    .filter(([old]) => old.includes('LIVE ●')).at(-1);
  assert.equal(tight[1], tight[0]);
});

const terminal = (env, now = NOW) => cardText(card({ now }), { env: { ...env, COLORTERM: 'truecolor', LITMUSE_CARD: 'framed' }, stream: { isTTY: true, columns: 100 }, cwd: env.HOME, version: '1.2.3', now })
  .replace(/\u001b\[[0-9;]*[A-Za-z]/gu, '');

test('`config spinner`: on by default, off brings LIVE back, a wrong value changes nothing', () => {
  const { home, env } = sandbox();
  const config = (...args) => spawnSync(process.execPath, [BIN, 'config', ...args], { cwd: home, env, encoding: 'utf8', input: '' });
  assert.match(config().stdout, /^spinner\s+on\s+\(on, off\)/mu);
  assert.ok(FIRE_WORDS.some((word) => terminal(env).includes(`${word} ●`)));
  assert.match(config('spinner', 'off').stdout, /^SPINNER: off/mu);
  assert.match(terminal(env), /LIVE ●/u);
  const view = watchView(card(), { env: { ...env, COLORTERM: 'truecolor', LITMUSE_CARD: 'framed' }, stream: { isTTY: true, columns: 100, rows: 40 }, cwd: home, version: '1.2.3', now: NOW });
  assert.match(view.frame(0)[0], /LIVE/u, 'the watched card too');
  assert.equal(config('spinner', 'flames').status, 64);
  assert.match(config().stdout, /^spinner\s+off/mu);
  assert.equal(config('spinner', 'on').status, 0);
  assert.doesNotMatch(terminal(env), /LIVE/u);
});

test('an install and an update ask nothing about it and keep the choice', async () => {
  const { env } = sandbox();
  mkdirSync(dirname(paths(env).config), { recursive: true });
  writeFileSync(paths(env).config, `${JSON.stringify({ spinner: 'off' })}\n`);
  for (let i = 0; i < 2; i += 1) {
    const out = collect();
    assert.equal(await install({ env, flags: { yes: true }, print: out.print }), 0, out.text());
    assert.doesNotMatch(out.text(), /spinner/iu);
    assert.equal(JSON.parse(readFileSync(paths(env).config, 'utf8')).spinner, 'off');
  }
});

test('the help and both guides name the setting, and both say that Muse\'s own window cannot show the words', () => {
  const help = spawnSync(process.execPath, [BIN, '--help'], { env: sandbox().env, encoding: 'utf8' }).stdout;
  assert.match(help, /spinner/u);
  const guide = (name) => readFileSync(join(ROOT, 'docs', name), 'utf8').replace(/\s+/gu, ' ');
  for (const name of ['reference.md', 'reference_ko-KR.md']) assert.match(guide(name), /`spinner` \| on, off \|/u);
  assert.match(guide('reference.md'), /Muse's own window cannot show these words today/u);
  assert.match(guide('reference_ko-KR.md'), /Muse 자체 화면에는 지금 이 말을 띄울 수 없습니다/u);
});
