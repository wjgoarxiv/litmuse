import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { writeConfig } from '../lib/config.mjs';
import { glyphChoice, iconFontInstalled, roundEndsLine, roundGlyphs } from '../lib/glyphs.mjs';
import { sandbox } from './helpers.mjs';

const yes = () => true;
const no = () => false;

test('round ends: the square escape, then the terminal, then SSH, then an installed icon font', () => {
  for (const value of ['square', 'Square', 'SQUARE']) assert.equal(roundGlyphs({ LITMUSE_GLYPHS: value, WT_SESSION: 'x' }, yes), false, value);
  for (const value of ['round', 'nerd', 'basic']) assert.equal(roundGlyphs({ LITMUSE_GLYPHS: value, SSH_CONNECTION: 'x' }, no), false, `${value} is no choice any more`);
  for (const env of [{ WT_SESSION: 'x' }, { KITTY_WINDOW_ID: '1' }, { TERM: 'xterm-kitty' }, { TERM_PROGRAM: 'vscode' }, { TERM_PROGRAM: 'WezTerm' }, { TERM_PROGRAM: 'ghostty' }]) {
    assert.equal(roundGlyphs({ ...env, SSH_CONNECTION: 'x' }, no), true, JSON.stringify(env));
  }
  assert.equal(roundGlyphs({ SSH_CONNECTION: 'x' }, yes), false, 'the far machine\'s fonts say nothing about this screen');
  assert.equal(roundGlyphs({ TERM_PROGRAM: 'iTerm.app' }, yes), true);
  assert.equal(roundGlyphs({ TERM_PROGRAM: 'iTerm.app' }, no), false);
  assert.equal(roundGlyphs({ LITMUSE_GLYPHS: 'other' }, yes), true, 'an unknown value is no setting');
});

test('a choice saved by an older install is ignored, whatever it says', () => {
  const { env } = sandbox();
  const at = (extra = {}) => roundGlyphs({ ...env, ...extra }, no);
  assert.deepEqual(glyphChoice(env), { choice: 'auto', from: 'default' });
  for (const saved of ['round', 'square', 'oval', 7, null]) {
    writeConfig(env, { glyphs: saved });
    assert.equal(glyphChoice(env).choice, 'auto', String(saved));
    assert.equal(at(), false);
    assert.equal(at({ SSH_CONNECTION: 'x' }), false);
    assert.equal(at({ WT_SESSION: 'x' }), true);
  }
  assert.equal(at({ LITMUSE_GLYPHS: 'square', WT_SESSION: 'x' }), false, 'the escape wins');
  assert.equal(at({ LITMUSE_GLYPHS: 'auto', WT_SESSION: 'x' }), true, 'auto asks the terminal');
  assert.equal(at({ LITMUSE_GLYPHS: 'constructor', WT_SESSION: 'x' }), true, 'an unknown value is no setting');
});

test('ROUND_ENDS says ready, check or square, with one reason and one fix', () => {
  const { env } = sandbox();
  const line = (over = {}, extra = {}) => roundEndsLine({ env: { ...env, ...extra }, tty: false, platform: 'darwin', iconFont: no, ...over });
  const why = (text) => /^ROUND_ENDS: (check|square) \((.*); [^;]*\)$/.exec(text)?.slice(1).join(' ');
  assert.equal(line({}, { TERM_PROGRAM: 'vscode' }), 'ROUND_ENDS: ready in a dark full-colour terminal');
  assert.equal(line({}, { WT_SESSION: 'x' }), 'ROUND_ENDS: ready in a dark full-colour terminal');
  const dark = { TERM: 'xterm-kitty', COLORTERM: 'truecolor' };
  assert.equal(line({ tty: true }, dark), 'ROUND_ENDS: ready');
  assert.equal(line({ iconFont: yes }), line({ iconFont: yes }, { NO_COLOR: '1', TERM: 'dumb', COLORFGBG: '0;15' }), 'a shell without a terminal says nothing about the window');
  assert.equal(why(line({ iconFont: yes })), 'check an icon font is here, and this terminal is not known to use it');
  for (const [over, extra, want] of [
    [{ surface: false }, {}, 'square no surface enabled'],
    [{}, {}, 'square no icon font'],
    [{ iconFont: yes }, { SSH_CONNECTION: 'x' }, 'square SSH'],
    [{ platform: 'win32' }, {}, 'square Windows console'],
    [{ fontWhy: 'no net' }, {}, 'square font not installed (no net)'],
    [{ iconFont: yes }, { LITMUSE_GLYPHS: 'square' }, 'square LITMUSE_GLYPHS is square'],
    [{}, { LITMUSE_GLYPHS: 'nerd' }, 'square no icon font'],
    [{ tty: true }, { ...dark, NO_COLOR: '1' }, 'square NO_COLOR is set'],
    [{ tty: true }, { ...dark, TERM: 'dumb' }, 'square TERM is dumb'],
    [{ tty: true }, { ...dark, COLORFGBG: '0;15' }, 'square light ground'],
    [{ tty: true }, { TERM: 'xterm-256color' }, 'square fewer colours than truecolor'],
  ]) assert.equal(why(line(over, extra)), want);
  writeConfig(env, { glyphs: 'round' });
  assert.equal(why(line({ tty: true }, { ...dark, NO_COLOR: '1' })), 'square NO_COLOR is set');
  assert.equal(why(line()), 'square no icon font', 'a saved choice of an older install says nothing');
  writeConfig(env, { glyphs: 'square' });
  assert.equal(line({}, { WT_SESSION: 'x' }), 'ROUND_ENDS: ready in a dark full-colour terminal');
});

