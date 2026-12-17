// The status card's sunset, for a person's terminal with 256 colours or truecolor: a half-sunk sun with stars over it and a
// sea under it, painted only in cells that hold no text.
// `t` is seconds into the motion; null is the resting pose. Shapes hold still: only colours move, plus the ASCII sea,
// stars and shooting star.
import { displayWidth } from '../plugin/lib/rewind/gauge.mjs';
import { sample } from './mark.mjs';
import { readConfig } from './config.mjs';

const ESC = '\u001b';
export const MIN_COLS = 64;
export const MAX_WIDTH = 120;
export const SUN_W = 18;
export const SUN_ROWS = 3;
// The moment a single print of a working card shows. No shooting star is in flight then.
export const STILL_T = 4;
const NEON = Object.freeze(['#ff2d95', '#b48cff', '#8be9fd']);
export const FAINT = '#30363d';
const SLIT = '#1a1b26';

const LOOKS = {
  sunset: { sun: [['#7dcfff', '#c0eeff'], ['#7aa2f7', '#b4c8ff'], ['#bb9af7', '#f7768e']], sea: ['#f7768e', '#bb9af7', '#7aa2f7', '#7dcfff', '#3d59a1'] },
  turn: { sun: [['#ffc95a', '#fff0b8'], ['#ffaf3c', '#ffd98a'], ['#e08a1e', '#ffb95a']], sea: ['#ffd98a', '#ffaf3c', '#e08a1e', '#9a6420', '#5a4020'] },
  club: { sun: [['#ffe98a', '#fff7cc'], ['#f5c542', '#ffe07d'], ['#c98f1a', '#f0b93a']], sea: ['#fff0a8', '#f5c542', '#d49b24', '#8f6416', '#4d350b'] },
};
export const ACCENTS = Object.freeze({
  cyan: '#8be9fd',
  violet: '#b48cff',
  pink: '#ff2d8a',
  orange: '#ff8f3c',
  green: '#6bdb8f',
  amber: '#ffaf3c',
});
export function accentHex(env = process.env) {
  const key = String(env.LITMUSE_ACCENT || readConfig(env).accent || 'cyan').toLowerCase();
  return ACCENTS[key] ?? ACCENTS.cyan;
}
export function appearanceChoice(env = process.env) {
  const raw = String(env.LITMUSE_HUD_APPEARANCE ?? env.LITMUSE_APPEARANCE ?? '').toLowerCase();
  if (raw === 'dark' || raw === 'light') return raw;
  const saved = readConfig(env).appearance;
  return saved === 'dark' || saved === 'light' ? saved : null;
}
const RAINBOW = ['#ff6b6b', '#ffaf5f', '#ffff87', '#87ff9f', '#87d7ff', '#af87ff', '#ff87d7', '#ff6b6b'];

// LITMUSE_CARD: `framed` draws the card wherever colour and width allow (also where the background is unknown or said to
// be light), `plain` never does; any other value changes nothing. `appearance` light still keeps the scene off.
// Without LITMUSE_CARD the `look` setting (litmuse config look) decides the same way.
export function cardChoice(env = process.env) {
  const value = String(env.LITMUSE_CARD ?? '').toLowerCase();
  if (value === 'framed' || value === 'plain') return value;
  const saved = readConfig(env).look;
  return saved === 'framed' || saved === 'plain' ? saved : null;
}

// A 256-colour-only terminal whose background nobody announced and whose default is light: macOS Terminal.app. The card's
// text, frame and sea are light-on-dark colours, so there it stays plain unless the user opts in (or COLORFGBG says dark).
export const lightByDefault = (depth, env = process.env) => depth === '256' && env.TERM_PROGRAM === 'Apple_Terminal' && !env.COLORFGBG;

