// `litmuse config`: one command that shows every LitMuse setting and changes one (C15). A bare `config` only reads.
// `config <key> <value>` checks the value against the key's choices before anything is written; a wrong key or value
// prints the choices and exits 64. Product settings live in LitMuse's own config.json ($XDG_DATA_HOME/litmuse), except
// `style` (style.json, read at session start) and `autoHandoff` (per project, .litmuse/handoff/auto.json; its user-level
// default `autoHandoffDefault` is in config.json). LitMuse
// writes no Muse setting: `permissionMode` prints the Muse flag for the chosen mode (C14), and keys Muse cannot honour
// are listed as host-no.
import { readConfig, writeConfig } from './config.mjs';
import { AGENT_FILE_MODES, AUTONOMY_MODES, readAgentFileSetting, readAutonomySetting, setAgentFile } from './agent-file.mjs';
import { GLYPH_CHOICES } from './flags.mjs';
import { STYLES, readStyle, styleCommand } from './style.mjs';
import { RECEIPT_MODES, receiptSettings } from '../plugin/hooks/lib/receipts.mjs';
import { answerAutoHandoff, readAutoHandoff, userAutoHandoff } from '../plugin/hooks/lib/auto-handoff.mjs';

export const ENGINE_MARK_ENV = 'LITCLAUDE_MARK';

export const PERMISSION_FLAGS = Object.freeze({
  safe: 'muse (no flag: Muse asks before each tool, its own default)',
  balanced: 'muse --approval-mode on-request',
  yolo: 'muse --yolo',
});

const stored = (env, key, choices, fallback) => (choices.includes(readConfig(env)[key]) ? readConfig(env)[key] : fallback);
const plain = (key, choices, fallback, note) => ({
  key, choices, note,
  read: (env) => stored(env, key, choices, fallback),
  write: (env, value) => { writeConfig(env, { [key]: value }); return []; },
});

// Every setting, in the order `config` lists them. `read` gives the current value; `write` saves a checked value and
// returns extra lines to print; `hostNo` keys are shown and never changed.
export const SETTINGS = [
  {
    key: 'agentFile', choices: AGENT_FILE_MODES, note: "the LitFamily block in Muse's user rules file; acts at once",
    read: (env) => readAgentFileSetting(env).mode,
    apply: (env, value, print) => setAgentFile(value, env, print),
  },
  {
    key: 'autonomy', choices: AUTONOMY_MODES, note: 'next start-work run: zero-touch refuses only the denylist; ask parks what it cannot check',
    read: (env) => readAutonomySetting(env),
    write: (env, value) => { writeConfig(env, { autonomy: value }); return []; },
  },
  { ...plain('receiptGate', RECEIPT_MODES, 'shadow', 'turn end after a lit code edit with no passing check: shadow logs, enforce holds'), read: (env) => receiptSettings(env).gate },
  { ...plain('verifyNudge', ['on', 'off'], 'off', 'hold a turn end once after a code edit with no check since'), read: (env) => (receiptSettings(env).nudge ? 'on' : 'off') },
  plain('parkPing', ['on', 'osc777', 'off'], 'on', 'the wait notice: one terminal notice per parked step from the watched card'),
  plain('notify', ['off', 'finish', 'finish+sound'], 'off', 'finish notice from the watched card when LIT work finishes or a 3m+ turn ends'),
  plain('glyphs', GLYPH_CHOICES, 'auto', 'ends of the card pills; LITMUSE_GLYPHS wins when set'),
  plain('motion', ['full', 'subtle', 'off'], 'full', 'the moving card; LITMUSE_MOTION wins when set'),
  plain('look', ['auto', 'framed', 'plain'], 'auto', 'the card look: framed scene or plain text; LITMUSE_CARD wins when set'),
  plain('accent', ['cyan', 'violet', 'pink', 'orange', 'green', 'amber'], 'cyan', 'the card working accent; LITMUSE_ACCENT wins when set'),
  plain('appearance', ['auto', 'dark', 'light'], 'auto', 'terminal appearance hint for the card; LITMUSE_HUD_APPEARANCE wins when set'),
  plain('band', ['on', 'off'], 'on', 'show the status card between tasks; off hides it while no route is active'),
  {
    key: 'style', choices: [...STYLES, 'off'], note: 'the answer style added at session start',
    read: (env) => readStyle(env) ?? 'off',
    apply: (env, value, print) => {
      const code = styleCommand([value], env, () => {});
      if (code === 0) print(`STYLE: ${value} (from the next session start)`);
      else print('litmuse: could not save the style');
      return code;
    },
  },
  {
    ...plain('mark', ['on', 'meta', 'off'], 'on', 'files that extension engines make: visible mark and metadata, metadata only, or neither'),
    // The extension engines read only this variable (the shared LitFamily engine bridge), never LitMuse's config; the
    // SessionStart hook hands the stored value to their runs under the name stored here.
    write: (env, value) => { writeConfig(env, { mark: value, markEnv: ENGINE_MARK_ENV }); return []; },
  },
  plain('club', ['on', 'off'], 'on', 'the club look on the card after `litmuse invite @<id>`'),
  {
    ...plain('permissionMode', Object.keys(PERMISSION_FLAGS), 'safe', 'LitMuse writes no Muse permission setting; it prints the Muse flag for the mode'),
    write: (env, value) => { writeConfig(env, { permissionMode: value }); return [`Start Muse with: ${PERMISSION_FLAGS[value]}`]; },
  },
  {
    key: 'autoHandoff', choices: ['off', '1-99'], note: 'this project: write a handoff when context reaches the percent (same as lit-handoff auto; shows your default until the project has its own)',
    read: (env, cwd) => {
      const now = readAutoHandoff({ cwd }, env);
      return !now ? 'off' : now.invalid ? 'invalid' : String(now.percent);
    },
    valid: (value) => value === 'off' || /^(?:[1-9]|[1-9]\d)$/u.test(value),
    apply: (env, value, print, cwd) => {
      const line = answerAutoHandoff({ cwd, prompt: `lit-handoff auto ${value === 'off' ? 'off' : `on ${value}`}` });
      print(`AUTOHANDOFF: ${value}`);
      if (line) print(line);
      return 0;
    },
  },
  {
    key: 'autoHandoffDefault', choices: ['off', '1-99'], note: 'every project: the handoff percent the installer asks for; a project\'s own lit-handoff auto wins',
    read: (env) => {
      const now = userAutoHandoff(env);
      return now.state === 'on' ? String(now.percent) : now.state === 'invalid' ? 'invalid' : 'off';
    },
    valid: (value) => value === 'off' || /^(?:[1-9]|[1-9]\d)$/u.test(value),
    write: (env, value) => { writeConfig(env, { autoHandoffDefault: value === 'off' ? 'off' : Number(value) }); return []; },
  },
  { key: 'autoUpdate', choices: ['off'], hostNo: 'an update asks you to approve the hooks again in Muse, so LitMuse never updates by itself; run update', read: () => 'off' },
  { key: 'attribution', choices: ['off'], hostNo: 'Muse adds no AI co-author line, so there is nothing to switch', read: () => 'off' },
];