test('the font folders are asked only when nothing else decides', () => {
  const never = () => assert.fail('read the fonts');
  for (const env of [{ LITMUSE_GLYPHS: 'square' }, { WT_SESSION: 'x' }, { SSH_CONNECTION: 'x' }]) roundGlyphs(env, never);
});

test('icon fonts are found by file name, with bounds, and no link is followed', () => {
  const dir = mkdtempSync(join(tmpdir(), 'litmuse-fonts-'));
  const at = (...names) => join(dir, ...names);
  const found = (folder, over = {}) => iconFontInstalled({ folders: [at(folder)], ...over });
  const put = (folder, ...names) => {
    mkdirSync(at(folder), { recursive: true });
    for (const name of names) writeFileSync(at(folder, name), '');
  };
  put('plain', 'Arial.ttf', 'Confidential.otf', 'JetBrainsMonoNerdFont.txt', 'INFO.ttf', 'Snf-Regular.ttf');
  assert.equal(found('plain'), false);
  for (const [i, name] of ['JetBrainsMonoNerdFont-Regular.ttf', 'Symbols Nerd Font Mono.otf', 'Hack-NF-Bold.ttf', 'Iosevka NFM.ttc', 'x_NFP_.TTF'].entries()) {
    put(`f${i}`, name);
    assert.equal(found(`f${i}`), true, name);
  }
  put(join('deep', 'a', 'b', 'c'), 'SymbolsNerdFont.ttf');
  assert.equal(found('deep'), true, 'three folders down');
  put(join('deeper', 'a', 'b', 'c', 'd'), 'SymbolsNerdFont.ttf');
  assert.equal(found('deeper'), false, 'four folders down');
  put('many', 'a.ttf', 'b.ttf', 'zNerdFont.ttf');
  assert.equal(found('many', { limit: 2 }), false, 'too many names');
  assert.equal(found('missing'), false);
  if (process.platform !== 'win32') {
    mkdirSync(at('linked'));
    symlinkSync(at('deep', 'a'), at('linked', 'a'));
    symlinkSync(at('f0', 'JetBrainsMonoNerdFont-Regular.ttf'), at('linked', 'JetBrainsMonoNerdFont-Regular.ttf'));
    assert.equal(found('linked'), false);
  }
});

test('each platform reads its own font folders', () => {
  const home = mkdtempSync(join(tmpdir(), 'litmuse-fonts-'));
  const put = (...parts) => {
    mkdirSync(join(home, ...parts), { recursive: true });
    writeFileSync(join(home, ...parts, 'SymbolsNerdFont.ttf'), '');
  };
  put('xdg', 'fonts');
  put('local', 'Microsoft', 'Windows', 'Fonts');
  put('mac', 'Library', 'Fonts');
  assert.equal(iconFontInstalled({ platform: 'linux', env: { HOME: join(home, 'none'), XDG_DATA_HOME: join(home, 'xdg') } }), true);
  assert.equal(iconFontInstalled({ platform: 'win32', env: { LOCALAPPDATA: join(home, 'local') } }), true);
  assert.equal(iconFontInstalled({ platform: 'win32', env: {} }), false);
  assert.equal(iconFontInstalled({ platform: 'darwin', env: { HOME: join(home, 'mac') } }), true);
});
