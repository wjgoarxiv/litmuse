// The command line: every flag LitMuse takes. Anything else that starts with a dash is refused, except for `rewind`,
// which reads its own flags.
export const NPX = 'npx --yes @litfamily/litmuse@latest';
// `--glyphs auto` is the one value; round ends are decided by the terminal and the icon font, never by a saved choice.
export const GLYPH_CHOICES = ['auto'];
export const PERMISSION_MODES = ['safe', 'balanced', 'yolo'];

const SWITCHES = new Map([
  ['--dry-run', 'dryRun'], ['--yes', 'yes'], ['-y', 'yes'], ['--approve', 'approve'], ['--json', 'json'], ['--offline', 'offline'],
  ['--no-agent-file', 'noAgentFile'], ['--discard-modified', 'discardModified'], ['--card', 'card'], ['--watch', 'watch'],
  ['--all', 'all'], ['--allow-shadow', 'allowShadow'], ['--allow-downgrade', 'allowDowngrade'], ['--round', 'round'], ['--agent', 'agent'], ['--exact', 'exact'],
  ['--help', 'help'], ['-h', 'help'], ['--version', 'version'], ['-v', 'version'],
]);
const VALUES = new Map([['--auto-handoff', 'autoHandoff'], ['--scope', 'scope'], ['--from', 'from'], ['--family', 'family'], ['--older-than', 'olderThan'], ['--glyphs', 'glyphs'], ['--permission-mode', 'permissionMode'], ['--dir', 'dir'], ['--tab', 'tab']]);
// Values only `workflow-stage` takes; `rewind` reads its own --session, so these are parsed for workflow-stage alone.
const STAGE_VALUES = new Map([['--n', 'n'], ['--total', 'total'], ['--unit', 'unit'], ['--verdict', 'verdict'], ['--session', 'session']]);

/** `80`, `80%` or `off` as a percent (1-99) or null for off; undefined when it is neither. */
export function parseHandoffPercent(text) {
  const word = String(text ?? '').trim().toLowerCase().replace(/%$/, '');
  if (word === 'off') return null;
  return /^(?:[1-9]|[1-9]\d)$/.test(word) ? Number(word) : undefined;
}

export const FLAGS = [...SWITCHES.keys(), ...VALUES.keys(), ...STAGE_VALUES.keys()];

/** `{command, args, flags, problem}`; `problem` is what makes the line unusable, or null. */
export function parse(argv) {
  const flags = {};
  const rest = [];
  const problems = [];
  const values = argv.find((a) => !a.startsWith('-')) === 'workflow-stage' ? new Map([...VALUES, ...STAGE_VALUES]) : VALUES;
  let hostArgs = false;
  for (let i = 0; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '--') { hostArgs = true; continue; }
    if (hostArgs) { rest.push(a); continue; }
    if (a === '--dry-run' || a === '--dry-run=true' || a === '--dry-run=1' || a === '--dry-run=yes') flags.dryRun = true;
    else if (a.startsWith('--dry-run=')) problems.push('--dry-run takes true, 1 or yes.');
    else if (SWITCHES.has(a)) flags[SWITCHES.get(a)] = true;
    else if (!values.has(a)) rest.push(a);
    else if (argv[i + 1] === undefined || argv[i + 1].startsWith('-')) problems.push(`${a} needs a value.`);
    else flags[values.get(a)] = argv[++i];
  }
  const command = rest[0] ?? 'help';
  const unknown = command === 'rewind' || command === 'run' ? undefined : rest.find((a) => a.startsWith('-'));
  if (unknown) problems.unshift(`Unknown option: ${unknown}.`);
  if (flags.scope && !['user', 'project'].includes(flags.scope)) problems.push('--scope takes user or project.');
  if (flags.glyphs && !GLYPH_CHOICES.includes(flags.glyphs)) problems.push(`--glyphs takes ${GLYPH_CHOICES.join(', ')}.`);
  if ((flags.round || flags.glyphs) && !['install', 'update'].includes(command)) problems.push('--round and --glyphs work with install and update.');
  if (flags.allowDowngrade && !['install', 'update'].includes(command)) problems.push('--allow-downgrade works with install and update.');
  if (flags.exact && command !== 'restore') problems.push('--exact works with restore.');
  if (flags.dir && command !== 'agent-file') problems.push('--dir works with agent-file project.');
  if (flags.tab && command !== 'evidence') problems.push('--tab works with evidence.');
  if (flags.autoHandoff !== undefined && parseHandoffPercent(flags.autoHandoff) === undefined) problems.push('--auto-handoff takes a percent from 1 to 99, or off.');
  else if (flags.autoHandoff !== undefined && !['install', 'update'].includes(command)) problems.push('--auto-handoff works with install and update.');
  if (flags.permissionMode && !PERMISSION_MODES.includes(flags.permissionMode)) problems.push(`--permission-mode takes ${PERMISSION_MODES.join(', ')}.`);
  else if (flags.permissionMode && !['install', 'update'].includes(command)) problems.push('--permission-mode works with install and update.');
  return { command, args: rest.slice(1), flags, problem: problems[0] ?? null };
}