const byKey = new Map(SETTINGS.map((s) => [s.key, s]));
const keyList = () => SETTINGS.map((s) => s.key).join(', ');

/** install --permission-mode <m>: saves the user's pick and returns the line naming Muse's flag; no pick, no line. */
export function installPermissionLine(env, mode) {
  if (!mode || !PERMISSION_FLAGS[mode]) return null;
  writeConfig(env, { permissionMode: mode });
  return `PERMISSION_MODE: ${mode}. LitMuse writes no Muse permission setting; start Muse with: ${PERMISSION_FLAGS[mode]}`;
}

/** `litmuse config [<key> <value>]`; returns the exit code. */
export function settingsCommand(args, { env = process.env, print = console.log, cwd = process.cwd() } = {}) {
  const [key, value, ...extra] = args;
  if (!key) {
    const width = Math.max(...SETTINGS.map((s) => s.key.length)) + 2;
    for (const s of SETTINGS) {
      const current = String(s.read(env, cwd));
      const choices = s.hostNo ? `host-no: ${s.hostNo}` : s.choices.join(', ');
      print(`${s.key.padEnd(width)}${current.padEnd(11)} (${choices})${s.note ? `  ${s.note}` : ''}`);
    }
    print('Change one with: litmuse config <key> <value>. Card keys apply at the next draw, hook keys at the next turn, autonomy at the next start-work run.');
    return 0;
  }
  const s = byKey.get(key);
  if (!s) {
    print(`Unknown setting: ${key}. Settings: ${keyList()}`);
    return 64;
  }
  const word = String(value ?? '').trim();
  const ok = s.hostNo ? false : s.valid ? s.valid(word) : s.choices.includes(word);
  if (!ok || extra.length) {
    print(s.hostNo ? `${key} cannot be changed (host-no: ${s.hostNo})` : `${key} takes one of: ${s.choices.join(', ')}`);
    return 64;
  }
  if (s.apply) return s.apply(env, word, print, cwd);
  let more;
  try {
    more = s.write(env, word);
  } catch (e) {
    print(`litmuse: could not save the setting: ${e.message}`);
    return 1;
  }
  print(`${key.toUpperCase()}: ${word}`);
  for (const line of more) print(line);
  return 0;
}
