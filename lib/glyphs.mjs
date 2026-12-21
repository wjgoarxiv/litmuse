// Whether LitMuse draws round ends (U+E0B6, U+E0B4) on pills and gauges. Every surface asks here, so one terminal never
// shows both forms. Auto is the only choice: the terminal's own word, then, off SSH, whether an icon font is installed
// here (install and update add one). LITMUSE_GLYPHS=square is the one escape, for a terminal that draws boxes; a choice
// saved by an older install is ignored. Only file names in the font folders are read.
import { readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { NPX } from './flags.mjs';
import { colourDepth } from './mark.mjs';

export const CAP_LEFT = '';
export const CAP_RIGHT = '';
const MAX_NAMES = 4000;
const MAX_DEPTH = 3;
const FONT = /\.(?:ttf|otf|ttc)$/i;
const ICONS = /nerd[ _-]?font|[ _-]nf[mp]?(?=[ _.-])/i;

const drawsCaps = (env) => Boolean(env.WT_SESSION || env.KITTY_WINDOW_ID) || env.TERM === 'xterm-kitty'
  || /^(?:vscode|wezterm|ghostty)$/i.test(env.TERM_PROGRAM ?? '');

const fontFolders = (env, platform) => {
  const home = env.HOME || homedir();
  if (platform === 'darwin') return [join(home, 'Library', 'Fonts'), '/Library/Fonts'];
  if (platform === 'win32') return [env.LOCALAPPDATA && join(env.LOCALAPPDATA, 'Microsoft', 'Windows', 'Fonts'), env.WINDIR && join(env.WINDIR, 'Fonts')].filter(Boolean);
  return [join(isAbsolute(env.XDG_DATA_HOME ?? '') ? env.XDG_DATA_HOME : join(home, '.local', 'share'), 'fonts'), join(home, '.fonts'), '/usr/local/share/fonts', '/usr/share/fonts'];
};

/** An icon font file is installed. Links are not followed; an unreadable folder or too many names means no. */
export function iconFontInstalled({ env = process.env, platform = process.platform, folders = fontFolders(env, platform), limit = MAX_NAMES } = {}) {
  const queue = folders.map((path) => [path, 0]);
  let seen = 0;
  for (const [path, depth] of queue) {
    let entries = [];
    try {
      entries = readdirSync(path, { withFileTypes: true });
    } catch { /* no such folder here */ }
    for (const entry of entries) {
      seen += 1;
      if (seen > limit) return false;
      if (entry.isDirectory()) {
        if (depth < MAX_DEPTH) queue.push([join(path, entry.name), depth + 1]);
      } else if (entry.isFile() && FONT.test(entry.name) && ICONS.test(entry.name)) return true;
    }
  }
  return false;
}

// The font folders are read at most once per process.
let installed = null;
const iconFontOnce = () => (installed ??= iconFontInstalled());

/** A font was added or removed: look again. */
export const forgetIconFont = () => { installed = null; };

/** `{choice, from}`: square when LITMUSE_GLYPHS says so, else auto. */
export function glyphChoice(env = process.env) {
  return String(env.LITMUSE_GLYPHS ?? '').toLowerCase() === 'square' ? { choice: 'square', from: 'environment' } : { choice: 'auto', from: 'default' };
}

export function roundGlyphs(env = process.env, iconFont = iconFontOnce) {
  if (glyphChoice(env).choice === 'square') return false;
  if (drawsCaps(env)) return true;
  return !env.SSH_CONNECTION && iconFont();
}

// What the window on stdout rules out. Without a terminal it says nothing about the window the user will look at.
function windowLimit(env) {
  if (env.NO_COLOR) return 'NO_COLOR is set; unset it';
  if (/^dumb$/i.test(env.TERM ?? '')) return 'TERM is dumb; use a full terminal';
  if (/;(7|15)$/.test(env.COLORFGBG ?? '')) return 'light ground; use a dark terminal';
  return colourDepth({ env, isTTY: true }) === 'truecolor' ? null : 'fewer colours than truecolor; use a truecolor terminal';
}

/**
 * The ROUND_ENDS line of install, update and doctor. `surface` is whether LitMuse is installed, so that its status card
 * is there; `fontWhy` is why the install could not add the font. An installed font is no proof that the terminal uses it.
 */
export function roundEndsLine({
  env = process.env, surface = true, tty = Boolean(process.stdout.isTTY), platform = process.platform, fontWhy = null,
  iconFont = () => iconFontInstalled({ env, platform }),
} = {}) {
  const again = `${NPX} install --yes`;
  const square = (why) => `ROUND_ENDS: square (${why})`;
  const check = (why) => `ROUND_ENDS: check (${why}; show your user the pill in step 7 of ${NPX} install --agent)`;
  if (!surface) return square(`no surface enabled; run ${again}`);
  const limit = tty ? windowLimit(env) : null;
  if (limit) return square(limit);
  if (glyphChoice(env).choice === 'square') return square('LITMUSE_GLYPHS is square; unset it');
  if (drawsCaps(env)) return `ROUND_ENDS: ready${tty ? '' : ' in a dark full-colour terminal'}`;
  if (env.SSH_CONNECTION) return square("SSH; a far machine's fonts say nothing about this screen, so use a terminal that draws round ends itself");
  if (iconFont()) return check('an icon font is here, and this terminal is not known to use it');
  if (fontWhy) return square(`font not installed (${fontWhy}); run ${again} to try again`);
  if (platform === 'win32') return square('Windows console; use Windows Terminal or VS Code');
  return square(`no icon font; run ${again}`);
}