// Who sees the scene: truecolor or 256 colours, not a background the terminal says is light (COLORFGBG), and wide enough.
// At 256 colours it is the same card with the nearest palette colours (nearest256), never a plainer stand-in, under the same
// light/dark rule as truecolor, with Terminal.app's unannounced light default as the one exception.
export function sceneOn({ depth, env = process.env, cols }) {
  const choice = cardChoice(env);
  if (choice === 'plain') return false;
  if (!(depth === 'truecolor' || depth === '256') || cols < MIN_COLS) return false;
  const app = appearanceChoice(env);
  if (app === 'light') return false;
  if (choice === 'framed') return true;
  if (app === 'dark') return true;
  const light = /;(7|15)$/.test(env.COLORFGBG ?? '');
  return !light && !lightByDefault(depth, env);
}

// LITMUSE_MOTION wins when set; otherwise the `motion` setting (litmuse config motion).
export function motionMode(env = process.env) {
  if (env.LITMUSE_MOTION) {
    if (/^(off|reduced|0)$/i.test(env.LITMUSE_MOTION)) return 'off';
    if (/^subtle$/i.test(env.LITMUSE_MOTION)) return 'subtle';
    return 'full';
  }
  const saved = readConfig(env).motion;
  return saved === 'off' || saved === 'subtle' ? saved : 'full';
}
export const motionOff = (env = process.env) => motionMode(env) === 'off';

const SGR = /\u001b\[[0-9;]*m/gu;
const charCells = (ch) => Math.max(displayWidth(ch), /\p{Emoji_Presentation}/u.test(ch) ? 2 : 0);

// A row cut into rows of at most `width` cells; the colour in force carries on. Control characters are dropped.
export function wrapRow(row, width) {
  const out = [];
  let text = '';
  let used = 0;
  let sgr = '';
  for (const [token] of row.matchAll(/\u001b\[[0-9;]*m|[^]/gu)) {
    if (token.startsWith(`${ESC}[`)) {
      sgr = token === `${ESC}[0m` ? '' : sgr + token;
      text += token;
      continue;
    }
    if (/\p{Cc}/u.test(token)) continue;
    const cells = charCells(token);
    if (used + cells > width) {
      out.push(sgr ? `${text}${ESC}[0m` : text);
      text = sgr;
      used = 0;
    }
    text += token;
    used += cells;
  }
  return [...out, text];
}

// A row cut to `width` cells, with `…` in the last one when anything was lost (never a word cut with no sign of it); the
// colour is reset after it. A row that fits is returned as it is. It knows colour escapes (SGR) only, which is all the plain
// card prints (no cursor move, no link); any other escape would be counted as text.
export function clipRow(row, width) {
  const tokens = [...row.matchAll(/\u001b\[[0-9;]*m|[^]/gu)].map((m) => m[0]);
  const shown = tokens.filter((t) => !t.startsWith(`${ESC}[`) && !/\p{Cc}/u.test(t));
  if (shown.reduce((n, t) => n + charCells(t), 0) <= width) return row;
  if (width < 1) return '';
  let text = '';
  let used = 0;
  for (const token of tokens) {
    if (token.startsWith(`${ESC}[`)) { text += token; continue; }
    if (/\p{Cc}/u.test(token)) continue;
    const cells = charCells(token);
    if (used + cells > width - 1) break;
    text += token;
    used += cells;
  }
  return `${text}…${ESC}[0m`;
}

// Colours mix in eight kept steps, so a frame mixes nothing twice and neighbours merge.
const kept = new Map();
export function mix(a, b, k) {
  const step = Math.max(0, Math.min(8, Math.round(k * 8)));
  const key = a + b + step;
  if (kept.size > 4000) kept.clear();
  if (!kept.has(key)) kept.set(key, sample([a, b], step / 8));
  return kept.get(key);
}

const parts = (hex) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
const channel = (hex) => parts(hex).join(';');

// The xterm 256-colour palette entry nearest to a colour: the closer of the 6x6x6 cube (levels 0, 95, 135, 175, 215, 255)
// and the 24-step grey ramp (8 to 238), by squared distance in RGB. The 16 system colours are left alone: terminals theme them.
const LEVELS = [0, 95, 135, 175, 215, 255];
const nearestLevel = (v) => LEVELS.reduce((best, level, i) => (Math.abs(level - v) < Math.abs(LEVELS[best] - v) ? i : best), 0);
const distance = (a, b) => a.reduce((sum, v, i) => sum + (v - b[i]) ** 2, 0);
export function nearest256(hex) {
  const rgb = parts(hex);
  const cube = rgb.map(nearestLevel);
  const cubeIndex = 16 + 36 * cube[0] + 6 * cube[1] + cube[2];
  const cubeRgb = cube.map((i) => LEVELS[i]);
  const grey = Math.max(0, Math.min(23, Math.round((((rgb[0] + rgb[1] + rgb[2]) / 3) - 8) / 10)));
  const greyRgb = new Array(3).fill(8 + grey * 10);
  return distance(rgb, greyRgb) < distance(rgb, cubeRgb) ? 232 + grey : cubeIndex;
}

const codes = new Map();
const codeOf = ({ fg, bg, bold }, depth) => {
  const key = `${depth}|${fg ?? ''}|${bg ?? ''}${bold ? 'b' : ''}`;
  if (codes.size > 4000) codes.clear();
  if (!codes.has(key)) {
    const color = (hex, layer) => (depth === '256' ? `${layer};5;${nearest256(hex)}` : `${layer};2;${channel(hex)}`);
    codes.set(key, [bold && '1', fg && color(fg, 38), bg && color(bg, 48)].filter(Boolean).join(';'));
  }
  return codes.get(key);
};

// Cells `{ ch, fg?, bg?, bold? }` as one string; a colour is written only where it changes. `depth` is how the terminal
// announces its colour: truecolor writes 24-bit values, 256 the nearest palette entry. Nothing else prints a 24-bit escape.
export function ink(cells, depth = 'truecolor') {
  let out = '';
  let last = '';
  for (const cell of cells) {
    const code = cell ? codeOf(cell, depth) : '';
    if (code !== last) out += `${ESC}[0${code ? `;${code}` : ''}m`;
    last = code;
    out += cell ? cell.ch : ' ';
  }
  return last ? `${out}${ESC}[0m` : out;
}

// The neon a place on the card takes, pink to violet to cyan.
export const neon = (k) => (k < 0.5 ? mix(NEON[0], NEON[1], k * 2) : mix(NEON[1], NEON[2], k * 2 - 1));

// The dome in eighth blocks, with a thin dark slit over the second row and a thicker one over the third.
const DOME = [0, 1, 2].map((r) => Array.from({ length: SUN_W }, (_, x) => {
  const d = (x - (SUN_W - 1) / 2) / (SUN_W / 2);
  const fill = Math.max(0, Math.min(8, Math.round(Math.sqrt(1 - d * d) * 24) - (2 - r) * 8));
  if (fill === 0) return null;
  if (fill < 8) return { ch: '▁▂▃▄▅▆▇'[fill - 1] };
  return r === 0 ? { ch: '█' } : { ch: r === 1 ? '▇' : '▆', bg: SLIT };
}));
// Stars as [row, cells from the sun's left edge].
const STARS = [[0, -30], [1, -24], [0, -18], [1, -13], [0, -9], [1, -5], [0, 22], [1, 25], [0, 29], [1, 32], [0, 35]];
const CLEAR = 3;

/**
 * Where the scene goes over rows of cells, where an empty cell is null: the lowest three rows in a run that leave the
 * sun room, as near its usual place as they allow. `top` is null when there is no room anywhere.
 */
export function place(grid, width) {
  const home = Math.round(width * 0.62);
  const free = (r, from, to) => {
    for (let x = from; x < to; x += 1) if (x < 0 || x >= width || grid[r][x]) return false;
    return true;
  };
  const spots = Array.from({ length: Math.max(0, width - SUN_W - 1) }, (_, i) => i).filter((at) => Math.abs(at - home) <= 14).sort((a, b) => Math.abs(a - home) - Math.abs(b - home));
  for (let top = grid.length - SUN_ROWS; top >= 0; top -= 1) {
    const at = spots.find((x) => [0, 1, 2].every((i) => free(top + i, x - 2, x + SUN_W + 2)));
    if (at !== undefined) return { grid, width, at, top, sea: top + 2 };
  }
  return { grid, width, at: home, top: null, sea: grid.length - 1 };
}

function seaCell(dx, s, stops) {
  const far = Math.abs(dx);
  const wave = Math.sin(far * 0.62 - s * 2.3) + 0.8 * Math.sin(dx * 0.31 + s * 1.1) + 0.6 * Math.sin(dx * 1.37 - s * 0.7);
  const level = wave * 0.62 + 1.05 - far / 34;
  if (level < 0.22) return null;
  const hue = Math.min(3.99, far / 13);
  const base = mix(stops[Math.floor(hue)], stops[Math.floor(hue) + 1], hue % 1);
  return { ch: level > 1 ? '~' : level > 0.55 ? '-' : '.', fg: mix(FAINT, base, Math.min(1, 0.18 + level * 0.55)), bold: level > 1.5 };
}

/**
 * The scene for one moment: a Map from row index to that row's cells, `width` long and holey, and holey wherever the
 * grid holds text. `look` is sunset, turn (amber) or rainbow; `dim` is the resting card's quieter light.
 */
export function paint(spot, { t = null, look = 'sunset', dim = false } = {}) {
  const { grid, width, at, top, sea } = spot;
  const out = new Map();
  if (top === null && (t === null || sea < 0)) return out;
  const s = t ?? 0;
  const shade = (hex) => (dim ? mix(hex, FAINT, 0.6) : hex);
  const turning = (k) => sample(RAINBOW, (((k + s / 4.8) % 1) + 1) % 1);
  const stops = look === 'rainbow' ? [0, 0.15, 0.3, 0.45, 0.6].map(turning) : LOOKS[look].sea;
  const row = (r) => {
    if (!out.has(r)) out.set(r, new Array(width).fill(null));
    return out.get(r);
  };
  const clear = (r, x) => {
    if (x < 0 || x >= width) return false;
    for (let d = -CLEAR + 1; d < CLEAR; d += 1) if (grid[r][x + d]) return false;
    return true;
  };
  const mid = at + SUN_W / 2 - 0.5;
  if (top !== null) {
    for (const [r, dx] of STARS) {
      const x = at + dx;
      if (!clear(top + r, x)) continue;
      const glow = 0.5 + 0.5 * Math.sin(s * 1.7 + dx * 2.1);
      row(top + r)[x] = { ch: glow > 0.85 ? '*' : glow > 0.45 ? '+' : '.', fg: mix(FAINT, shade(dx % 2 ? '#bb9af7' : '#7dcfff'), 0.35 + 0.65 * glow) };
    }
    const dash = t === null ? 9 : s % 9;
    if (dash < 1.1) {
      const head = Math.round(at + SUN_W + 22 - (dash / 1.1) * 34);
      ['*', '-', '-', '.'].forEach((ch, i) => {
        if (clear(top, head + i)) row(top)[head + i] = { ch, fg: mix('#c0caf5', '#7aa2f7', i / 3), bold: i === 0 };
      });
    }
  }
  for (let x = 0; x < width; x += 1) {
    const cell = clear(sea, x) ? seaCell(x - mid, s, stops) : null;
    if (cell) row(sea)[x] = { ...cell, fg: shade(cell.fg) };
  }
  if (top !== null) {
    DOME.forEach((line, r) => line.forEach((cell, x) => {
      if (!cell) return;
      const heat = t === null ? 0.25 : 0.5 + 0.5 * Math.sin(s * 2.1 + r * 1.5 + 0.55 * Math.sin(x * 0.8 + s * 1.6));
      const fg = look === 'rainbow' ? mix(turning(x / SUN_W / 2 + r * 0.12), '#ffffff', 0.3 + 0.25 * heat) : mix(...LOOKS[look].sun[r], heat);
      row(top + r)[at + x] = { ...cell, fg: shade(fg) };
    }));
  }
  return out;
}
