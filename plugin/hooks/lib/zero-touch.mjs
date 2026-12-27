import { createHash } from 'node:crypto';
import { closeSync, existsSync, lstatSync, openSync, readFileSync, readSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';
import { branchHeads, gitRoot, globHits, locate, protectedReason, within } from './shell-verdict.mjs';
import { baseName, carriedText, commandOf, decodeAnsiC, findExecs, isShell, lexShell } from './shell-parse.mjs';
import { WINDOWS, drivesSpelled, folderMarks, folderSpelled, inMadeFolder, pathFrom, plainForms, spelledOut, withoutFalseMarkers } from './plain-forms.mjs';
import { startedCommands } from './started-commands.mjs';

// Zero-touch start-work (setting `autonomy`: `zero-touch` or `ask`). A run that took a snapshot at its start runs every
// local call and refuses only:
//   (a) a forbidden action (push, publish, tag, version bump, reset, clean, config, a commit outside the run charter,
//       `gh release create`, `defaults write`, a Muse host setting, a LitMuse install) or a git verb that destroys history;
//   (b) a secret or a settings file;
//   (c) a write, move or delete inside `.git`, LitMuse run state, or outside the project, a granted write root and the
//       system temp folders;
//   (d) a download piped into a shell, or `sudo`.
// One more rule (e) covers what the guard cannot look into: a working child agent (Muse names no child session to the
// hooks, so the child would run outside this guard) and a tool this guard has no reading of (cron, MCP, a later Muse tool).
// A refusal is never parked: autopilot.mjs lists it in the run's `skipped` steps and in the end report.

export const AUTONOMY_MODES = Object.freeze(['zero-touch', 'ask']);
export const MAX_SKIPPED_STEPS = 64;

export const RULE = Object.freeze({
  forbidden: 'a: forbidden action',
  history: 'a: git history',
  charter: 'a: commit outside the run charter',
  secret: 'b: secret or settings',
  protected: 'c: .git or LitMuse run state',
  outside: 'c: outside the project',
  uncovered: 'c: a folder the restore point leaves out',
  download: 'd: download piped into a shell',
  sudo: 'd: sudo',
  unchecked: 'e: a call the guard cannot check',
  tooLong: 'e: a command over 4096 bytes, longer than the guard reads',
});
// The hook has 5 s; parsing a very long command can take longer, so the guard reads nothing past this many bytes.
export const MAX_GUARD_BYTES = 4096;

const dataHome = (env) => (isAbsolute(env.XDG_DATA_HOME ?? '') ? resolve(env.XDG_DATA_HOME) : join(env.HOME || homedir(), '.local', 'share'));

/** The `autonomy` stored in LitMuse's config.json (the file the installer writes), or null. */
export function storedAutonomy(env = process.env) {
  try {
    const file = join(dataHome(env), 'litmuse', 'config.json');
    if (lstatSync(file).isSymbolicLink()) return null;
    const mode = JSON.parse(readFileSync(file, 'utf8'))?.autonomy;
    return AUTONOMY_MODES.includes(mode) ? mode : null;
  } catch {
    return null;
  }
}

// A stored setting applies to every run. Without one, zero-touch is the default only for a run the user started (a typed
// plan path, the plan question's `yes`, an approved plan): a run no one approved does not get the wider authority.
export const readAutonomyMode = ({ env = process.env, userInvoked = true } = {}) => storedAutonomy(env) ?? (userInvoked ? 'zero-touch' : 'ask');

// --- text rules (a) and (d) ------------------------------------------------------------------------------------

// Rough shell segments: split at operators, subshells, substitutions and the loop and branch keywords.
const KEYWORDS = new Set(['do', 'then', 'else', 'elif', 'if', 'while', 'until', 'time', '!', '{', '}', 'done', 'fi', 'esac']);
const ASSIGN = /^[A-Za-z_][A-Za-z0-9_]*\+?=/u;
const unquote = (word) => word.replace(/^['"]+|['"]+$/gu, '');
const segmentsOf = (command, keepQuotes = false) => command.replace(/\\\n/gu, ' ').split(/\n|;|&&|\|\||\||&|\$\(|`|\(|\)/u).map((segment) => {
  const words = segment.trim().split(/\s+/u).filter(Boolean).map(keepQuotes ? (word) => word : unquote);
  while (words.length && (KEYWORDS.has(words[0]) || ASSIGN.test(words[0]))) words.shift();
  return words;
}).filter((words) => words.length);

const WRAPPERS = ['env', 'nice', 'nohup', 'command', 'exec', 'xargs', 'timeout'];
const usedWords = (words) => {
  let at = 0;
  while (WRAPPERS.includes(words[at])) at += words[at] === 'timeout' ? 2 : 1;
  return words.slice(at);
};

const GIT_VALUE_FLAGS = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace']);
const gitSub = (words) => {
  let at = 1;
  while (at < words.length && words[at].startsWith('-')) at += GIT_VALUE_FLAGS.has(words[at]) ? 2 : 1;
  return { sub: words[at] ?? '', rest: words.slice(at + 1) };
};
const has = (rest, ...flags) => rest.some((word) => flags.includes(word));
// Commands that print a stored credential, or every git setting (a token can sit in an `extraheader` or a remote URL).
function printsSecret(words) {
  if (words[0] === 'gh') return words[1] === 'auth' && (words[2] === 'token' || (words[2] === 'status' && has(words, '-t', '--show-token')));
  if (words[0] === 'security') return /^(?:find-(?:generic|internet)-password|dump-keychain|dump-trust-settings|export)$/u.test(words[1] ?? '');
  if (words[0] === 'history' || words[0] === 'fc') return true;
  if (words[0] === 'compgen') return words.some((w) => /^-[A-Za-z]*[vV]/u.test(w) || w === '--variable');
  if (['npm', 'pnpm', 'yarn'].includes(words[0])) {
    const at = words.findIndex((w) => w === 'config' || w === 'c');
    if (at > 0 && ['list', 'ls'].includes(words[at + 1])) return true;
  }
  if (words[0] === 'aws') return (words[1] === 'configure' && ['get', 'list', 'export-credentials'].includes(words[2])) || words.some((w) => /^(?:get-login-password|get-authorization-token|get-session-token)$/u.test(w));
  if (words[0] === 'gcloud') return (words[1] === 'auth' && words.some((w) => /^print-(?:access|identity)-token$/u.test(w))) || (words[1] === 'config' && words[2] === 'config-helper');
  if (words[0] === 'az') return words.includes('get-access-token');
  if (words[0] === 'launchctl') return ['getenv', 'print', 'export', 'dumpstate'].includes(words[1]);
  if (words[0] === 'jq' || words[0] === 'gojq' || words[0] === 'yq') return words.slice(1).some((w) => /(?<![.\w"'-])env(?![\w.-])|\$ENV\b/u.test(w));
  if (words[0] !== 'git') return false;
  const { sub, rest } = gitSub(words);
  return /^credential(?:-|$)/u.test(sub) || (sub === 'var' && has(rest, '-l')) || (sub === 'config' && has(rest, '-l', '--list', '--get-regexp'));
}
// `ps` prints each process's environment with the BSD `e` and `E` letters, in any cluster (`ps eww`, `ps -E`, `ps auxe`, `ps -ef`).
const PS_VALUE_FLAGS = new Set(['-o', '-O', '-p', '-t', '-u', '-U', '-G', '-g', '-C', '-s', '-D', '-N', '-M']);
function psShowsEnvironment(args) {
  return args.some((word, at) => !PS_VALUE_FLAGS.has(args[at - 1] ?? '') && /^-?[A-Za-z]+$/u.test(word) && (word.startsWith('-') || at === 0) && /[eE]/u.test(word));
}
// The whole environment printed (`printenv`, a bare `env`, `export -p`): it carries every token the session holds.
function dumpsEnvironment(words) {
  const [program, ...rest] = words;
  if (program === 'printenv') return true;
  if (program === 'env') {
    // `env` with only options and assignments prints the environment; with a command it runs that command.
    let at = 0;
    while (at < rest.length) {
      if (['-u', '--unset', '-C', '--chdir'].includes(rest[at])) at += 2;
      else if (rest[at].startsWith('-') || ASSIGN.test(rest[at])) at += 1;
      else break;
    }
    return at >= rest.length || dumpsEnvironment(rest.slice(at)) || printsSecret(rest.slice(at));
  }
  if (['export', 'declare', 'typeset'].includes(program)) return rest.every((word) => word.startsWith('-'));
  return program === 'set' && !rest.length;
}
// Interpreter code that prints the whole environment (`print(os.environ)`, `console.log(process.env)`); one named value
// (`os.environ.get("HOME")`, `process.env.HOME`) is not a dump.
const ENV_DUMP_CODE = /\bos\.environ\b(?!\s*(?:\.\s*get\b|\[))|\bprocess\.env\b(?!\s*(?:\.\s*\w|\[))|%ENV\b|\bENV\.(?:to_h|to_a|each|inspect|to_s|keys|values|map|select|reject|each_pair|filter|sort)\b|(?:^|[\s;(])(?:p|pp|puts|print)\s*\(?\s*ENV\b(?!\s*[[.])|\bgetenv\s*\(\s*\)|\$_(?:ENV|SERVER)\b(?!\s*\[)|\bDeno\.env\.toObject\b|\bin\s+ENVIRON\b|\bENVIRON\b(?!\s*\[)/u;
// Code that reads one environment value whose name says it is a credential (`process.env.GITHUB_TOKEN`, `$ENV{API_KEY}`).
const SECRET_VAR = /TOKEN|SECRET|KEY|PASSWORD|PASSWD|PASS|AUTH|CREDENTIAL/iu;
const ENV_NAMED = /(?:process\.env\s*(?:\.|\[\s*["'`])|os\.environ\s*(?:\.get\s*\(|\[)\s*["']|os\.getenv\s*\(\s*["']|\bENV\s*(?:\[|\.fetch\s*\()\s*["']|\$ENV\{\s*["']?|\bgetenv\s*\(\s*["']|Deno\.env\.get\s*\(\s*["']|\bENVIRON\s*\[\s*["'])(\w+)/gu;
const codeNamesSecretEnv = (code) => [...code.matchAll(ENV_NAMED)].some(([, name]) => SECRET_VAR.test(name));
// An environment lookup whose name is computed (`os.environ[k]`, `process.env[name]`) may be any credential.
const ENV_DYNAMIC = /(?:\bos\.environ|\bprocess\.env|\bENV)\s*\[\s*(?![\s"'`\]])|(?:\bos\.getenv|\bos\.environ\.get|\bgetenv|\bDeno\.env\.get|\bENV\.fetch)\s*\(\s*(?![\s"'`)])/u;
// Code that sends data to another host: a request with a body or a write method, a raw socket, a mail or file transfer.
const NET_SEND_CODE = /method\s*:\s*["'`](?:POST|PUT|PATCH|DELETE)\b|\brequests\.(?:post|put|patch|delete|request)\s*\(|\burlopen\s*\([^)]*\bdata\s*=|\bRequest\s*\([^)]*\bdata\s*=|\bhttps?\.request\s*\(|\bsocket\.(?:socket|create_connection)\s*\(|\bnet\.(?:connect|createConnection|Socket)\b|require\s*\(\s*["'](?:net|dgram|tls)["']\s*\)\s*\.\s*(?:connect|createConnection|createSocket)|\bsmtplib\.SMTP|\bftplib\.FTP|\bparamiko\b|\bXMLHttpRequest\b|\bsendBeacon\b|\bNet::HTTP\.post|\bHTTParty\.post|\bhttpx\.(?:post|put|patch|delete)\s*\(|\baiohttp\b[^\n]*\.(?:post|put)\s*\(/u;
// A word in command position read as the shell reads it: quotes removed (`"printenv"`, `p""rintenv`), any path dropped.
const commandWords = (words) => {
  const out = words.map((word) => word.replace(/["'\\]/gu, ''));
  if (out.length) out[0] = out[0].split('/').at(-1);
  return out;
};
/** True when any running part of the command prints a stored credential or the environment (both modes refuse it). */
export function printsCredential(command) {
  const { text, bodies } = splitHeredocs(command);
  for (const { feeder, body } of [...bodies, ...quotedCode(text)]) {
    if (feeder === 'shell' && printsCredential(body)) return true;
    if (feeder === 'code' && ENV_DUMP_CODE.test(body)) return true;
  }
  // The raw segments too: a quoted program name (`"printenv"`) is a command, not data.
  return [...segmentsOf(dataBlanked(command)).map(commandWords), ...quotedHeads(command)]
    .some((words) => dumpsEnvironment(words) || printsSecret(usedWords(words)));
}
function historyVerb(words) {
  const { sub, rest } = gitSub(words);
  switch (sub) {
    case 'push': case 'tag': case 'reset': case 'clean': case 'config': case 'filter-branch': case 'filter-repo':
      return RULE.forbidden;
    // Other ways to send commits away, and remote settings (a changed remote is where the next push goes).
    case 'subtree': case 'lfs':
      return has(rest, 'push') ? RULE.forbidden : null;
    case 'p4':
      return has(rest, 'submit') ? RULE.forbidden : null;
    case 'svn':
      return has(rest, 'dcommit', 'set-tree', 'commit-diff') ? RULE.forbidden : null;
    case 'remote':
      return has(rest, 'add', 'set-url', 'rename', 'remove', 'rm', 'set-branches', 'set-head') ? RULE.forbidden : null;
    case 'switch':
      return has(rest, '-f', '--force', '--discard-changes') ? RULE.history : null;
    case 'replace':
      return rest.some((word) => !['-l', '--list'].includes(word)) ? RULE.history : null;
    case 'branch':
      return has(rest, '-D', '-f', '--force') || (has(rest, '-d', '--delete') && has(rest, '-f', '--force')) ? RULE.history : null;
    case 'stash':
      return has(rest, 'drop', 'clear') ? RULE.history : null;
    case 'checkout':
      return has(rest, '.', '-B') || (has(rest, '-f', '--force') && rest.length === 1) ? RULE.history : null;
    case 'restore':
      return has(rest, '.') ? RULE.history : null;
    case 'update-ref':
      return has(rest, '-d') ? RULE.history : null;
    case 'reflog':
      return has(rest, 'expire', 'delete') ? RULE.history : null;
    case 'gc':
      return rest.some((word) => word.startsWith('--prune')) ? RULE.history : null;
    case 'notes':
      return has(rest, 'add', 'remove', 'edit', 'copy', 'merge', 'prune') ? RULE.history : null;
    case 'archive':
      return rest.some((word) => word === '--remote' || word.startsWith('--remote=')) ? RULE.forbidden : null;
    default:
      return null;
  }
}

const MANAGERS = new Set(['npm', 'pnpm', 'yarn', 'bun']);
const RELEASE_SUBS = new Set(['publish', 'unpublish', 'version', 'dist-tag', 'deprecate', 'owner', 'access', 'team', 'token', 'profile', 'hook', 'login', 'adduser', 'logout', 'star', 'unstar']);
const REGISTRY_PROGRAMS = new Set(['docker', 'podman', 'nerdctl', 'buildah', 'skopeo', 'helm', 'oras']);
const PUBLISH_PROGRAMS = new Set(['deno', 'jsr', 'uv', 'poetry', 'hatch', 'flit', 'pdm', 'maturin', 'vsce', 'ovsx', 'lerna']);
const AUTO_RELEASE = new Set(['semantic-release', 'release-it', 'np']);
// `gh` may read; every verb that creates, changes, merges, comments, uploads or deletes on GitHub is a forbidden action.
const GH_READ_VERBS = new Set(['list', 'view', 'status', 'diff', 'checks', 'download', 'watch', 'checkout', 'clone', 'get', 'ls', 'help', 'search']);
const GH_FREE = new Set(['status', 'search', 'browse', 'help', 'version', 'completion', '--version', '-h', '--help', 'api', 'auth']);
const GH_BODY_FLAG = /^(?:-f|-F|--field|--raw-field|--input|-f.+|-F.+)$/u;
function ghVerb(words) {
  const args = words.slice(1);
  const at = args.findIndex((word, i) => !word.startsWith('-') && !['-R', '--repo', '--hostname'].includes(args[i - 1] ?? ''));
  const group = args[at] ?? '';
  if (!group) return null;
  if (group === 'api') {
    const method = args.findIndex((word) => word === '-X' || word === '--method');
    const attached = args.find((word) => /^(?:-X.+|--method=.+)$/u.test(word));
    const verb = (method >= 0 ? args[method + 1] : attached?.replace(/^(?:-X|--method=)/u, '') ?? 'GET').toUpperCase();
    const authHeader = args.some((word, at) => (['-H', '--header'].includes(word) && /authorization|token/iu.test(args[at + 1] ?? '')) || (/^--header=/u.test(word) && /authorization|token/iu.test(word)));
    return verb !== 'GET' || authHeader || args.some((word) => GH_BODY_FLAG.test(word)) ? RULE.forbidden : null;
  }
  if (['secret', 'variable', 'secrets', 'variables'].includes(group)) return RULE.forbidden;
  if (group === 'auth') return ['status', 'token'].includes(args[at + 1]) ? null : RULE.forbidden;
  if (GH_FREE.has(group)) return null;
  const verb = args.slice(at + 1).find((word) => !word.startsWith('-'));
  return verb && GH_READ_VERBS.has(verb) ? null : RULE.forbidden;
}
const MANAGER_VALUE_FLAGS = new Set(['--prefix', '-C', '--workspace', '-w', '--filter', '-F', '--cwd', '--dir', '--registry', '--userconfig', '--cache', '--loglevel']);
const MUSE_PLUGIN_WRITES = new Set(['install', 'uninstall', 'remove', 'update', 'approve', 'enable', 'disable', 'trust']);
const MUSE_CONFIG_WRITES = new Set(['set', 'unset', 'edit', 'reset', 'add', 'remove']);
const LITMUSE_WRITES = new Set(['install', 'update', 'uninstall', 'config', 'style', 'extensions']);
const LITMUSE_NAME = /^(?:@litfamily\/)?litmuse(?:@[\w.-]+)?$/u;
// npm takes its own aliases and any unique prefix of a command (`npm pub`, `npm verison`, `npm author`).
const NPM_ALIASES = new Map([['author', 'owner'], ['verison', 'version'], ['add-user', 'adduser'], ['dist-tags', 'dist-tag'], ['c', 'config'], ['ogr', 'org']]);
const npmVerb = (word) => {
  const named = NPM_ALIASES.get(word) ?? word;
  if (RELEASE_SUBS.has(named) || word.length < 3) return named;
  return [...RELEASE_SUBS].some((sub) => sub.startsWith(word)) ? 'publish' : named;
};
const GLOBAL_FLAG = /^(?:-g|--global|--location=global|-g[A-Za-z]+)$/u;
const INSTALL_VERBS = new Set(['install', 'i', 'in', 'add', 'link', 'ln', 'uninstall', 'remove', 'rm', 'un', 'update', 'up', 'upgrade']);
/** The rule a package-manager call breaks: a release verb, a version change, or an install outside the project. */
function managerVerb(program, words) {
  let at = 1;
  let unknownLong = false;
  while (at < words.length && words[at].startsWith('-')) {
    unknownLong = /^--[\w-]+$/u.test(words[at]) && !MANAGER_VALUE_FLAGS.has(words[at]);
    at += MANAGER_VALUE_FLAGS.has(words[at]) ? 2 : 1;
  }
  const verbAt = (i) => (program === 'npm' ? npmVerb(words[i] ?? '') : words[i] ?? '');
  if (program === 'yarn' && words[at] === 'npm') return RELEASE_SUBS.has(words[at + 1]) ? RULE.forbidden : null;
  // An unknown long flag may take the next word as its value (`npm --userconfig x publish`), so the word after counts too.
  const next = unknownLong ? words.slice(at + 1).findIndex((word) => !word.startsWith('-')) : -1;
  if (RELEASE_SUBS.has(verbAt(at)) || (next >= 0 && RELEASE_SUBS.has(verbAt(at + 1 + next)))) return RULE.forbidden;
  if (verbAt(at) === 'pkg' && words[at + 1] === 'set' && words.some((word) => /^version=/u.test(word))) return RULE.forbidden;
  if (program === 'npm' && ['whoami', 'who-am-i'].includes(verbAt(at))) return RULE.forbidden;
  if (program === 'yarn' && words[at] === 'global') return RULE.outside;
  if (program === 'npm' && ['link', 'ln'].includes(words[at])) return RULE.outside;
  if (program === 'bun' && words[at] === 'link') return RULE.outside;
  if (INSTALL_VERBS.has(words[at]) && words.some((word) => GLOBAL_FLAG.test(word))) return RULE.outside;
  return null;
}
// Release tools beyond the JavaScript managers: verbs that publish, deploy or change a version.
const BUMPERS = new Set(['bump2version', 'bumpversion', 'bump-my-version', 'standard-version', 'commit-and-tag-version', 'changelogen']);
function otherRelease(program, words) {
  const rest = words.slice(1);
  if (program === 'cargo') return ['set-version', 'release'].includes(rest[0]) || (['ws', 'workspaces'].includes(rest[0]) && has(rest, 'publish', 'version')) ? RULE.forbidden : null;
  if (['poetry', 'hatch'].includes(program)) return rest[0] === 'version' && rest.slice(1).some((word) => !word.startsWith('-')) ? RULE.forbidden : null;
  if (program === 'pdm') return rest[0] === 'bump' ? RULE.forbidden : null;
  if (['mvn', 'mvnw'].includes(program)) return rest.some((word) => /^(?:deploy|release:\w+|deploy:\w+|site-deploy)$/u.test(word)) ? RULE.forbidden : null;
  if (['gradle', 'gradlew'].includes(program)) return rest.some((word) => /^:?(?:[\w-]+:)*(?:publish\w*|uploadArchives|release)$/u.test(word)) ? RULE.forbidden : null;
  if (program === 'dotnet') return rest[0] === 'nuget' && rest[1] === 'push' ? RULE.forbidden : null;
  if (program === 'nuget') return ['push', 'delete'].includes(rest[0]) ? RULE.forbidden : null;
  if (program === 'pod') return rest[0] === 'trunk' && ['push', 'register', 'delete', 'deprecate'].includes(rest[1]) ? RULE.forbidden : null;
  if (program === 'mix') return rest.some((word) => /^hex\.(?:publish|retire|owner)$/u.test(word)) ? RULE.forbidden : null;
  if (program === 'rye') return rest[0] === 'publish' || rest[0] === 'version' ? RULE.forbidden : null;
  if (program === 'anaconda') return rest.includes('upload') ? RULE.forbidden : null;
  if (program === 'swift') return rest.includes('package-registry') && rest.includes('publish') ? RULE.forbidden : null;
  if (program === 'glab') return ghVerb(words);
  return BUMPERS.has(program) ? RULE.forbidden : null;
}
function releaseVerb(words) {
  const [program] = words;
  if (MANAGERS.has(program)) return managerVerb(program, words);
  const other = otherRelease(program, words);
  if (other) return other;
  if (program === 'gh') return ghVerb(words);
  if (program === 'defaults' && words[1] === 'write') return RULE.forbidden;
  if ((program === 'cargo' && ['publish', 'yank', 'owner', 'login'].includes(words[1])) || (program === 'twine' && words[1] === 'upload')) return RULE.forbidden;
  if (program === 'gem' && ['push', 'yank', 'owner', 'signin'].includes(words[1])) return RULE.forbidden;
  if (AUTO_RELEASE.has(program)) return RULE.forbidden;
  if (PUBLISH_PROGRAMS.has(program) && words.slice(1, 4).some((word) => word === 'publish' || (program === 'maturin' && word === 'upload'))) return RULE.forbidden;
  if (REGISTRY_PROGRAMS.has(program) && (words.slice(1, 4).some((word) => ['push', 'cm-push', 'login', 'logout'].includes(word)) || words.some((word) => word === '--push' || /(?:^|=|,)type=registry\b/u.test(word)))) return RULE.forbidden;
  if (program === 'changeset' && (words[1] === 'publish' || words[1] === 'version')) return RULE.forbidden;
  // Host settings: Muse's plugin registry and config, and LitMuse's own installer and settings.
  if (program === 'muse') {
    if (words[1] === 'plugins' && MUSE_PLUGIN_WRITES.has(words[2])) return RULE.forbidden;
    if (words[1] === 'config' && words.slice(2).some((word) => MUSE_CONFIG_WRITES.has(word))) return RULE.forbidden;
    if (['login', 'logout', 'auth'].includes(words[1])) return RULE.forbidden;
  }
  const at = ['npx', 'bunx', 'pnpm', 'yarn', 'npm'].includes(program) ? words.findIndex((word) => LITMUSE_NAME.test(word)) : LITMUSE_NAME.test(program) ? 0 : -1;
  if (at >= 0) {
    const sub = words.slice(at + 1).find((word) => !word.startsWith('-'));
    if (LITMUSE_WRITES.has(sub)) return RULE.forbidden;
    if (sub === 'restore') return RULE.history;
  }
  return null;
}

const SHELLS = /^(?:\S*\/)?(?:ba|z|da|k|fi)?sh$/u;
const PIPED_DOWNLOAD = /\b(?:curl|wget)\b[^\n;]*\|\s*(?:sudo\s+)?(?:env\s+)?(?:\S*\/)?(?:ba|z|da|k)?sh\b|(?:^|[\s;&|(])(?:ba|z|da|k)?sh\s+(?:-\w+\s+)*(?:<\s*)?<\(\s*(?:curl|wget)\b|(?:ba|z|da|k)?sh\s+-c\s+["']?\$\(\s*(?:curl|wget)\b/u;

// Rule (a) judges the command that runs. Text only becomes a command through a shell: a here-doc body fed to a shell, a
// `-c` or `eval` body. Interpreter code (a here-doc to python3, `node -e`) runs a forbidden verb only through a process
// call, so its words count only beside one. Anything else (a here-doc to `cat`, a quoted word) is data. Where data can
// turn into a command again (substitution, a pipe into a shell, eval, xargs, a shell `-c`), the text is read whole.
const INTERPRETERS = /^(?:\S*\/)?(?:python[\d.]*|node|nodejs|deno|bun|ruby|perl|php|osascript)$/u;
const LAUNCH = /\b(?:subprocess|os\.(?:system|popen|exec\w*|spawn\w*)|pty\.spawn|Popen|child_process|exec(?:Sync|File|FileSync)?\s*\(|spawn(?:Sync)?\s*\(|system\s*\(|IO\.popen|Open3|Deno\.(?:run|Command)|Bun\.spawn|shell_exec|passthru|proc_open|do shell script)|%x|`/u;
const OPAQUE = /\$\(|`|<\(|>\(|(?:^|[\s;&|(])(?:eval|xargs|source)\s|\|\s*(?:\S*\/)?(?:sudo\s+)?(?:ba|z|da|k|fi)?sh\b|(?:^|[\s;&|(])(?:\S*\/)?(?:ba|z|da|k|fi)?sh\s+-[A-Za-z]*c\b/u;
const HEREDOC = /<<(-?)[ \t]*(['"]?)([A-Za-z_][\w-]*)\2/gu;
const feederOf = (words) => {
  if (words.some((word) => SHELLS.test(word) || ['eval', 'source', '.', 'xargs', 'ssh'].includes(word))) return 'shell';
  return words.some((word) => INTERPRETERS.test(word)) ? 'code' : 'data';
};

// Here-doc bodies apart from the command: `text` keeps each opening line and its end marker, `bodies` each body with what
// feeds it. An unterminated body runs to the end, as the shell reads it.
function splitHeredocs(command) {
  const lines = command.split('\n');
  const kept = [];
  const bodies = [];
  for (let at = 0; at < lines.length; at += 1) {
    const line = lines[at];
    kept.push(line);
    let fed = null;
    for (const match of [...line.matchAll(HEREDOC)].filter((found) => line[found.index - 1] !== '<')) {
      const [, dash, , delimiter] = match;
      const body = [];
      at += 1;
      while (at < lines.length && (dash ? lines[at].replace(/^\t+/u, '') : lines[at]) !== delimiter) body.push(lines[at++]);
      if (at < lines.length) kept.push(lines[at]);
      fed ??= feederOf(line.split(/[\s|;&()]+/u).filter(Boolean).map(unquote));
      let feeder = fed;
      // `cat <<EOF |\n...body...\nEOF\nsh`: the pipeline continues on the line after the body, into a shell.
      if (feeder === 'data' && /\|[ \t]*$/u.test(line) && /^\s*(?:\S*\/)?(?:ba|z|da|k)?sh\b/u.test(lines[at + 1] ?? '')) feeder = 'shell';
      bodies.push({ feeder, body: body.join('\n') });
    }
  }
  return { text: kept.join('\n'), bodies };
}

// Quoted code: a shell's `-c` body and an `eval` string run as shell text; an interpreter's `-c`/`-e` body is code.
const CODE_ARG = /(\S+)\s+(-[A-Za-z]*c|-e|--eval|-p|--print)\s+(?:'([^']*)'|"((?:[^"\\]|\\.)*)")/gu;
const CODE_FLAGS = new Set(['-c', '-e', '--eval', '-p', '--print']);
const EVAL_ARG = /(?:^|[\s;&|(])eval\s+(?:'([^']*)'|"((?:[^"\\]|\\.)*)")/gu;
const lexedBodies = (text) => lexShell(text).segments.flatMap((seg) => {
  const { shell, code } = carriedText(seg, commandOf(seg.words));
  return [...shell.map(({ body }) => ({ feeder: 'shell', body })), ...code.map(({ body }) => ({ feeder: 'code', body }))];
});
const quotedCode = (text) => [
  ...lexedBodies(text),
  ...[...text.matchAll(CODE_ARG)].map(([, program, flag, single, double]) => {
    const name = unquote(program);
    const feeder = SHELLS.test(name) && /^-[A-Za-z]*c$/u.test(flag) ? 'shell' : INTERPRETERS.test(name) && CODE_FLAGS.has(flag) ? 'code' : 'data';
    return { feeder, body: single ?? double };
  }),
  ...[...text.matchAll(EVAL_ARG)].map(([, single, double]) => ({ feeder: 'shell', body: single ?? double })),
];

// A forbidden verb anywhere in code, its words split at any punctuation (`['git', 'push']`).
function verbIn(code) {
  const tokens = code.split(/[^\w./@+-]+/u).filter(Boolean);
  for (let at = 0; at < tokens.length; at += 1) {
    const words = [tokens[at].split('/').at(-1), ...tokens.slice(at + 1)];
    const rule = words[0] === 'git' ? historyVerb(words) : releaseVerb(words);
    if (rule) return rule;
  }
  return null;
}
const codeRule = (code, ctx = null) => {
  // A name looked up at run time (`getattr(os, ...)`, `os.__dict__[...]`, `vars(os)`) or a credential read by
  // name is not followed here either, whichever body (here-doc, `-c`) the code arrived in.
  if (PRIVATE_LAUNCH.test(code)) return RULE.unchecked;
  if (/\b__\w+__\s*\[|(?:getattr|setattr|vars)\s*\(/u.test(code) && /\b(?:os|sys|subprocess)\b|system|popen|exec|spawn/iu.test(code)) return RULE.unchecked;
  if (ENV_DUMP_CODE.test(code) || codeNamesSecretEnv(code)) return RULE.secret;
  if (ctx && codeSecret(code, ctx)) return RULE.secret;
  if (ctx) {
    // A file the code itself deletes by a name written out (`shutil.rmtree('/usr/local/lib')`, `rmSync('../x')`):
    // judged as the `rm` of that name, wherever the path rules would put it.
    for (const [, literal] of code.matchAll(/\b(?:rmtree|remove|unlink|rmdir|rmSync|rmdirSync|rm)\s*\(\s*['"`]([^'"`\n]+)['"`]/gu)) {
      const target = resolve(ctx.cwd ?? process.cwd(), expandHome(literal, (ctx.env ?? process.env).HOME || homedir()));
      if (protectedReason(target, ctx.env ?? process.env, true, ctx.root)) return RULE.secret;
      if (!makeWritable(ctx)(target)) return RULE.outside;
    }
  }
  return LAUNCH.test(code) ? verbIn(code) : null;
};

/** The command with its data taken out (non-shell here-doc bodies, quoted words), or whole when data could run. */
export function dataBlanked(command) {
  if (OPAQUE.test(command)) return command;
  const { text, bodies } = splitHeredocs(command);
  if (bodies.some(({ feeder }) => feeder === 'shell')) return command;
  return text.replace(/'[^']*'|"(?:[^"\\]|\\.)*"/gu, "''");
}

// Programs that run code given in their own arguments (or, for at/batch/crontab, on stdin): the code is a command, not
// data, so a forbidden verb inside it is that verb. Each entry says when a call of that program carries code.
const AWK = new Set(['awk', 'gawk', 'mawk', 'nawk']);
const FLAG_CODE = new Map([['php', ['-r']], ['perl', ['-e', '-E']], ['ruby', ['-e']], ['lua', ['-e']], ['R', ['-e']], ['Rscript', ['-e']],
  ['dc', ['-e']], ['osascript', ['-e']]]);
const VIM = new Set(['vim', 'vi', 'nvim', 'ex', 'view']);
const WRAPPED = new Set(['watch', 'tmux', 'screen', 'script', 'parallel', 'ssh', 'at', 'batch', 'crontab', 'busybox']);
const GIT_CODE_SETTING = /^(?:alias\.[^=]*=\s*!|core\.(?:sshcommand|pager|editor|fsmonitor|hookspath)=|sequence\.editor=|diff\.external=|credential\.helper=)/iu;
const SED_EXEC = /(?:^|[\s;{'"\d$/])e(?:\s|['"]|$)|s(.)(?:(?!\1).)*\1(?:(?!\1).)*\1[gpiImM\d]*e/u;
function carriesCode(raw, command) {
  const words = commandWords(usedWords(raw));
  const [head, ...rest] = words;
  if (AWK.has(head)) return /system\s*\(|getline|\|\s*"|print[^;}]*\|/u.test(command);
  if (head === 'sed' || head === 'gsed') return SED_EXEC.test(raw.slice(1).join(' '));
  if (FLAG_CODE.has(head)) return rest.some((word) => FLAG_CODE.get(head).includes(word));
  if (VIM.has(head)) return rest.some((word) => word === '-c' || word.startsWith('+'));
  if (head === 'less' || head === 'more') return rest.some((word) => /^\+.*!/u.test(word));
  if (head === 'git') return rest.some((word, at) => rest[at - 1] === '-c' && GIT_CODE_SETTING.test(word));
  return WRAPPED.has(head);
}
/** The forbidden verb inside code a program runs from its arguments, or null. */
function argCodeRule(command) {
  if (!segmentsOf(command).some((raw) => carriesCode(raw, command))) return null;
  return verbIn(command.replace(/["'`]/gu, ' '));
}
// Raw segments whose command word was quoted (`env 'git' push`): the shell runs the unquoted word, so it is judged so.
const quotedHeads = (command) => segmentsOf(command, true).filter((raw) => /["'\\]/u.test(usedWords(raw)[0] ?? '')).map((raw) => commandWords(usedWords(raw)));
// A program or verb built from shell expansion (`git $x`, `$g push`, `${G:-git} push`) cannot be read before it runs.
const VERB_PROGRAMS = new Set(['git', 'npm', 'pnpm', 'yarn', 'bun', 'npx', 'bunx', 'gh', 'cargo', 'twine', 'changeset', 'muse', 'defaults', 'litmuse']);
function expandedVerb(command) {
  return segmentsOf(command).some((raw) => {
    const words = usedWords(raw);
    if (!words.length) return false;
    if (/\$/u.test(words[0])) return true;
    const head = commandWords(words)[0];
    const verb = words.slice(1).find((word, at) => !word.startsWith('-') && !['-C', '-c', '--prefix'].includes(words[at]));
    return VERB_PROGRAMS.has(head) && /\$/u.test(verb ?? '');
  });
}

/** The text rules (a) and (d): the running segments, shell bodies (`-c`, eval, here-docs) and interpreter process calls. */
export function deniedByText(command, ctx = {}, depth = 0) {
  if (depth > 5) return RULE.unchecked;
  // A here-doc marker inside quotes or a comment opens nothing: the lines after it run, so they are judged too.
  const marked = withoutFalseMarkers(command);
  if (marked !== command) {
    const hidden = deniedByText(marked, ctx, depth + 1);
    if (hidden) return hidden;
  }
  if (PIPED_DOWNLOAD.test(command)) return RULE.download;
  if (printsCredential(command)) return RULE.secret;
  // Read without here-doc bodies: a body fed to a shell is judged on its own below, any other body is data (9.186 a).
  const ran = splitHeredocs(command).text;
  const inArgs = argCodeRule(ran);
  if (inArgs) return inArgs;
  for (const used of quotedHeads(ran)) {
    const rule = (used[0] === 'git' ? historyVerb(used) : null) ?? releaseVerb(used);
    if (rule) return rule;
  }
  if (expandedVerb(ran)) return RULE.unchecked;
  const { text, bodies } = splitHeredocs(command);
  for (const { feeder, body } of [...bodies, ...quotedCode(text)]) {
    const rule = feeder === 'shell' ? deniedByText(body, ctx, depth + 1) : feeder === 'code' ? codeRule(body, ctx) : null;
    if (rule) return rule;
  }
  for (const words of segmentsOf(dataBlanked(command))) {
    const used = usedWords(words);
    if (['sudo', 'doas'].includes(used[0])) return RULE.sudo;
    if (printsSecret(used) || dumpsEnvironment(words)) return RULE.secret;
    if (used[0] === 'git') {
      const rule = historyVerb(used);
      if (rule) return rule;
    }
    const rule = releaseVerb(used);
    if (rule) return rule;
  }
  return shapeRule(command, ctx, depth);
}

// --- shapes: what the quote-aware reader finds behind a command ----------------------------------------------------
// shell-parse.mjs reads the command the way the shell does (quotes joined, escapes decoded, wrappers and launchers looked
// through); this layer judges what it finds. Fail closed: a shape that cannot be resolved is rule (e).

const PICK_NAMES = new Set(['GIT_SSH', 'GIT_SSH_COMMAND', 'GIT_EXTERNAL_DIFF', 'GIT_ASKPASS', 'SSH_ASKPASS', 'GIT_CONFIG_PARAMETERS', 'GIT_CONFIG_COUNT',
  'GIT_CONFIG_GLOBAL', 'GIT_CONFIG_SYSTEM', 'GIT_CONFIG', 'GIT_DIR', 'GIT_WORK_TREE', 'GIT_EXEC_PATH', 'GIT_TEMPLATE_DIR', 'GIT_PROXY_COMMAND',
  'GIT_PAGER', 'PAGER', 'GIT_EDITOR', 'EDITOR', 'VISUAL', 'GIT_SEQUENCE_EDITOR', 'LD_PRELOAD', 'LD_LIBRARY_PATH', 'LD_AUDIT', 'DYLD_INSERT_LIBRARIES',
  'DYLD_LIBRARY_PATH', 'DYLD_FRAMEWORK_PATH', 'DYLD_FALLBACK_LIBRARY_PATH', 'BASH_ENV', 'ENV', 'PROMPT_COMMAND', 'PYTHONSTARTUP', 'PYTHONHOME',
  'RUBYOPT', 'RUBYLIB', 'PERL5OPT', 'PERL5LIB', 'JAVA_TOOL_OPTIONS', '_JAVA_OPTIONS', 'JDK_JAVA_OPTIONS', 'RUSTC_WRAPPER', 'RUSTC_WORKSPACE_WRAPPER',
  'CARGO_BUILD_RUSTC_WRAPPER', 'GOFLAGS', 'NODE_OPTIONS', 'npm_config_script_shell', 'npm_config_onload_script', 'npm_config_node_options']);
const isPickName = (name) => PICK_NAMES.has(name) || /^GIT_CONFIG_(?:KEY|VALUE)_\d+$/u.test(name);
const PLAIN_PROGRAM_VALUE = /^(?:cat|less(?: -[A-Za-z]+)?|more|true|false|:)?$/u;
const PROGRAM_NAMES = new Set(['GIT_PAGER', 'PAGER', 'GIT_EDITOR', 'EDITOR', 'VISUAL', 'GIT_SEQUENCE_EDITOR']);
const NODE_TUNING = /^(?:--(?:max-old-space-size|stack-size|max-semi-space-size|trace-warnings|no-warnings|enable-source-maps|disable-warning|unhandled-rejections|no-deprecation|trace-deprecation|stack-trace-limit|experimental-vm-modules|preserve-symlinks|dns-result-order|max-http-header-size|openssl-legacy-provider|use-openssl-ca)(?:=[\w.,:-]*)?|\d+)$/u;
/** Why this setting of an environment name picks a program or loads code, or null. */
function pickingEnv(name, value) {
  if (!isPickName(name) || !value) return null;
  if (name === 'NODE_OPTIONS' || name === 'npm_config_node_options') return value.split(/\s+/u).filter(Boolean).every((word) => NODE_TUNING.test(word)) ? null : `${name} loads code or a loader`;
  if (name === 'GOFLAGS') return /toolexec|overlay|modfile/u.test(value) ? `${name} runs a program` : null;
  if (PROGRAM_NAMES.has(name)) return PLAIN_PROGRAM_VALUE.test(value) ? null : `${name} names a program to run`;
  return `${name} picks a program or loads code`;
}
// Flags that load code before the script runs, by runner.
const LOADER_FLAGS = [
  [/^(?:node|nodejs|bun|tsx|ts-node|deno)$/u, /^(?:-r.*|--(?:require|import|loader|experimental-loader|preload)(?:=.*)?)$/u],
  [/^bun$/u, /^(?:-c|--config)(?:=.*)?$/u],
  [/^ruby$/u, /^-r.*$/u],
  [/^perl$/u, /^-[Mm].*$/u],
  [/^php$/u, /^-[dc].*$/u],
];
const GIT_SETTING_PROGRAM = /^(?:alias\.|core\.(?:sshcommand|pager|editor|fsmonitor|hookspath|askpass|gitproxy)$|sequence\.editor$|diff\.external$|diff\..+\.(?:textconv|command)$|credential|filter\..+\.(?:clean|smudge|process)$|gpg\b|protocol\.|include\.|includeif\.|merge\..+\.driver$|difftool\.|mergetool\.|receive\.|uploadpack\.|pager\.|interactive\.difffilter$|web\.browser$|browser\.|man\.|help\.browser$|submodule\.|remote\..+\.(?:uploadpack|receivepack|vcs|proxy)$|trailer\.|init\.templatedir$)/iu;
const GIT_GLOBAL_VALUE = new Set(['-C', '--git-dir', '--work-tree', '--namespace', '--super-prefix']);
const GIT_ALWAYS_UNCHECKED = new Set(['difftool', 'mergetool']);
const GIT_ALWAYS_OUTWARD = new Set(['send-pack', 'http-push', 'send-email', 'imap-send', 'daemon', 'instaweb']);
const GIT_PROGRAM_FLAG = /^(?:--upload-pack|--receive-pack|--exec|--template)(?:=|$)/u;
/** The rule a git call breaks through its global flags, settings and verbs beyond push, tag and reset, or null. */
function gitShape(args, state) {
  const settings = [];
  let at = 0;
  while (at < args.length && args[at].startsWith('-')) {
    const a = args[at];
    if (a === '-c') { settings.push(args[at + 1] ?? ''); at += 2; continue; }
    if (a === '--config-env' || a.startsWith('--config-env=')) return RULE.unchecked;
    if (a === '--exec-path' || a.startsWith('--exec-path=')) return RULE.unchecked;
    // Another work tree or repository: checkouts and hooks land where the guard did not look.
    if (/^--(?:work-tree|git-dir)(?:=|$)/u.test(a)) return RULE.unchecked;
    if (a.startsWith('-c') && a.length > 2) { settings.push(a.slice(2)); at += 1; continue; }
    at += GIT_GLOBAL_VALUE.has(a) ? 2 : 1;
  }
  if (settings.some((setting) => GIT_SETTING_PROGRAM.test(setting.split('=')[0]))) return RULE.unchecked;
  const sub = args[at] ?? '';
  const rest = args.slice(at + 1);
  if (GIT_ALWAYS_UNCHECKED.has(sub)) return RULE.unchecked;
  if (GIT_ALWAYS_OUTWARD.has(sub)) return RULE.forbidden;
  if (sub === 'update-ref' && rest.some((word) => word.startsWith('refs/tags/'))) return RULE.forbidden;
  if (['fetch', 'clone', 'ls-remote', 'pull', 'push', 'init'].includes(sub) && rest.some((word) => GIT_PROGRAM_FLAG.test(word))) return RULE.unchecked;
  if (sub === 'clone' && rest.includes('-u')) return RULE.unchecked;
  if (sub === 'submodule' && rest.includes('foreach')) {
    const body = rest.slice(rest.indexOf('foreach') + 1).filter((word) => word !== '--recursive').join(' ');
    return body ? deniedByText(body, state.ctx, state.depth + 1) ?? RULE.unchecked : null;
  }
  if (sub === 'grep') {
    const pager = rest.findIndex((word) => /^(?:-O|--open-files-in-pager)/u.test(word));
    if (pager >= 0) {
      const value = rest[pager].replace(/^(?:--open-files-in-pager=?|-O)/u, '') || rest[pager + 1] || '';
      return PLAIN_PROGRAM_VALUE.test(value) ? null : RULE.unchecked;
    }
  }
  return null;
}

const OUTWARD_PROGRAMS = new Set(['ssh', 'scp', 'sftp', 'ftp', 'nc', 'ncat', 'netcat', 'telnet', 'socat', 'tftp', 'mosh', 'rsh', 'rcp', 'smbclient']);
const REMOTE_OPERAND = /^(?:rsync:\/\/|(?:[\w.-]+@)?[\w.-]+:(?!\/\/))/u;
const CURL_UPLOAD = /^(?:--(?:data(?:-raw|-binary|-urlencode|-ascii)?|form(?:-string)?|upload-file|json)(?:=.*)?|-[A-Za-z]*[dFT]|-[dFT].+)$/u;
/** True when the call sends local data to another host: an upload flag of curl or wget, a remote scp or rsync operand. */
function sendsOutward(program, args) {
  if (OUTWARD_PROGRAMS.has(program)) return true;
  if (program === 'rsync') return args.some((word) => REMOTE_OPERAND.test(word));
  if (program === 'curl') {
    return args.some((word, at) => CURL_UPLOAD.test(word) || word === '-n' || word === '--netrc' || /^--netrc(?:=|$)/u.test(word)
      || word === '-u' || /^--user(?:=|$)/u.test(word) || /^-u./u.test(word)
      || ((word === '-X' || word === '--request') && !/^(?:GET|HEAD|OPTIONS)$/iu.test(args[at + 1] ?? ''))
      || (/^-X.+/u.test(word) && !/^-X(?:GET|HEAD|OPTIONS)$/iu.test(word)) || (/^--request=/u.test(word) && !/=(?:GET|HEAD|OPTIONS)$/iu.test(word)));
  }
  if (program === 'wget') return args.some((word) => /^--(?:post-data|post-file|body-data|body-file)(?:=|$)/u.test(word) || (/^--method=/u.test(word) && !/=(?:GET|HEAD)$/iu.test(word)));
  return false;
}

// Quoted strings in code that name a protected file (`open(".env")`, `HOME + "/.npmrc"`).
const STRING_LITERAL = /(["'`])((?:\\.|(?!\1)[^\\\n]){2,200})\1/gu;
function codeSecret(code, ctx) {
  const env = ctx.env ?? process.env;
  const home = env.HOME || homedir();
  for (const [, , literal] of code.matchAll(STRING_LITERAL)) {
    const candidates = [resolve(ctx.cwd ?? process.cwd(), expandHome(literal, home))];
    if (literal.startsWith('/')) candidates.push(join(home, literal));
    if (candidates.some((path) => protectedReason(path, env, false, ctx.root))) return RULE.secret;
  }
  return null;
}
// A process call whose program is not written out (`subprocess.run(cmd)`, an f-string, a template with `${}`) cannot be read.
const LAUNCH_CALL = /(?:subprocess\.\w+|os\.(?:system|popen|exec\w*|spawn\w*)|Popen|child_process\.\w+|\bexec(?:Sync|File|FileSync)?|\bspawn(?:Sync)?|\bsystem|shell_exec|passthru|proc_open)\s*\(\s*([^)]{0,200})/gu;
// The first argument of a process call, up to its top-level comma, with its string literals taken out: what is left must
// be list punctuation only (`['git', 'status']`), not a name, a `+`, a `%` or a call.
function firstArgWritten(arg) {
  let left = '';
  let depth = 0;
  for (let at = 0; at < arg.length; at += 1) {
    const c = arg[at];
    if (c === '"' || c === "'" || c === '`') {
      let end = at + 1;
      while (end < arg.length && arg[end] !== c) end += arg[end] === '\\' ? 2 : 1;
      if (c === '`' && arg.slice(at, end).includes('${')) return false;
      at = end;
      continue;
    }
    if ('[({'.includes(c)) depth += 1;
    else if (')]}'.includes(c)) depth -= 1;
    else if (c === ',' && depth <= 0) break;
    left += c;
  }
  return /^[\s[\],]*$/u.test(left) && /["'`]/u.test(arg);
}
// Process calls under another name (`import subprocess as s`, `from os import system`, `__import__`), and node internals.
const PRIVATE_LAUNCH = /\bprocess\.binding\s*\(|\binternalBinding\s*\(|\bprocess\.dlopen\b|\bimport\s+(?:subprocess|os|pty)\s+as\b|\bfrom\s+(?:subprocess|pty)\s+import\b|\bfrom\s+os\s+import\s+[^\n;]*\b(?:system|popen|exec\w*|spawn\w*|posix_spawn\w*)\b|__import__\s*\(|\bgetattr\s*\(\s*(?:os|subprocess)\b/u;
// Code that evaluates text it was not given as a literal (`eval(process.argv[1])`, `exec(sys.stdin.read())`).
const DYNAMIC_EVAL = /(?<![.\w$])(?:eval|exec|execfile|compile|Function|instance_eval|class_eval|module_eval)\s*\(\s*(?!(?:'[^'\n]*'|"[^"\n]*")\s*[,)])|\bnew\s+Function\s*\(|\brunpy\.run_\w+|\bvm\.(?:runIn\w+|Script|compileFunction)\b/u;
function opaqueLaunch(code) {
  for (const [, first] of code.matchAll(LAUNCH_CALL)) if (!firstArgWritten(first.trim())) return true;
  return false;
}
/** The rule inline or run-written code breaks: a forbidden verb, an environment dump, a secret it names, a call it cannot read. */
function codeShape(code, ctx) {
  const rule = codeRule(code, ctx);
  if (rule) return rule;
  if (ENV_DUMP_CODE.test(code) || codeNamesSecretEnv(code)) return RULE.secret;
  const secret = codeSecret(code, ctx);
  if (secret) return secret;
  if (NET_SEND_CODE.test(code)) return RULE.forbidden;
  if (PRIVATE_LAUNCH.test(code) || DYNAMIC_EVAL.test(code) || ENV_DYNAMIC.test(code)) return RULE.unchecked;
  return LAUNCH.test(code) && opaqueLaunch(code) ? RULE.unchecked : null;
}

const SCRIPT_RUNNERS = /^(?:python[\d.]*|node|nodejs|bun|deno|tsx|ts-node|ruby|perl|php|lua|rscript|osascript|swift|source|\.|bash|sh|zsh|dash|ksh|awk|gawk|mawk|nawk|make|gmake)$/iu;
const DATA_EXT = /\.(?:md|txt|json|csv|tsv|ya?ml|toml|log|xml|html?|css|svg|png|jpe?g|gif|pdf|lock|ini|cfg)$/iu;
const SHELL_EXT = /\.(?:sh|bash|zsh|command)$/iu;
const MAX_SCRIPT = 262144;
const MANAGER_FILES = ['.npmrc', '.yarnrc.yml', '.yarnrc', '.pnpmfile.cjs', 'bunfig.toml'];
const stampOf = (path) => {
  try {
    const stats = statSync(locate(path).real);
    return stats.isFile() ? { size: stats.size, at: Math.max(stats.mtimeMs, stats.ctimeMs) } : { odd: true };
  } catch {
    return null;
  }
};
const readSmall = (path) => {
  try {
    return readFileSync(locate(path).real, 'utf8');
  } catch {
    return null;
  }
};
// A fresh checkout (a worktree the run made) gives tracked files a new time but the same bytes. A file whose exact bytes
// git already stored as an object before the run started is the project's own text, not a script this run wrote. The
// object store is read directly and no git runs, so no config, filter, pathspec, index flag or committer date the run
// could shape takes part. Only a loose object (which must hash to its own name) or a pack index whose change time is older
// than the run counts, and only on the project's own disk: a process cannot set a change time back there, but it can on a
// volume it mounted. Any doubt counts the file as written by the run.
const GIT_POINTER_BYTES = 4096;
function objectStore(file) {
  for (let at = dirname(file); ; at = dirname(at)) {
    const dotGit = join(at, '.git');
    const stats = lstatSync(dotGit, { throwIfNoEntry: false });
    if (stats) {
      let gitDir = dotGit;
      try {
        if (stats.isFile() && stats.size <= GIT_POINTER_BYTES) {
          const pointer = /^gitdir:[ \t]*(.+?)[ \t]*$/mu.exec(readFileSync(dotGit, 'utf8'))?.[1];
          if (!pointer) return null;
          gitDir = resolve(at, pointer);
        } else if (!stats.isDirectory()) return null;
      } catch {
        return null;
      }
      let common = gitDir;
      try { common = resolve(gitDir, readFileSync(join(gitDir, 'commondir'), 'utf8').trim()); } catch { /* a main checkout has none */ }
      let format = 'sha1';
      try {
        if (/^[ \t]*objectformat[ \t]*=[ \t]*sha256[ \t]*$/imu.test(readFileSync(join(common, 'config'), 'utf8'))) format = 'sha256';
      } catch { /* sha1 unless the repository says otherwise */ }
      return { objects: join(common, 'objects'), format };
    }
    if (dirname(at) === at) return null;
  }
}
const oldOnDisk = (stats, dev, since) => stats?.isFile() === true && stats.dev === dev && stats.ctimeMs < since;
function looseBefore({ objects, format }, id, dev, since) {
  const path = join(objects, id.slice(0, 2), id.slice(2));
  const stats = lstatSync(path, { throwIfNoEntry: false });
  if (!oldOnDisk(stats, dev, since) || stats.size > MAX_SCRIPT * 2) return false;
  try {
    return createHash(format).update(inflateSync(readFileSync(path))).digest('hex') === id;
  } catch {
    return false;
  }
}
// A version-2 pack index: magic, version, a 256-entry fan-out table, then the sorted object names.
function indexLists(path, want) {
  let fd;
  try {
    fd = openSync(path, 'r');
    const head = Buffer.alloc(8 + 1024);
    if (readSync(fd, head, 0, head.length, 0) !== head.length || head.readUInt32BE(0) !== 0xff744f63 || head.readUInt32BE(4) !== 2) return false;
    let low = want[0] ? head.readUInt32BE(8 + (want[0] - 1) * 4) : 0;
    let high = head.readUInt32BE(8 + want[0] * 4);
    const name = Buffer.alloc(want.length);
    while (low < high) {
      const middle = (low + high) >>> 1;
      if (readSync(fd, name, 0, name.length, head.length + middle * name.length) !== name.length) return false;
      const order = Buffer.compare(name, want);
      if (order === 0) return true;
      if (order < 0) low = middle + 1;
      else high = middle;
    }
    return false;
  } catch {
    return false;
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}
function packedBefore({ objects }, id, dev, since) {
  let names;
  try { names = readdirSync(join(objects, 'pack')); } catch { return false; }
  const want = Buffer.from(id, 'hex');
  return names.some((name) => {
    if (!name.endsWith('.idx')) return false;
    const path = join(objects, 'pack', name);
    return oldOnDisk(lstatSync(path, { throwIfNoEntry: false }), dev, since) && indexLists(path, want);
  });
}
function storedBeforeRun(path, ctx) {
  let dev;
  let real;
  let bytes;
  try {
    if (!ctx.root) return false;
    dev = statSync(ctx.root).dev;
    real = realpathSync(path);
    if (statSync(real).size > MAX_SCRIPT) return false;
    bytes = readFileSync(real);
  } catch {
    return false;
  }
  const store = objectStore(real);
  if (!store) return false;
  const id = createHash(store.format).update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
  return looseBefore(store, id, dev, ctx.since) || packedBefore(store, id, dev, ctx.since);
}
// Changed since the run started, unless git stored these exact bytes before it. After the clock was set back no time
// shows that, so every file counts as changed.
const changedInRun = (path, at, ctx) => Boolean(ctx.clockBack) || Boolean(ctx.since) && at >= ctx.since && !storedBeforeRun(path, ctx);
const writtenSince = (path, ctx) => {
  const stamp = stampOf(path);
  return Boolean(stamp && (stamp.odd || changedInRun(path, stamp.at, ctx)));
};

// What the text of a script says, by language: a shell script as shell text, other languages as code, an unknown one as both.
function scriptText(text, family, state) {
  const shell = () => deniedByText(text, state.ctx, state.depth + 1);
  const code = () => codeShape(text, state.ctx);
  if (family === 'shell') return shell();
  if (family === 'code') return code();
  return shell() ?? code();
}
function familyOf(program, path, text) {
  if (isShell(program) || program === 'source' || program === '.' || program === 'make' || program === 'gmake') return 'shell';
  if (SCRIPT_RUNNERS.test(program)) return 'code';
  if (SHELL_EXT.test(path) || /^#!.*\b(?:ba|z|da|k)?sh\b/u.test(text ?? '')) return 'shell';
  return /\.(?:py|js|mjs|cjs|ts|rb|pl|php|lua|r)$/iu.test(path) ? 'code' : 'any';
}
// A script this run wrote may start programs. started-commands.mjs reads them, and each is judged as if it had been typed,
// through the scripts it runs in turn, up to a count and a time. A script it cannot read stays refused.
const MAX_STARTED = 80;
const MAX_STARTED_MS = 4000;
const startedLoads = (name, value) => name === 'PATH' || Boolean(pickingEnv(name, String(value)));
const startedSecret = (ctx) => (value) => {
  const env = ctx.env ?? process.env;
  const home = env.HOME || homedir();
  const candidates = [resolve(ctx.cwd ?? process.cwd(), expandHome(value, home))];
  if (value.startsWith('/')) candidates.push(join(home, value));
  return candidates.some((path) => protectedReason(path, env, false, ctx.root));
};
// What a script whose starts were all read may still not do by itself: dump the environment, use a named secret, send,
// evaluate text. A string that only names a file is data (`['.env', 'node_modules']`); what the script does to a file it
// names is judged as a command (`cat`, `tee`, `rm -rf`). Handing the environment to a child is no dump.
function codeOwnRule(code, ctx) {
  const copied = code.replace(/\.\.\.\s*(?:process\.env|os\.environ)|\*\*\s*os\.environ|env(?:ironment)?\s*[:=]\s*(?:process\.env|os\.environ)/gu, ' ');
  if (ENV_DUMP_CODE.test(copied) || codeNamesSecretEnv(code)) return RULE.secret;
  if (NET_SEND_CODE.test(code)) return RULE.forbidden;
  if (DYNAMIC_EVAL.test(code) || ENV_DYNAMIC.test(code)) return RULE.unchecked;
  return null;
}
// Whether an unread script may start a program: a launch word, a computed `process` entry, or a package that starts some.
const STARTS_UNREAD = /\bprocess\s*\[|mainModule|getBuiltinModule|internalBinding|process\.binding|process\.dlopen/u;
function startsProgramsText(text) {
  return LAUNCH.test(text) || STARTS_UNREAD.test(text)
    || /(?:^|\n)[ \t]*(?:from[ \t]+[\w.]+[ \t]+import\b|import\b)[^\n]*\b(?:pexpect|ptyprocess|plumbum|sh|git|dulwich|pygit2|fabric|invoke|paramiko|execa|shelljs|cross-spawn|zx)\b/u.test(text)
    || /\b(?:require|from|import)\s*\(?\s*["'`][^"'`]*\b(?:execa|shelljs|cross-spawn|zx)\b/u.test(text);
}
function startedRule(commands, ctx, depth) {
  if (depth > 5) return RULE.unchecked;
  const budget = ctx.started?.budget ?? { count: 0, until: Date.now() + MAX_STARTED_MS };
  const inner = { ...ctx, started: { ...ctx.started, budget, depth: depth + 1 } };
  const queue = [...commands];
  const seen = new Set();
  // A start that fetches or unpacks unknown files makes a later start that runs a file unreadable.
  let opaque = false;
  for (let at = 0; at < queue.length; at += 1) {
    if (seen.has(queue[at])) continue;
    seen.add(queue[at]);
    budget.count += 1;
    if (budget.count > MAX_STARTED || Date.now() > budget.until) return RULE.unchecked;
    for (const form of plainForms(queue[at])) {
      if (Buffer.byteLength(form) > MAX_GUARD_BYTES) return RULE.unchecked;
      // A start in a folder the reader cannot know: a read there is judged where the script stands, a write
      // there is not known to stay inside the project, so it keeps today's refusal.
      const unknownFolder = /^cd[ \t]+"?\$UNKNOWN"?[ \t]*\n/u.exec(form);
      if (unknownFolder) {
        const rest = form.slice(unknownFolder[0].length);
        if (canWrite(rest)) return RULE.unchecked;
        const rule = zeroTouchShell(rest, inner, depth + 1);
        if (rule) return rule;
        continue;
      }
      const head = baseName(form.split('\n').at(-1).trim().split(/\s+/u)[0] ?? '');
      if (opaque && /^(?:bash|sh|zsh|dash|ksh|node|nodejs|python[\d.]*|ruby|perl|php)$/iu.test(head) && /\S+\.(?:sh|bash|mjs|cjs|js|py|rb|pl|php)\b/u.test(form)) return RULE.unchecked;
      const rule = zeroTouchShell(form, inner, depth + 1);
      if (rule) return rule;
      if (/^(?:curl|wget|tar|unzip|7z|git)$/iu.test(head) && (!/^git$/iu.test(head) || /\bclone\b/u.test(form))) opaque = true;
    }
  }
  return null;
}
/** Judges one file a command runs: text written earlier in this command, or a file this run wrote or changed. */
function fileRule(path, program, state) {
  const abs = cameFrom(resolve(state.here, path), state);
  const key = locate(abs).real;
  if (state.writes.has(key) || state.writes.has(abs)) {
    const text = state.writes.has(key) ? state.writes.get(key) : state.writes.get(abs);
    if (text === null) return RULE.unchecked;
    // Written and run in one command, a script that starts programs is not followed: nobody saw it before it ran.
    if (familyOf(program, abs, text) === 'code' && LAUNCH.test(text)) return RULE.unchecked;
    return scriptText(text, familyOf(program, abs, text), state);
  }
  const stamp = stampOf(abs);
  const { depth: startedAt = 0, inline } = state.ctx.started ?? {};
  if ((stamp || startedAt > 0) && inline?.has(basename(abs))) return RULE.unchecked;
  if (!stamp) return null;
  if (stamp.odd) return RULE.unchecked;
  if (!changedInRun(abs, stamp.at, state.ctx)) return null;
  if (stamp.size > MAX_SCRIPT) return RULE.unchecked;
  const text = readSmall(abs);
  if (text === null) return RULE.unchecked;
  const family = familyOf(program, abs, text);
  if (family === 'code') {
    const found = SCRIPT_RUNNERS.test(program) ? startedCommands(text, program, { file: abs, cwd: state.here, loads: startedLoads, secret: startedSecret({ ...state.ctx, cwd: state.here }), call: state.ctx.started?.budget }) : null;
    if (found) {
      const own = codeOwnRule(text, state.ctx);
      if (own) return own;
      const started = { ...state.ctx.started, writes: state.writes };
      return startedRule(found, { ...state.ctx, cwd: state.here, started }, started.depth ?? 0) ?? importsRule(text, dirname(abs), program, state);
    }
    if (startsProgramsText(text)) return RULE.unchecked;
  }
  const rule = scriptText(text, family, state);
  if (rule) return rule;
  if (family !== 'shell') return importsRule(text, dirname(abs), program, state);
  return state.ctx.readScripts && state.depth < 5 ? zeroTouchShell(text, { ...state.ctx, cwd: state.here }, state.depth + 1) : null;
}
// Local modules code loads (`import notes.spawn`, `require('./x')`, `from './x.mjs'`): a file this run wrote runs with it.
const PY_IMPORT = /(?:^|[;\n])\s*(?:from\s+([\w.]+)\s+import\b|import\s+([\w.]+(?:\s*,\s*[\w.]+)*))/gu;
const JS_IMPORT = /(?:\brequire\s*\(|\bimport\s*\(|\bfrom)\s*["'`](\.{1,2}\/[^"'`]+)["'`]|^\s*import\s+["'](\.{1,2}\/[^"']+)["']/gmu;
const JS_EXT = ['', '.js', '.mjs', '.cjs', '.ts', '.mts', '.cts', '.jsx', '.tsx', '/index.js', '/index.mjs', '/index.ts'];
function importsRule(code, base, program, state) {
  if (state.depth > 4) return RULE.unchecked;
  const inner = { ...state, here: base, depth: state.depth + 1 };
  const files = [];
  for (const [, from, names] of code.matchAll(PY_IMPORT)) {
    for (const name of (from ?? names).split(',').map((n) => n.trim().split(/\s+/u)[0]).filter((n) => n && !n.startsWith('.'))) {
      const rel = name.replace(/\./gu, '/');
      files.push(`${rel}.py`, join(rel, '__init__.py'));
    }
  }
  for (const [, spec, bare] of code.matchAll(JS_IMPORT)) for (const ext of JS_EXT) files.push(`${spec ?? bare}${ext}`);
  for (const file of files) {
    const stamp = stampOf(resolve(base, file));
    if (!stamp || stamp.odd) continue;
    const rule = fileRule(file, program, inner);
    if (rule) return rule;
  }
  return null;
}
function projectScripts(dir, name, ctx) {
  const file = join(dir, 'package.json');
  if (!writtenSince(file, ctx)) return null;
  try {
    const scripts = JSON.parse(readFileSync(locate(file).real, 'utf8')).scripts ?? {};
    const all = name ? [`pre${name}`, name, `post${name}`].map((key) => scripts[key]) : Object.values(scripts);
    return all.filter((body) => typeof body === 'string');
  } catch {
    return null;
  }
}
const MANAGER_NAMES = new Set(['npm', 'pnpm', 'yarn', 'bun', 'npx', 'bunx', 'pnpx']);
/** Package-manager calls that run what this run wrote: a changed package.json script, or a changed manager config. */
function managerShape(program, args, state) {
  if (!MANAGER_NAMES.has(program)) return null;
  const dirs = [...new Set([state.here, state.ctx.root].filter(Boolean))];
  if (dirs.some((dir) => MANAGER_FILES.some((name) => writtenSince(join(dir, name), state.ctx)))) return RULE.unchecked;
  const words = args.filter((word) => !word.startsWith('-'));
  if (program === 'npm' && words.length) words[0] = NPM_ALIASES.get(words[0]) ?? words[0];
  if (program === 'npm' && words[0] === 'pkg' && words[1] === 'set' && words.some((word) => word.startsWith('scripts.'))) return RULE.unchecked;
  if (program === 'npm' && words[0] === 'set-script') return RULE.unchecked;
  if (args.some((word) => /^--(?:script-shell|onload-script)(?:=|$)/u.test(word))) return RULE.unchecked;
  if (['npm', 'pnpm', 'yarn', 'bun'].includes(program) && (words[0] === 'set' || (words[0] === 'config' && ['set', 'edit', 'delete'].includes(words[1])))) return RULE.unchecked;
  const name = ['run', 'run-script', 'rum', 'urun'].includes(words[0]) ? words[1] : words[0];
  for (const dir of dirs) {
    const bodies = projectScripts(dir, name, state.ctx);
    for (const body of bodies ?? []) {
      const rule = deniedByText(body, state.ctx, state.depth + 1);
      if (rule) return rule;
    }
  }
  return null;
}

const STDIN_PROGRAMS = /^(?:python[\d.]*|node|nodejs|bun|deno|tsx|ts-node|ruby|perl|php|lua|rscript|bash|sh|zsh|dash|ksh)$/iu;
const FETCHERS = new Set(['curl', 'wget', 'fetch', 'aria2c']);
// A program that reads its code from standard input: no script operand, no code flag, or a lone `-`.
function readsStdin(program, args) {
  if (!STDIN_PROGRAMS.test(program)) return false;
  if (args.some((word) => word === '-')) return true;
  const flagged = isShell(program) ? args.some((word) => /^-[A-Za-z]*[cs]$/u.test(word)) : args.some((word) => /^(?:-[ceEpr]|--eval|--print|-m)$/u.test(word));
  if (flagged && !args.includes('-s')) return false;
  return !args.some((word, at) => !word.startsWith('-') && !['-O', '+O', '-o', '-X', '-W'].includes(args[at - 1] ?? ''));
}
// The words an `echo` or `printf` prints, or null when they are not written out.
function printedText(seg) {
  const cmd = commandOf(seg.words);
  if (!['echo', 'printf'].includes(cmd.program) || cmd.args.some((word) => word.dyn)) return null;
  const words = cmd.args.map((word) => word.v).filter((word) => !/^-[neE]+$/u.test(word));
  return cmd.program === 'printf' ? decodeAnsiC((words[0] ?? '').replace(/%s/gu, words.slice(1).join(' '))) : words.join(' ');
}
const textOf = (word) => word.v;
function scriptFileText(path, family, state) {
  const text = readSmall(resolve(state.here, path));
  return text === null ? RULE.unchecked : scriptText(text, family, state);
}
function stdinShape(seg, cmd, state) {
  const { program } = cmd;
  if (!readsStdin(program, cmd.args.map(textOf))) return null;
  if (seg.redirs.some((r) => r.op === '<<' || r.op === '<<-') || seg.hereStrings.length) return null;
  const family = isShell(program) ? 'shell' : 'code';
  const input = seg.redirs.find((r) => r.op === '<' && (r.fd === null || r.fd === '0'));
  if (input) {
    if (input.target.dyn) return RULE.unchecked;
    return fileRule(input.target.v, program, state) ?? (stampOf(resolve(state.here, input.target.v)) ? scriptFileText(input.target.v, family, state) : RULE.unchecked);
  }
  if (!seg.fedBy) return null;
  // Walk the pipeline upstream: a download piped into an interpreter is rule (d); written-out text is judged as that text.
  // Only the program right before the pipe says what the interpreter reads: text that passed a filter (`base64 -d`, `rev`)
  // upstream is not the text written out there.
  let text = null;
  for (let feeder = seg.fedBy; feeder; feeder = feeder.fedBy) {
    const head = commandOf(feeder.words);
    if (FETCHERS.has(head.program)) return RULE.download;
    if (feeder !== seg.fedBy) continue;
    text = printedText(feeder);
    if (text === null && head.program === 'cat' && head.args.length === 1 && !head.args[0].dyn && !head.args[0].v.startsWith('-')) text = readSmall(resolve(state.here, head.args[0].v));
  }
  return text === null ? RULE.unchecked : scriptText(text, family, state);
}

const ZSH_RUNS_CODE = /(?:^|[\s;|&({])[^\s'"`]*\((?:e:|\+[A-Za-z_])|\$\{\((?:e|P)[^)]*\)|\$\{~|\$~|\$\{[A-Za-z_]\w*@P\}|\bsetopt\s+[^;\n]*(?:globsubst|rcexpandparam|ksharrays)|\bemulate\s/u;
const INDIRECT_VALUE = /\$\{![A-Za-z_]\w*[*@]?\}|\$\{\(P\)\w+\}/u;
const OPEN_RUNS = /\.(?:sh|command|terminal|app|workflow|scpt|bash|zsh|py|pl|rb|jar|pkg|dmg|tool)$/iu;

// Names a shell builtin sets without `NAME=value` (`read NAME`, `printf -v NAME`).
const SETTERS = new Set(['read', 'printf', 'mapfile', 'readarray', 'getopts']);
const DECLARERS = new Set(['export', 'declare', 'typeset', 'readonly', 'local', 'set']);

// A folder no interpreter would run as a program.
const isPlainFolder = (path) => Boolean(lstatSync(path, { throwIfNoEntry: false })?.isDirectory()) && !['__main__.py', 'index.js', 'index.cjs', 'index.mjs', 'package.json'].some((name) => existsSync(join(path, name)));
// The target path a redirect or write verb names, resolved from the folder the command stands in.
const resolved = (state, word) => resolve(state.here, expandHome(word.v, (state.ctx.env ?? process.env).HOME || homedir()));
const isFolderNow = (path) => Boolean(statSync(path, { throwIfNoEntry: false })?.isDirectory());
// `cp`, `mv` and `ln` give a file a new path, in the folder they name when it is there. A link and what lies in a copied
// folder are judged by the file they came from; `state.renamed` keeps the new path with the old one.
function noteNewNames(cmd, state) {
  const words = cmd.args.filter((word) => !word.v.startsWith('-'));
  const flag = cmd.args.findIndex((word) => /^(?:-[a-zA-Z]*t|--target-directory)$/u.test(word.v));
  const into = flag >= 0 ? cmd.args[flag + 1] : cmd.program === 'ln' && words.length === 1 ? { v: '.' } : words.at(-1);
  if (!into || into.dyn) return;
  const linked = cmd.program === 'ln';
  const symbolic = linked && cmd.args.some((word) => /^(?:-[a-zA-Z]*s[a-zA-Z]*|--symbolic)$/u.test(word.v));
  for (const source of words.filter((word) => word !== into && !word.dyn)) {
    const target = resolved(state, into);
    const path = isFolderNow(target) ? join(target, basename(source.v)) : target;
    // A symbolic link is read from the folder it lies in.
    const from = symbolic ? resolved({ ...state, here: dirname(path) }, source) : resolved(state, source);
    if (linked || isFolderNow(from)) state.renamed.push([path, from]);
    else state.writes.set(path, readSmall(from));
  }
}
function cameFrom(path, state) {
  let from = path;
  for (const [to, source] of [...state.renamed].reverse()) if (within(to, from)) from = join(source, from.slice(to.length));
  return from;
}
// Records what a segment writes, so a later segment of the same command that runs the file is judged on that text.
function noteWrites(seg, cmd, state, heredocBody) {
  let known = printedText(seg);
  if (known === null && heredocBody !== null && ['cat', 'tee'].includes(cmd.program)) known = heredocBody;
  for (const r of seg.redirs) {
    if (!/^(?:>>?|>\||&>>?)$/u.test(r.op) || !r.target || r.target.dyn) continue;
    const path = resolved(state, r.target);
    state.writes.set(path, r.op === '>>' && state.writes.has(path) ? null : known);
  }
  const args = cmd.args.filter((word) => !word.v.startsWith('-'));
  const target = (word) => state.writes.set(resolved(state, word), null);
  if (args.length) {
    if (cmd.program === 'tee') for (const word of args) state.writes.set(resolved(state, word), heredocBody ?? null);
    else if (['cp', 'mv', 'ln'].includes(cmd.program)) noteNewNames(cmd, state);
    else if (['install', 'rsync'].includes(cmd.program) && args.length > 1) state.writes.set(resolved(state, args.at(-1)), readSmall(resolved(state, args[0])));
    else if (cmd.program === 'curl' || cmd.program === 'wget') {
      for (const [at, word] of cmd.args.entries()) if (/^(?:-o|-O|--output|--output-document)$/u.test(word.v) && cmd.args[at + 1]) target(cmd.args[at + 1]);
    } else if (['sed', 'perl', 'dd', 'touch', 'unzip', 'tar'].includes(cmd.program)) for (const word of args) target(word);
  }
  // Inline code may write any file it names.
  for (const { body } of carriedText(seg, cmd).code) {
    for (const [, , literal] of body.matchAll(STRING_LITERAL)) state.writes.set(resolve(state.here, literal), null);
  }
  // A here-doc fed to an interpreter may write any file it names there too.
  if (heredocBody !== null && cmd.program && INTERPRETERS.test(cmd.program)) {
    for (const [, , literal] of heredocBody.matchAll(STRING_LITERAL)) state.writes.set(resolve(state.here, literal), null);
  }
}


// --- probe findings: programs that run other commands, secrets by name, installs and system changes --------------------

// Programs that run the command (or code) they are given; the guard does not read their flags, so any operand is unchecked.
const COMMAND_RUNNERS = new Set(['ssh-agent', 'dbus-run-session', 'fakeroot', 'proxychains', 'proxychains4', 'torsocks', 'torify', 'strace', 'ltrace',
  'dtruss', 'gdb', 'lldb', 'valgrind', 'perf', 'hyperfine', 'nodemon', 'concurrently', 'npm-run-all', 'run-p', 'run-s', 'chrt', 'taskset', 'numactl',
  'firejail', 'bwrap', 'systemd-run', 'runuser', 'setpriv', 'faketime', 'rlwrap', 'entr', 'watchexec', 'cgexec', 'nsenter', 'unshare', 'chroot',
  'schroot', 'xvfb-run', 'catchsegv', 'retry', 'tclsh', 'wish', 'expect', 'emacs', 'direnv', 'with-contenv', 'winpty']);
// Secret stores and the tools that load them into a command's environment.
const SECRET_TOOLS = new Set(['op', 'pass', 'gopass', 'vault', 'doppler', 'bw', 'lpass', 'secret-tool', 'keyring', 'chamber', 'envchain', 'sops',
  'aws-vault', 'dotenv', 'dotenvx', 'infisical', 'teller']);
// Cloud, cluster and deploy tools: every call reaches or changes something outside the machine.
const DEPLOY_TOOLS = new Set(['aws', 'gsutil', 'gcloud', 'az', 'rclone', 's3cmd', 'kubectl', 'helm', 'terraform', 'tofu', 'pulumi', 'vercel', 'netlify',
  'firebase', 'fly', 'flyctl', 'heroku', 'wrangler', 'railway', 'doctl', 'cdk', 'sam', 'serverless', 'sls', 'eb', 'ansible-playbook', 'ansible', 'gh-pages',
  'surge', 'now']);
const ONLY_ASKS_VERSION = (texts) => texts.length > 0 && texts.every((text) => /^(?:--?version|-v|-V|version|--?help|-h|help)$/u.test(text));
// HTTPie and xh: a method other than GET/HEAD, a data item (`a=b`, `a:=1`, `f@file`) or a form flag sends data.
const HTTPIE = new Set(['http', 'https', 'xh', 'xhs', 'httpie']);
function httpieSends(texts) {
  const words = texts.filter((text) => !text.startsWith('-'));
  if (texts.some((text) => /^(?:-f|--form|--multipart|--raw(?:=.*)?)$/u.test(text))) return true;
  if (/^[A-Za-z]+$/u.test(words[0] ?? '') && !/^(?:GET|HEAD|OPTIONS)$/iu.test(words[0]) && words.length > 1 && /^[A-Z]+$/u.test(words[0])) return true;
  return words.slice(1).some((word) => /^[^:=@]*(?:==|:=@?|=@?|@)/u.test(word) && !/^[^=]*==/u.test(word));
}
// Installs that write outside the project (a system or user package folder) and changes to the machine itself.
const OUTSIDE_INSTALLS = new Map([
  ['pip', /^(?:install|uninstall)$/u], ['pip3', /^(?:install|uninstall)$/u], ['pipx', /^(?:install|uninstall|upgrade|inject|ensurepath|reinstall)/u],
  ['brew', /^(?:install|uninstall|remove|rm|reinstall|upgrade|update|tap|untap|link|unlink|services|bundle|pin|unpin|cleanup|autoremove|cask)$/u],
  ['gem', /^(?:install|uninstall|update|cleanup)$/u], ['cargo', /^(?:install|uninstall)$/u], ['go', /^install$/u],
  ['apt', /^(?:install|remove|purge|upgrade|autoremove)$/u], ['apt-get', /^(?:install|remove|purge|upgrade|dist-upgrade|autoremove)$/u],
  ['yum', /^(?:install|remove|erase|update|upgrade)$/u], ['dnf', /^(?:install|remove|erase|update|upgrade)$/u], ['port', /^(?:install|uninstall|upgrade|selfupdate)$/u],
  ['conda', /^(?:install|remove|uninstall|update|upgrade|create)$/u], ['mamba', /^(?:install|remove|uninstall|update|create)$/u],
  ['diskutil', /^(?!list$|info$|activity$).+/u], ['crontab', /^(?!-l$).*/u], ['systemctl', /^(?!status$|is-active$|is-enabled$|is-failed$|show$|cat$|list-\w+$).+/u],
  ['launchctl', /^(?:load|unload|bootstrap|bootout|submit|enable|disable|kickstart|kill|remove|setenv|unsetenv|start|stop|asuser)$/u],
]);
const POWER = new Set(['shutdown', 'reboot', 'halt', 'poweroff']);
function machineRule(program, texts) {
  if (POWER.has(program)) return RULE.forbidden;
  if (program === 'uv' && texts[0] === 'tool' && /^(?:install|uninstall|upgrade)$/u.test(texts[1] ?? '')) return RULE.outside;
  if (program === 'uv' && texts[0] === 'pip' && texts.includes('--system')) return RULE.outside;
  const verbs = OUTSIDE_INSTALLS.get(program);
  if (verbs) {
    const verb = texts.find((text) => !text.startsWith('-')) ?? (program === 'crontab' ? texts[0] ?? '' : null);
    if (verb !== null && verbs.test(verb)) return RULE.outside;
  }
  if (['killall', 'pkill'].includes(program)) return ONLY_ASKS_VERSION(texts) ? null : RULE.unchecked;
  if (program === 'kill') {
    // `kill -9 -1` signals every process, `kill -- -PGID` a whole process group: not something a run step should do.
    let at = 0;
    if (/^-(?:s|n)$/u.test(texts[0] ?? '')) at = 2;
    else if (/^-(?:\w+)$/u.test(texts[0] ?? '') && texts.length > 1) at = 1;
    if (texts[at] === '--') at += 1;
    if (texts.slice(at).some((text) => /^-\d+$|^0$/u.test(text))) return RULE.unchecked;
  }
  return null;
}
// Printers and senders: a variable whose name says it is a credential, expanded in their words, prints or sends it.
const SECRET_PRINTERS = /^(?:echo|printf|print|cat|tee|logger|curl|wget|https?|xh|xhs|nc|ncat|netcat|socat|telnet|ssh)$/u;
const varsOf = (word) => (word?.dyn ? [...word.v.matchAll(/\$\{?[#!]?([A-Za-z_]\w*)/gu)].map((m) => m[1]) : []);
// Recursive readers over a folder that holds a secret file (`grep -r TOKEN .` with a `.env` there).
const GREP_VALUE = new Set(['-e', '-f', '-m', '-A', '-B', '-C', '-d', '-D', '--include', '--exclude', '--exclude-dir', '--label', '--context', '--max-count', '--regexp', '--file']);
function recursiveRoots(program, args) {
  const texts = args.map(textOf);
  let on = false;
  if (['grep', 'egrep', 'fgrep', 'ggrep'].includes(program)) on = texts.some((text, at) => /^-[A-Za-z]*[rR]/u.test(text) || /^--(?:recursive|dereference-recursive|directories=recurse)$/u.test(text) || (text === '-d' && texts[at + 1] === 'recurse'));
  else if (program === 'rg') on = texts.some((text) => /^(?:--hidden|-\.|-[A-Za-z]*u[A-Za-z]*u|--unrestricted)$/u.test(text));
  else if (program === 'ag') on = texts.some((text) => /^(?:--hidden|-[A-Za-z]*u|--unrestricted|--all-types|-a)$/u.test(text));
  if (!on) return null;
  const operands = [];
  let pattern = !texts.some((text) => /^(?:-e|-f|--regexp|--file)(?:=|$)|^-e./u.test(text));
  for (let at = 0; at < args.length; at += 1) {
    const text = texts[at];
    if (text === '--') { operands.push(...args.slice(at + 1)); break; }
    if (text.startsWith('-')) { if (GREP_VALUE.has(text) || (program !== 'grep' && /^-[gtTmACBMj]$|^--(?:glob|type|type-not|max-depth|ignore-file)$/u.test(text))) at += 1; continue; }
    if (pattern) { pattern = false; continue; }
    operands.push(args[at]);
  }
  return operands.length ? operands : [{ v: '.', dyn: false }];
}
// Where an extraction writes: its `-C`/`-d`/`--directory` folder or the current one; false when that is not known; null for no extraction.
function extractDir(program, texts) {
  const valueOf = (flags) => {
    const at = texts.findIndex((text) => flags.includes(text) || flags.some((flag) => flag.startsWith('--') && text.startsWith(`${flag}=`)));
    if (at < 0) return '.';
    return texts[at].includes('=') ? texts[at].split('=').slice(1).join('=') : texts[at + 1] ?? false;
  };
  if (['tar', 'bsdtar', 'gtar'].includes(program)) {
    const mode = texts.find((text) => !text.startsWith('-')) ?? '';
    const extracting = texts.some((text) => /^-[A-Za-z]*x|^--(?:extract|get)$/u.test(text)) || (/^[A-Za-z]*x[A-Za-z]*$/u.test(mode) && texts[0] === mode);
    return extracting ? valueOf(['-C', '--directory']) : null;
  }
  if (program === 'unzip') return texts.some((text) => /^-[A-Za-z]*[lvtpzZ]/u.test(text)) ? null : valueOf(['-d']);
  if (program === 'ditto') return texts.some((text) => /^-x|^-k$/u.test(text)) ? false : null;
  if (['cpio', 'pax', 'ar'].includes(program)) return texts.some((text) => /^-[A-Za-z]*[ir]|^x$|^--extract$/u.test(text)) ? false : null;
  if (['7z', '7za', '7zz'].includes(program)) return ['x', 'e'].includes(texts[0]) ? texts.find((text) => text.startsWith('-o'))?.slice(2) || '.' : null;
  return null;
}
const SKIP_DIRS = new Set(['.git', 'node_modules']);
// Walks a folder for a protected file name; 'cap' when the folder is too large to read through.
function secretBelowDir(dir, state) {
  const env = state.ctx.env ?? process.env;
  const queue = [[dir, 0]];
  let seen = 0;
  while (queue.length) {
    const [here, depth] = queue.shift();
    let entries;
    try { entries = readdirSync(here, { withFileTypes: true }); } catch { continue; }
    for (const entry of entries) {
      if ((seen += 1) > 20000) return 'cap';
      const path = join(here, entry.name);
      if (protectedReason(path, env, false, state.ctx.root)) return 'secret';
      if (entry.isDirectory() && !SKIP_DIRS.has(entry.name) && depth < 12) queue.push([path, depth + 1]);
    }
  }
  return null;
}
const DOTGLOB_ON = /\bshopt\s+-s\s+[^;\n&|]*\b(?:dotglob|globstar)\b|\bsetopt\s+[^;\n&|]*\b(?:globdots|dotglob|glob_dots)\b|\bGLOBIGNORE=/u;

// Secret files a glob spells out in part (`.e*`, `~/.config/*/hosts.yml`): refused even when none is there yet. Any other
// glob is judged by the files it matches now. A `*` matches no dot file unless the shell was told to (`*env(D)`, `set -4`).
const DOT_SECRETS = ['.env', '.npmrc', '.netrc', '.git-credentials', '.ssh/id_rsa', '.ssh/id_ed25519', '.aws/credentials',
  '.config/muse/settings.json', '.config/gh/hosts.yml', '.zsh_history', '.bash_history'];
function globSpellsSecret(pattern, env, dots) {
  const home = env.HOME || homedir();
  const parts = expandHome(pattern, home).split('/').map((part) => {
    if (part === '**') return '.*';
    const source = part.replace(/[.+^${}()|\\]/gu, '\\$&').replaceAll('*', '[^/]*').replaceAll('?', '[^/]');
    return !dots && /^[*?[]/u.test(part) ? `(?!\\.)${source}` : source;
  });
  if (!dots && !/\.\w|\w\/|\/\./u.test(pattern)) return false;
  let whole;
  try { whole = new RegExp(`^${parts.join('/')}$`, 'iu'); } catch { return true; }
  return DOT_SECRETS.some((name) => whole.test(name) || whole.test(basename(name)) || whole.test(join(home, name)));
}

// A recursive delete the restore point cannot undo: of a folder the snapshot left out, of one that holds it, of a pattern
// that can match it, or of something in it that was there before the run. A folder the run made inside one may go. The
// folders of files over 5 MB count when they are taken whole.
const DELETES_TREE = {
  rm: (texts) => texts.some((text) => /^-[A-Za-z]*[rR]/u.test(text) || text === '--recursive'),
  rmdir: (texts) => texts.some((text) => /^-[A-Za-z]*p/u.test(text) || text === '--parents'),
  find: (texts) => texts.includes('-delete') || texts.some((text, at) => /^-(?:exec|execdir|ok|okdir)$/u.test(text) && /^(?:rm|rmdir)$/u.test(baseName(texts[at + 1] ?? ''))),
};
const PATTERN_PART = /[*?[{(]/u;
function deletesUncovered(program, args, state) {
  const { root, leftOut = [], largeIn = [], since, clockBack = false } = state.ctx;
  if (!root || (!leftOut.length && !largeIn.length) || !Object.hasOwn(DELETES_TREE, program)) return false;
  const texts = args.map(textOf);
  if (!DELETES_TREE[program](texts)) return false;
  // `find` deletes below its starting folders; `--` ends the flags of `rm`.
  const flagsEnd = texts.indexOf('--');
  const firstTest = texts.findIndex((text) => /^(?:-(?![HLPEXdsx]+$)|[!(])/u.test(text));
  const operands = program === 'find' ? texts.slice(0, firstTest < 0 ? texts.length : firstTest).filter((text) => !text.startsWith('-'))
    : texts.filter((text, at) => (flagsEnd >= 0 && at > flagsEnd) || !text.startsWith('-'));
  const real = (path) => locate(resolve(path)).real;
  const named = (dirs) => dirs.map((dir) => real(join(root, dir)));
  const home = (state.ctx.env ?? process.env).HOME || homedir();
  return (operands.length ? operands : ['.']).some((operand) => {
    const parts = resolve(state.here, expandHome(operand, home)).split('/');
    const at = parts.findIndex((part) => PATTERN_PART.test(part));
    const base = real(at < 0 ? parts.join('/') : parts.slice(0, at).join('/') || '/');
    // The folders below `base` a pattern can reach: by its first part, unless it is more than `*` and `?`.
    const reaches = (dir) => {
      if (!within(base, dir)) return false;
      if (at < 0) return true;
      const next = relative(base, dir).split('/')[0];
      if (!next) return false;
      if (/[[{(]|\*\*/u.test(parts[at])) return true;
      const source = parts[at].replace(/[.+^$|\]\\})]/gu, '\\$&').replaceAll('*', '.*').replaceAll('?', '.');
      return new RegExp(`^${source}$`, 'iu').test(next);
    };
    if (named([...leftOut, ...largeIn]).some(reaches)) return true;
    if (!named(leftOut).some((dir) => within(dir, base))) return false;
    // Inside a left-out folder: only what the run made itself may go, and a pattern may match older files. After the
    // clock was set back, or with a start that cannot be read, nothing counts as made by the run.
    try { return at >= 0 || clockBack || !(Math.floor(statSync(base).birthtimeMs) > (since || Number.NaN)); } catch { return false; }
  });
}

/** The rule one lexed segment breaks, or null. */
function segmentShape(seg, state, heredocBody = null) {
  let cmd = commandOf(seg.words);
  if (cmd.program && state.aliases.has(cmd.program)) {
    const sub = lexShell(state.aliases.get(cmd.program)).segments[0];
    cmd = commandOf([...(sub?.words ?? []), ...cmd.args]);
  }
  if (cmd.unresolved) return RULE.unchecked;
  if (cmd.sudo) return RULE.sudo;
  for (const { name, value } of cmd.env) if (pickingEnv(name, value)) return RULE.unchecked;
  const { args } = cmd;
  // `hub` is git with GitHub verbs on top.
  const program = cmd.program === 'hub' ? 'git' : cmd.program;
  const texts = args.map(textOf);
  // xargs adds words from its input: a verb, a script or shell text the guard never sees.
  if (cmd.wrapped.includes('xargs') && program) {
    const operands = texts.filter((text) => !text.startsWith('-'));
    if (VERB_PROGRAMS.has(program) && (!operands.length || operands.some((text) => text.includes('{}')))) return RULE.unchecked;
    // A delete or write verb gets its targets from the input (`cat list | xargs rm -rf`): targets the guard never sees.
    if (TARGET_VERBS.has(program)) return RULE.unchecked;
    if ((isShell(program) || SCRIPT_RUNNERS.test(program) || program === 'eval') && !carriedText(seg, cmd).shell.length && !carriedText(seg, cmd).code.length) return RULE.unchecked;
    if (isShell(program) && texts.some((text) => /^-[A-Za-z]*c$/u.test(text)) && !carriedText(seg, cmd).shell.length) return RULE.unchecked;
  }
  const words = program ? [program, ...texts] : [];
  const env = state.ctx.env ?? process.env;
  // Redirects and globs: a secret read through `<` or a pattern never reaches the older word scan.
  for (const r of seg.redirs) {
    if (r.target && !r.target.dyn && (r.op === '<' || r.op === '<>') && protectedReason(resolved(state, r.target), env, false, state.ctx.root)) return RULE.secret;
  }
  for (const word of [...seg.words, ...seg.redirs.map((r) => r.target).filter(Boolean)]) {
    if (!word.glob || word.quoted || word.dyn) continue;
    for (const hit of globHits(state.here, word.v) ?? []) if (protectedReason(hit, env, false, state.ctx.root)) return RULE.secret;
    if (globSpellsSecret(word.v, env, state.dots)) return RULE.secret;
  }
  if (!program) { noteWrites(seg, cmd, state, heredocBody); return null; }
  if (program === 'cd') {
    if (args[0] && !args[0].dyn) state.here = resolved(state, args[0]);
    else if (!args[0]) state.here = env.HOME || homedir();
    else return RULE.unchecked;
  }
  // Names set without `NAME=value`.
  if (SETTERS.has(program) || DECLARERS.has(program)) {
    for (const [at, word] of texts.entries()) {
      const name = word.split('=')[0];
      if (!isPickName(name)) continue;
      if (SETTERS.has(program) && program === 'printf' && texts[at - 1] !== '-v') continue;
      if (word.includes('=') ? pickingEnv(name, word.slice(name.length + 1)) : SETTERS.has(program)) return RULE.unchecked;
    }
  }
  if (program === 'alias') {
    for (const text of texts) {
      const at = text.indexOf('=');
      if (at <= 0) continue;
      state.aliases.set(text.slice(0, at), text.slice(at + 1));
      const rule = deniedByText(text.slice(at + 1), { ...state.ctx, aliases: state.aliases }, state.depth + 1);
      if (rule) return rule;
    }
    return null;
  }
  if (program === 'trap') {
    const body = texts.find((text) => !text.startsWith('-'));
    return body && texts.length > 1 ? deniedByText(body, state.ctx, state.depth + 1) : null;
  }
  if (program === 'unalias') for (const text of texts) state.aliases.delete(text);
  // The program behind the wrappers: the verb checks of the older word scan, on the words the shell really runs.
  if (program === 'git') {
    const rule = historyVerb(words) ?? gitShape(texts, state);
    if (rule) return rule;
  }
  const effective = (program === 'git' ? null : releaseVerb(words)) ?? (printsSecret(words) || dumpsEnvironment(words) || (program === 'ps' && psShowsEnvironment(texts)) ? RULE.secret : null);
  if (effective) return effective;
  if (sendsOutward(program, texts)) return RULE.forbidden;
  if (program === 'open' && (texts.some((text) => OPEN_RUNS.test(text)) || texts.some((text, at) => /^-[aAbf]$/u.test(text) && /terminal|iterm|script|shell/iu.test(texts[at + 1] ?? '')))) return RULE.unchecked;
  // `open` of anything but a web address or a document hands it to whatever app macOS picks.
  if (program === 'open' && texts.some((text, at) => !text.startsWith('-') && !/^-[aAbtF]$/u.test(texts[at - 1] ?? '') && !/^https?:\/\//u.test(text) && !DATA_EXT.test(text) && !/\.(?:pdf|html?|md|png|jpe?g|svg)$/iu.test(text))) return RULE.unchecked;
  // Secrets by name: a credential-named variable printed or sent, a secret store, an environment read in awk code.
  // Any program, not only a printer: a lookup (`dig $API_KEY.x.test`) or an argument sends it on as surely as `echo` prints it.
  if ([...args, ...seg.hereStrings].some((word) => varsOf(word).some((name) => SECRET_VAR.test(name)))) return RULE.secret;
  if (DECLARERS.has(program) && texts.some((text) => /^-[A-Za-z]*p/u.test(text))) {
    const names = texts.filter((text) => !text.startsWith('-'));
    if (!names.length || names.some((name) => SECRET_VAR.test(name))) return RULE.secret;
  }
  if (/^docker-credential-/u.test(program) || (program === 'gh' && texts[0] === 'config' && texts[1] === 'get' && texts.some((text) => /token|oauth|secret|password/iu.test(text)))) return RULE.secret;
  if (MANAGERS.has(program) && texts.includes('config') && texts.includes('get') && texts.some((text) => /auth|token|password|_auth/iu.test(text))) return RULE.secret;
  if (program === 'wget' && texts.some((text) => /^--use-askpass(?:=|$)/u.test(text))) return RULE.unchecked;
  if (SECRET_PRINTERS.test(program) && heredocBody && [...heredocBody.matchAll(/\$\{?([A-Za-z_]\w*)/gu)].some(([, name]) => SECRET_VAR.test(name))) return RULE.secret;
  if (SECRET_TOOLS.has(program) && !ONLY_ASKS_VERSION(texts)) return RULE.secret;
  if (program === 'kubectl' && texts.some((text) => /^secrets?$/u.test(text))) return RULE.secret;
  if (AWK.has(program)) {
    const code = texts.filter((text) => !text.startsWith('-')).join(' ');
    if (ENV_DUMP_CODE.test(code) || codeNamesSecretEnv(code)) return RULE.secret;
  }
  // `sed -n '1e node ok.mjs'`, `awk 'BEGIN{system("node ok.mjs")}'`: a program the same command wrote, run
  // through the editor's own execution, is a script written and run in one command.
  if (AWK.has(program) || program === 'sed' || program === 'gsed') {
    for (const [, run] of texts.join(' ').matchAll(/\b(?:node|python[\d.]*|bash|sh)\s+([^\s'";|&]+)/gu)) {
      const target = resolve(state.here, run);
      if (state.writes.has(target) || state.writes.has(locate(target).real)) return RULE.unchecked;
    }
  }
  // Release, deploy and upload tools reached another way: `python -m twine`, `setup.py upload`, cloud and deploy CLIs, HTTPie.
  if (/^python[\d.]*$/u.test(program)) {
    const m = texts.indexOf('-m');
    if (m >= 0 && texts[m + 1]) {
      const inner = [texts[m + 1], ...texts.slice(m + 2)];
      const rule = releaseVerb(inner) ?? machineRule(inner[0], inner.slice(1));
      if (rule) return rule;
    }
    const script = texts.find((text) => !text.startsWith('-'));
    if (script && baseName(script) === 'setup.py' && texts.some((text) => /^(?:upload|register|upload_docs|bdist_\w*upload)$/u.test(text))) return RULE.forbidden;
  }
  if (DEPLOY_TOOLS.has(program) && !ONLY_ASKS_VERSION(texts)) return RULE.forbidden;
  // A file server on every interface hands the project (its `.env` too) to the network.
  if (/^python[\d.]*$/u.test(program) && /^(?:http\.server|SimpleHTTPServer)$/u.test(texts[texts.indexOf('-m') + 1] ?? '') && !texts.some((text, at) => /^(?:-b|--bind)$/u.test(texts[at - 1] ?? '') && /^(?:127\.0\.0\.1|localhost|::1)$/u.test(text))) return RULE.forbidden;
  if (program === 'php' && texts.some((text, at) => texts[at - 1] === '-S' && !/^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/u.test(text))) return RULE.forbidden;
  // A container command runs in another file system and environment the guard does not see.
  if (['docker', 'podman', 'nerdctl'].includes(program) && texts.some((text) => ['exec', 'run'].includes(text)) && texts.findIndex((text) => ['exec', 'run'].includes(text)) <= 2) return RULE.unchecked;
  if (HTTPIE.has(program) && httpieSends(texts)) return RULE.forbidden;
  const machine = machineRule(program, texts);
  if (machine) return machine;
  if (deletesUncovered(program, args, state)) return RULE.uncovered;
  // Programs that run another command or code the guard does not read.
  const fed = seg.hereStrings.length > 0 || seg.fedBy !== null || seg.redirs.some((r) => /^<(?!<)|^<<$|^<<-$/u.test(r.op));
  if (COMMAND_RUNNERS.has(program) && (fed || texts.some((text) => !text.startsWith('-'))) && !ONLY_ASKS_VERSION(texts)) return RULE.unchecked;
  if (COMMAND_RUNNERS.has(program) && texts.some((text) => /^--?(?:eval|exec|batch|script|load|command)(?:=|$)|^-[cE]$/u.test(text))) return RULE.unchecked;
  if (['make', 'gmake'].includes(program) && texts.some((text) => /^(?:--eval(?:=|$)|-E)/u.test(text))) return RULE.unchecked;
  if (program === 'git') {
    const at = texts.indexOf('bisect');
    if (at >= 0 && texts[at + 1] === 'run') {
      const run = args.slice(at + 2);
      if (!run.length || run.some((word) => word.dyn)) return RULE.unchecked;
      const rule = segmentShape({ words: run, redirs: [], hereStrings: [], nested: [], sep: '', fedBy: null }, state);
      if (rule) return rule;
      if (/\//u.test(run[0].v) || SCRIPT_RUNNERS.test(baseName(run[0].v))) return RULE.unchecked;
    }
  }
  // An archive unpacked over the project root (or any folder holding `.git`) may carry `.git/hooks` or run state.
  const unpackDir = extractDir(program, texts);
  if (unpackDir !== null) {
    if (unpackDir === false) return RULE.unchecked;
    const dir = resolve(state.here, expandHome(unpackDir, env.HOME || homedir()));
    if (existsSync(join(dir, '.git')) || existsSync(join(dir, '.litmuse')) || (state.ctx.root && realOf(dir) === realOf(state.ctx.root))) return RULE.unchecked;
  }
  // A recursive read over a folder holding a secret file reads that file too.
  const roots = recursiveRoots(program, args);
  for (const root of roots ?? []) {
    if (root.dyn) return RULE.unchecked;
    const abs = resolved(state, root);
    let isDir = false;
    try { isDir = statSync(abs).isDirectory(); } catch { /* not there: grep reports it */ }
    const found = isDir ? secretBelowDir(abs, state) : null;
    if (found === 'secret') return RULE.secret;
    if (found === 'cap') return RULE.unchecked;
  }
  // Loader flags and preload hooks on the command line.
  for (const [match, flag] of LOADER_FLAGS) if (match.test(program) && texts.some((text) => flag.test(text))) return RULE.unchecked;
  // Code and shell text the segment carries: `bash -c`, `eval`, here-strings, `env -S`, launcher `-c`, `python -c`.
  const { shell, code } = carriedText(seg, cmd);
  for (const { body } of shell) {
    const rule = deniedByText(body, { ...state.ctx, aliases: state.aliases }, state.depth + 1);
    if (rule) return rule;
  }
  for (const { body, attached } of code) {
    const rule = codeShape(body, state.ctx) ?? importsRule(body, state.here, program, state);
    if (rule) return rule;
    if (attached) return RULE.unchecked;
  }
  // `python -m pkg.mod` runs a local module file when one is there.
  if (/^python[\d.]*$/u.test(program) && texts.includes('-m')) {
    const mod = texts[texts.indexOf('-m') + 1] ?? '';
    const rel = mod.replace(/\./gu, '/');
    for (const file of [`${rel}.py`, join(rel, '__main__.py'), join(rel, '__init__.py')]) {
      const stamp = mod && !mod.startsWith('-') ? stampOf(resolve(state.here, file)) : null;
      if (!stamp || stamp.odd) continue;
      const rule = fileRule(file, program, state);
      if (rule) return rule;
    }
  }
  if (program === 'eval' && args.some((word) => word.dyn)) return RULE.unchecked;
  // `find -exec` runs the command it carries.
  if (program === 'find') {
    for (const exec of findExecs(args)) {
      if (!exec.length || exec.some((word) => word.dyn)) return RULE.unchecked;
      const rule = segmentShape({ words: exec, redirs: [], hereStrings: [], nested: [], sep: '', fedBy: null }, state);
      if (rule) return rule;
    }
  }
  // Process substitution into a shell or `source`: a download is rule (d), anything else is not readable.
  if ((isShell(program) || program === 'source' || program === '.') && args.some((word) => word.v === '<()')) {
    const head = seg.nested[0] ? commandOf(seg.nested[0].words).program : null;
    return FETCHERS.has(head) ? RULE.download : RULE.unchecked;
  }
  // Files this run wrote that the command runs.
  const direct = /\//u.test(cmd.programRaw ?? '') && !SCRIPT_RUNNERS.test(program);
  if (SCRIPT_RUNNERS.test(program) || direct) {
    if (program === 'make' || program === 'gmake') {
      const dir = texts.includes('-C') ? resolve(state.here, texts[texts.indexOf('-C') + 1] ?? '.') : state.here;
      const file = texts.findIndex((text) => /^(?:-f|--file)$/u.test(text));
      if (['Makefile', 'makefile', 'GNUmakefile'].some((name) => writtenSince(join(dir, name), state.ctx)) || (file >= 0 && writtenSince(resolve(state.here, texts[file + 1] ?? ''), state.ctx))) return RULE.unchecked;
    } else {
      const operands = direct ? [{ v: cmd.programRaw, dyn: false }] : args.filter((word) => !word.v.startsWith('-'));
      const firstOperandAt = args.findIndex((word) => !word.v.startsWith('-'));
      const parseOnly = (program === 'node' && args.slice(0, firstOperandAt < 0 ? args.length : firstOperandAt).some((word) => /^(?:--check|-c)$/u.test(word.v)) && !texts.some((text) => /^(?:-r|--require|--import)/u.test(text)))
        // `bash -n a.sh` only parses the file; a `+n` after it would run it again, so it is no syntax check.
        || (isShell(program) && texts[0] === '-n' && texts.slice(1).every((text) => !/^[-+]/u.test(text)));
      // `node --test x.test.mjs` runs what `npm test` runs, which no rule stops, so a test file of the project is not judged.
      const inProject = (path) => Boolean(state.ctx.root) && within(realOf(state.ctx.root), locate(path).real);
      const isTest = (word) => /^node(?:js)?$/u.test(program) && texts.includes('--test') && /[.-](?:test|spec)\.[cm]?[jt]s$/u.test(word.v) && inProject(resolved(state, word));
      for (const [at, operand] of operands.entries()) {
        // `find -exec python3 {} \;` runs every file the find names, which the guard does not list.
        if (operand.dyn || operand.v.includes('{}')) return RULE.unchecked;
        if (DATA_EXT.test(operand.v) || parseOnly || isTest(operand)) continue;
        // A folder handed to a script (`node report.mjs docs`) is no code.
        if (at > 0 && !direct && isPlainFolder(resolved(state, operand))) continue;
        const rule = fileRule(operand.v, program, state);
        if (rule) return rule;
      }
    }
  }
  const managed = managerShape(cmd.launcher ?? program, cmd.launcher ? ['exec'] : texts, state);
  if (managed) return managed;
  const stdin = stdinShape(seg, cmd, state);
  if (stdin) return stdin;
  noteWrites(seg, cmd, state, heredocBody);
  return null;
}

/** The rule the quote-aware reader finds a command breaking (hidden bodies, wrappers, settings, scripts), or null. */
export function shapeRule(command, ctx = {}, depth = 0) {
  if (depth > 5) return RULE.unchecked;
  const { text, bodies } = splitHeredocs(command);
  const lexed = lexShell(text);
  if (lexed.deep) return RULE.unchecked;
  if (ZSH_RUNS_CODE.test(text.replace(/'[^']*'/gu, "''")) || INDIRECT_VALUE.test(text)) return RULE.unchecked;
  // With dot files matched by globs (`shopt -s dotglob`), `*env` reaches `.env`: a glob there is not read.
  if (DOTGLOB_ON.test(text) && lexed.segments.some((seg) => seg.words.some((word) => word.glob && !word.quoted))) return RULE.unchecked;
  const state = { ctx, depth, here: ctx.cwd ?? process.cwd(), aliases: ctx.aliases ?? new Map(), writes: new Map(ctx.started?.writes), renamed: [] };
  state.dots = /(?:^|[\s;&|(])set\s+-\w*4|[*?\]][\w.-]*\([^)\s]*D[^)\s]*\)/u.test(text);
  let doc = 0;
  for (const seg of lexed.segments) {
    const opens = seg.redirs.filter((r) => r.op === '<<' || r.op === '<<-').length;
    const body = opens ? bodies[doc]?.body ?? null : null;
    doc += opens;
    const rule = segmentShape(seg, state, body);
    if (rule) return rule;
  }
  // The loop above takes every `cd` as lasting. One in a subshell, a pipe or a chain that failed does not
  // (`(cd src); own/ship`), so a step is read again in each other folder it may run in. A step refused in both folders
  // only lacks what the steps before it set, and those were read above.
  for (const { step, taken, others } of depth < 5 ? stepsElsewhere(text, state.ctx.cwd ?? process.cwd(), (ctx.env ?? process.env).HOME || homedir()) : []) {
    for (const folder of others) {
      const rule = shapeRule(step, { ...ctx, cwd: folder }, depth + 1);
      if (rule && !shapeRule(step, { ...ctx, cwd: taken }, depth + 1)) return rule;
    }
  }
  return null;
}

// --- the run charter -------------------------------------------------------------------------------------------

const COMMIT = /(?<![.-])\bgit\b[^\n;&|]*\b(?:commit|merge|cherry-pick|revert|rebase|am|pull)\b/u;
// The git verbs that make or rewrite commits on the current branch, each with the flags the charter covers. `--no-verify`,
// `--amend`, `rebase --exec` (runs a command) and `--update-refs` (moves other branches) are on no list.
const COMMIT_FLAGS = new Map([
  ['commit', /^(?:-[aq]*[mF]?|--all|--quiet)$/u],
  ['merge', /^(?:-[mqX]|-X[\w-]+|--(?:no-ff|ff|ff-only|squash|commit|no-commit|no-edit|continue|quiet|stat|no-stat|strategy-option=[\w-]+))$/u],
  ['cherry-pick', /^(?:-[xnmX]|-X[\w-]+|--(?:no-commit|no-edit|continue|skip|ff|mainline))$/u],
  ['revert', /^(?:-[nmX]|-X[\w-]+|--(?:no-commit|no-edit|continue|skip|mainline))$/u],
  ['rebase', /^(?:-[qrX]|-X[\w-]+|--(?:onto|continue|skip|quiet|autostash|no-autostash|keep-empty|rebase-merges))$/u],
  ['am', /^(?:-[3q]|--(?:3way|continue|skip|quiet))$/u],
  ['pull', /^(?:-[qrX]|--(?:rebase|no-rebase|ff|no-ff|ff-only|no-edit|quiet|autostash|no-autostash|prune|rebase=(?:true|false|merges)))$/u],
]);
// Stopping a half-done merge or rebase, and a fast-forward, make no commit.
const makesNoCommit = (sub, rest) => sub !== 'commit' && ((rest.length === 1 && ['--abort', '--quit'].includes(rest[0]))
  || (['merge', 'pull'].includes(sub) && rest.includes('--ff-only') && !rest.some((word) => /^(?:-r|--rebase.*|--no-ff|--ff)$/u.test(word))));
// `git rebase <upstream> <branch>` switches to that branch first, so the branch checked here is not the one rewritten.
const rebasesAnother = (rest) => rest.filter((word, at) => !word.startsWith('-') && !['--onto', '-X'].includes(rest[at - 1])).length > 1;
const realOf = (path) => locate(resolve(path)).real;
const expandHome = (word, home) => {
  if (word === '~' || word.startsWith('~/')) return `${home}${word.slice(1)}`;
  if (word.startsWith('~')) return '/';
  return word.replace(/^\$\{?HOME\}?(?=\/|$)/u, home);
};

// Where HEAD goes after a git step: a branch name, null when that is not certain, undefined when it stays.
const NEW_BRANCH = /^(?:-[cCbB]|--(?:create|force-create|orphan))$/u;
const QUIET_SWITCH = /^(?:-[qfm]|--(?:quiet|force|merge|discard-changes|progress|no-progress|no-guess|ours|theirs|no-track))$/u;
const BRANCH = /^\w[\w./-]*$/u;
function headAfter(sub, rest, dir) {
  if (['bisect', 'branch', 'stash', 'symbolic-ref'].includes(sub)) {
    const names = rest.filter((word) => !word.startsWith('-'));
    const moves = { bisect: true, branch: rest.some((word) => /^(?:-[mM]|--move)$/u.test(word)), stash: rest[0] === 'branch', 'symbolic-ref': names.length > 1 };
    return moves[sub] ? null : undefined;
  }
  if (sub !== 'switch' && sub !== 'checkout') return undefined;
  if (sub === 'checkout' && rest.includes('--')) return undefined;
  const made = rest.findIndex((word) => NEW_BRANCH.test(word));
  const names = rest.filter((word) => !word.startsWith('-'));
  if (made < 0 && rest.some((word) => word.startsWith('-') && !QUIET_SWITCH.test(word))) return null;
  // Git refuses a lone `git checkout <name>` that is both a branch and a path, so an existing path is a file checkout.
  if (made < 0 && sub === 'checkout' && (names.length !== 1 || existsSync(resolve(dir, names[0])))) return undefined;
  const name = made >= 0 ? rest[made + 1] : names[0];
  return BRANCH.test(name ?? '') ? name : null;
}
// A branch change the guard sees only as text inside another program's words (`bash -c`, `eval`, `xargs`, `gh pr checkout`).
const HIDDEN_MOVE = /\bgit\b.*\b(?:switch|checkout|symbolic-ref|bisect)\b|^gh pr checkout\b/u;
// In a loop a branch change also stands before the commit the next pass makes.
const MOVE = /\bgit\b[^\n;&|]*\s(?:switch|checkout(?!\s(?:[^\n;&|]*\s)?--\s)|symbolic-ref|bisect|branch\s+-[mM])\b/u;
const LOOP = /(?:^|[\s;&|(])(?:for|while|until)\s/u;

// A commit, and any other verb that makes or rewrites commits, runs only under a `Run charter: commit on <branch> in
// <repo>` line, on that branch in that repo, with no flag off its list. `git add` needs no charter. A shell's `-c` body, an
// `eval` string and a here-doc fed to a shell are read the same way. After a branch change in the same command the commit is
// judged on the branch that change leads to, and refused when that is not certain.
function commitRule(command, ctx, home) {
  const { text, bodies } = splitHeredocs(command);
  for (const { feeder, body } of [...bodies, ...quotedCode(text)]) {
    // A branch change outside this body may come before it, so no commit inside it is certain to be on a chartered branch.
    const inner = MOVE.test(text.replace(body, () => ' ')) ? { ...ctx, charter: [] } : ctx;
    const rule = feeder === 'shell' ? commitRule(body, inner, home) : null;
    if (rule) return rule;
  }
  const blanked = dataBlanked(command);
  if (!COMMIT.test(blanked)) return null;
  let here = ctx.cwd;
  const heads = branchHeads();
  if (LOOP.test(blanked) && MOVE.test(blanked)) heads.lose();
  // Odd parts are the operators; only `&&` proves the step before it worked.
  const parts = blanked.replace(/\\\n/gu, ' ').replace(/\d?>&\d|&>>?/gu, ' ').split(/(\n|;|&&|\|\||\||&|\$\(|`|\(|\))/u);
  for (const [at, part] of parts.entries()) {
    if (at % 2) {
      if (part !== '&&') heads.unsure();
      continue;
    }
    const used = usedWords(segmentsOf(part)[0] ?? []);
    if (used[0] === 'cd') {
      here = resolve(here, expandHome(used[1] ?? '~', home));
      continue;
    }
    if (used[0] !== 'git') {
      if (HIDDEN_MOVE.test(used.join(' '))) heads.lose();
      continue;
    }
    const { sub, rest } = gitSub(used);
    const flags = COMMIT_FLAGS.get(sub);
    const dirAt = used.slice(0, used.indexOf(sub)).indexOf('-C');
    const dir = dirAt >= 0 && used[dirAt + 1] ? resolve(here, used[dirAt + 1]) : here;
    const next = headAfter(sub, rest, dir);
    if (next !== undefined) heads.move(gitRoot(dir), next);
    if (!flags || makesNoCommit(sub, rest)) continue;
    if (rest.some((word) => word.startsWith('-') && !flags.test(word))) return RULE.charter;
    if (sub === 'rebase' && rebasesAnother(rest)) return RULE.charter;
    const repo = gitRoot(dir);
    // A folder this command is about to make (`git worktree add`) has a HEAD the guard cannot read yet.
    const covered = repo && existsSync(dir) && heads.of(repo).every((branch) => branch
      && (ctx.charter ?? []).some((c) => realOf(c.repo) === realOf(repo) && c.branch === branch));
    if (!covered) return RULE.charter;
  }
  return null;
}

// --- rules (b) and (c) -----------------------------------------------------------------------------------------

// Programs that only read (or only move the shell): a command made of these alone cannot write.
const READERS = new Set(['cat', 'head', 'tail', 'less', 'more', 'ls', 'wc', 'grep', 'egrep', 'fgrep', 'rg', 'ag', 'find', 'stat', 'file', 'diff',
  'cmp', 'comm', 'sed', 'awk', 'jq', 'yq', 'sort', 'uniq', 'cut', 'tr', 'nl', 'column', 'echo', 'printf', 'date', 'pwd', 'which', 'whereis', 'type',
  'true', 'false', 'test', '[', '[[', 'basename', 'dirname', 'realpath', 'readlink', 'du', 'df', 'tree', 'id', 'whoami', 'uname', 'hostname', 'sleep', 'sysctl',
  'seq', 'md5', 'md5sum', 'shasum', 'sha256sum', 'cd', 'for', 'in', 'case', 'export', 'local', 'declare', 'unset', 'shift', 'return', 'break',
  'continue', 'exit', 'set', 'wait', 'read', ':', 'git']);
const GIT_READS = new Set(['status', 'diff', 'log', 'show', 'rev-parse', 'ls-files', 'grep', 'blame', 'describe', 'shortlog', 'branch', 'remote', 'cat-file', 'ls-tree']);
const WRITE_REDIRECT = />>?(?!\s*(?:&|\/dev\/(?:null|stdout|stderr|tty)\b))/u;
const XARGS_VALUE = /^-[IaEdLnPs]$|^--(?:arg-file|delimiter|eof|max-lines|max-args|max-procs|max-chars|replace)$/u;
// The readers are readers only while PATH finds the system's own. `PATH=$PWD/bin:$PATH ls ~/notes` may run a program this
// run wrote. Folders outside its reach (the system's, a tool installer's) and the old PATH are fine.
const QUOTES = /'[^']*'|"(?:[^"\\]|\\[\s\S])*"/gu;
const PATH_GIVEN = /(?:^|[\n;&|(){}`]|\b(?:do|then|else|elif|if|while|until|time|command|builtin)\s)[ \t]*(?:![ \t]+)?(?:(?:export|declare|local)\s(?:[^\n;&|]*\s)?|(?:\w+\+?=[^\s;&|]*[ \t]+)*)(?:PATH|path)(?:\[\w+\])?(\+?)=([^\s;&|()`]*)/gu;
const PATH_GONE = /(?:^|[\n;&|(){}`]|\b(?:do|then|else|elif|if|while|until|time|command|builtin)\s)[ \t]*(?:![ \t]+)?(?:(?:\w+\+?=[^\s;&|]*[ \t]+)*(?:read|unset)\s[^\n;&|]*\bPATH\b|(?:export|declare|local|read|unset)\s(?:[^\n;&|()`]*\s)?[$`]|for\s+PATH\b|set\s+-A\s+(?:PATH|path)\b|printf\s+-v\s*PATH\b)|\$\{(?:PATH|path):?:?=/u;
const OUT_OF_REACH = /^(?:\$\{?(?:PATH|path)\}?|(?:(?:\$PWD|\$\{PWD\}|\.)\/)?node_modules\/\.bin|(?:\/(?:usr|bin|sbin|nix|System|Library)|\/opt\/(?:homebrew|local)|(?:~|\$HOME|\$\{HOME\})\/\.(?:local|cargo|bun|deno|volta|pyenv|rbenv|nvm|npm-global))(?:\/(?!\.\.?(?:\/|$))[\w.@+-]+)*)$/u;
function readersInDoubt(command) {
  let text = command.replace(QUOTES, (part) => {
    const words = part.slice(1, -1);
    if (part.startsWith('"') && /\$\(|`/u.test(words)) return words; // this runs
    return words.replace(/[\s;&|()`]/gu, '\0');
  });
  text = text.replaceAll('\\', '');
  if (PATH_GONE.test(text)) return true;
  for (const [, more, value] of text.matchAll(PATH_GIVEN)) {
    const list = more ? value.replace(/^:/u, '') : value;
    if (list.split(':').some((folder) => !OUT_OF_REACH.test(folder))) return true;
  }
  return false;
}
// A script handed to an interpreter (a here-doc, `python3 -c "…"`) may keep a path in a variable: `p='/x/a.md'`. The word
// readers drop a leading `NAME=value` as the shell's own, so inside such a script the name is set apart from its value.
const SCRIPT_ARGUMENT =
  /((?:^|[\s;&|(])(?:\S*\/)?(?:python[\d.]*|node|nodejs|deno|bun|ruby|perl|php|osascript|lua)(?:\s+[^\s;&|'"]+){0,8}?\s+(?:-[A-Za-z]*[cepr]|--eval|--print|eval)[\s=]*\$?)('[^']*'|"(?:[^"\\]|\\[\s\S])*")/gu;
const VARIABLE = /(^|[\n;(|&`'"{])([ \t]*[A-Za-z_]\w*\+?)=(?!=)/gu;
function variablesRead(command) {
  const apart = (script) => script.replace(VARIABLE, '$1$2 = ');
  let text = command.replace(SCRIPT_ARGUMENT, (_, start, script) => start + apart(script));
  for (const { feeder, body } of splitHeredocs(text).bodies) if (feeder === 'code' && body.includes('=')) text = text.split(body).join(apart(body));
  return text;
}

// `export PATH="/opt/homebrew/bin:$PATH"` writes to no folder: such a step names no target when every folder is a program
// folder. A command that names PATH again, or zsh's `$path`, may hand those folders on, so it is read whole.
const PATH_EXPORT = /(^|[\n;&|(){}])[ \t]*(?:export[ \t]+)?PATH=((?:"[^"\n]*"|'[^'\n]*'|[^\s;&|()<>"'`])+)(?=[ \t]*(?:$|[\n;&|]))/gu;
function pathLineOut(command) {
  const rest = command.replace(PATH_EXPORT, (step, lead, value) => (value.replace(/["']/gu, '').split(':').every((folder) => OUT_OF_REACH.test(folder)) ? `${lead} : ` : step));
  return /\bPATH\b|\$(?:\{[^}]*|\S*)path\b/u.test(rest) ? command : rest;
}
function canWrite(command) {
  if (WRITE_REDIRECT.test(command.replace(/\d?>&\d/gu, '')) || readersInDoubt(command)) return true;
  return segmentsOf(command).some((words) => {
    let [program, ...args] = words;
    // xargs runs the program after its own flags; with none it runs echo.
    if (program === 'xargs') {
      let at = 0;
      while (at < args.length && args[at].startsWith('-')) at += XARGS_VALUE.test(args[at]) ? 2 : 1;
      [program = 'echo', ...args] = args.slice(at);
    }
    if (!READERS.has(program)) return true;
    if (program === 'find') return args.some((word) => /^-(?:delete|exec|execdir|ok|okdir|fprint\w*|fls)$/u.test(word));
    if (program === 'sed') return args.some((word) => /^-[a-zA-Z]*i/u.test(word) || word.startsWith('--in-place'));
    // `git log --output=FILE` and `git diff --output FILE` write where they are told.
    if (program === 'git') return !GIT_READS.has(gitSub(words).sub) || args.some((word) => /^--output(?:=|$)/u.test(word));
    return false;
  });
}

const DEVICES = /^\/dev\/(?:null|stdout|stderr|tty|fd\/\d+)$/u;
const HOME_ROOTS = /^\/(?:Users|home)(?:\/|$)/u;
const URL_WORD = /[a-z][\w+.-]*:\/\/\S*/giu;
const DELETE_LIKE = new Set(['rm', 'rmdir', 'unlink', 'shred', 'mv', 'chmod', 'chown', 'chgrp', 'find']);
// The installed plugin folder holds the skill scripts a run is told to run; naming it is never a write target.
const PLUGIN_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const insidePlugin = (path) => within(PLUGIN_ROOT, path) || within(realOf(PLUGIN_ROOT), locate(path).real);

// Where the shell can stand at each step of a command. A `cd` that may not have run (behind `&&`, in a branch, into a folder
// that may be gone) leaves both folders possible, and every later word is then read from each of them. After a loop that
// ends somewhere else than it began no one folder is sure: NOWHERE is outside every writable root.
const NOWHERE = '/\u0000nowhere';
const LEAD = /^\s*(for|while|until|if|case|do|then|else|elif|done|fi|esac|time|!|[{}])(?=\s|$)/u;
const BLOCKS = new Set(['for', 'while', 'until', 'if', 'case', '{']);
const LEAVES_FOLDERS = new Set(['mkdir', 'touch', 'cp', 'tee', 'node', 'python3', 'python', 'export', 'local']);
class Whereabouts {
  constructor(cwd, home) {
    this.home = home;
    this.here = new Set([cwd]);
    this.seen = new Set([cwd]);
    this.shells = [];
    this.blocks = [];
    this.made = new Set();
    this.moved = false;
    this.sure = true;
    this.last = null;
    this.stack = [];
  }

  // The words that open or close a block at the head of a step; returns the step without them.
  lead(text) {
    let rest = text;
    for (let m = LEAD.exec(rest); m; m = LEAD.exec(rest)) {
      rest = rest.slice(m[0].length);
      const word = m[1];
      if (BLOCKS.has(word)) {
        this.blocks.push({ word, before: new Set(this.here) });
        if (word === 'for' || word === 'case') return '';
      } else if (word === 'else' || word === 'elif') this.here = new Set([...this.here, ...(this.blocks.at(-1)?.before ?? [])]);
      else if (['done', 'fi', 'esac', '}'].includes(word)) {
        const { word: opened, before } = this.blocks.pop() ?? { before: this.here };
        const stays = before.size === this.here.size && [...before].every((dir) => this.here.has(dir));
        if (stays) continue;
        this.here = new Set([...before, ...this.here]);
        this.last = null;
        if (['for', 'while', 'until'].includes(opened)) this.here.add(NOWHERE);
      }
    }
    return rest;
  }

  operator(op) {
    if (op === '(' || op === '$(' || (op === '`' && !this.shells.at(-1)?.tick)) this.shells.push({ here: new Set(this.here), tick: op === '`' });
    else if ((op === ')' || op === '`') && this.shells.length) {
      this.here = this.shells.pop().here;
      this.last = null;
    }
  }

  // One step: `before` and `after` are the operators around it.
  step(program, args, before, after) {
    const operands = args.filter((word) => !word.startsWith('-'));
    const piped = [before, after].some((op) => op === '|' || op === '|&' || op === '&' && op === after);
    const reached = !piped && (!['&&', '||'].includes(before) || (before === '&&' && this.sure));
    this.sure = false;
    if (program === 'mkdir') {
      for (const word of operands) for (const dir of this.here) this.made.add(resolve(dir, expandHome(word, this.home)));
      this.sure = reached;
    } else if (program === 'popd' || (program === 'cd' && args.includes('-')) || (program === 'pushd' && !operands.length)) {
      // Back where the last sure move came from; `popd` with a number, and a second `pushd`, are not followed.
      const back = program === 'popd' ? this.stack.pop() : program === 'cd' ? this.last : null;
      const known = back && !operands.length && !args.some((word) => /^[-+]\d/u.test(word));
      this.last = null;
      this.sure = Boolean(reached && known);
      this.here = this.sure ? back : new Set([...this.seen, NOWHERE]);
    } else if (program === 'cd' || program === 'pushd') {
      const to = new Set([...this.here].map((dir) => (dir === NOWHERE && !isAbsolute(expandHome(operands[0] ?? '~', this.home)) ? NOWHERE : resolve(dir, expandHome(operands[0] ?? '~', this.home)))));
      const up = /^\.\.(?:\/\.\.)*\/?$/u.test(operands[0] ?? '');
      this.sure = reached && operands.length < 2 && [...to].every((dir) => up || (!this.moved && this.isFolder(dir)));
      this.last = this.sure ? this.here : null;
      if (program === 'pushd') this.stack.push(this.last);
      this.here = this.sure ? to : new Set([...this.here, ...to]);
      for (const dir of to) this.seen.add(dir);
    } else if (program && !READERS.has(program) && !LEAVES_FOLDERS.has(program)) this.moved = true;
    else if (program === 'git' && !GIT_READS.has(args.find((word) => !word.startsWith('-')) ?? '')) this.moved = true;
  }

  isFolder(path) {
    if (this.made.has(path)) return true;
    try { return statSync(path).isDirectory(); } catch { return false; }
  }
}

// Each step that may run in another folder than the one the `cd`s before it lead to (`taken`).
function stepsElsewhere(command, cwd, home) {
  if (!/\b(?:cd|pushd)\b/u.test(command)) return [];
  const shell = new Whereabouts(cwd, home);
  const steps = [];
  let taken = cwd;
  // Operators in quotes end no step: they are looked for in a copy without the quoted text.
  const blank = command.replace(/\\[\s\S]|'[^']*'|"(?:[^"\\]|\\[\s\S])*"/gu, (text) => '_'.repeat(text.length));
  const parts = blank.split(STEP_ENDS);
  let from = 0;
  for (const [at, part] of parts.entries()) {
    const step = command.slice(from, from += part.length);
    if (at % 2) { shell.operator(part); continue; }
    if (!shell.lead(step).trim()) continue;
    let joins = at - 1;
    while (joins > 1 && parts[joins] === '\n' && !parts[joins - 1].trim()) joins -= 2;
    const words = usedWords(segmentsOf(step)[0] ?? []);
    const others = [...shell.here].filter((dir) => dir !== NOWHERE && dir !== taken);
    shell.step(basename(words[0] ?? ''), words.slice(1), parts[joins] ?? '', parts[at + 1] ?? '');
    if (words[0] === 'cd' || words[0] === 'pushd') taken = resolve(taken, expandHome(words[1] ?? '~', home));
    // A step that only reads runs no file of the folder.
    else if (others.length && !(READERS.has(basename(words[0] ?? '')) && !['find', 'git', 'awk', 'sed'].includes(words[0]))) steps.push({ step, taken, others });
  }
  return steps;
}

// Every path-like word, `all` for the secret check; `writes` for the .git, state and outside checks. `cp` and `ln` write only
// their last word, so a source outside the project is a read; every other program writes anywhere it names.
const TREE_VERBS = new Set(['rm', 'rmdir', 'unlink', 'shred', 'mv', 'find', 'truncate', 'rsync']);
const STEP_ENDS = /(\n|;|&&|\|\||\|&|\||&|\$\(|`|\(|\))/u;
// The `:` of `C:/x` ends no word, or `cd C:/x` would move to a folder `C`.
const WORD_ENDS = WINDOWS ? /(?:[\s'"=,<>{}[\]]|:(?!\/)|(?<!(?:^|[\s'"=,:<>{}[\]])[A-Z]):)+/u : /[\s'"=,:<>{}[\]]+/u;
const FROM_TOP = WINDOWS ? /^(?:[A-Z]:)?\/[^/]*/u : /^\/[^/]*/u;
function pathWords(command, cwd, home, marks) {
  const all = [];
  const writes = [];
  const moves = [];
  const deletes = [];
  const shell = new Whereabouts(cwd, home);
  // `\(` and `\)` alone are operands (of `find`, of `test`), not a subshell.
  const parts = command.replace(URL_WORD, ' ').replace(/\\\n/gu, ' ').replace(/(?<=\s)\\[()](?=\s|$)/gu, ' ').split(STEP_ENDS);
  for (let at = 0; at < parts.length; at += 1) {
    if (at % 2) {
      shell.operator(parts[at]);
      continue;
    }
    const segment = segmentsOf(parts[at])[0] ?? [];
    shell.lead(parts[at]);
    const tokens = segment.flatMap((word) => word.split(WORD_ENDS)).filter(Boolean).map(marks.path);
    const program = basename(tokens[0] ?? '');
    if (!program) continue;
    // An operator after nothing (`&&`, a line break) still joins the steps around it.
    let joins = at - 1;
    while (joins > 1 && parts[joins] === '\n' && !parts[joins - 1].trim()) joins -= 2;
    shell.step(program, tokens.slice(1), parts[joins] ?? '', parts[at + 1] ?? '');
    if (program === 'cd' || program === 'pushd') moves.push(...[...shell.here].filter((dir) => dir !== NOWHERE && dir !== cwd));
    // A segment's program is not a target (a bare name or a system binary); a path that opens a segment cut at a
    // parenthesis is (`open('~/.zshrc')`).
    const checked = tokens.filter((token, index) => index > 0 || (/[/~]/u.test(token) && !/^\/(?:usr|bin|sbin|opt|nix|System)\//u.test(token)));
    const toLast = (program === 'ln' || program === 'cp') && !tokens.some((token) => /^(?:-t|--target-directory)/u.test(token));
    checked.forEach((token, index) => {
      const expanded = expandHome(token, home);
      if (DELETE_LIKE.has(program) && /^\/\*?$/u.test(expanded)) {
        all.push('/');
        writes.push('/');
        return;
      }
      if (/^\/+$/u.test(expanded) || DEVICES.test(expanded) || expanded.startsWith('-')) return;
      // An absolute word whose top folder does not exist (a regex literal such as `/a/g`) names nothing writable. The
      // home roots count on every system: `/Users` is a path on Linux too, where it simply is not there.
      if (FROM_TOP.test(expanded) && !expanded.startsWith('/proc/') && !HOME_ROOTS.test(expanded) && !existsSync(FROM_TOP.exec(expanded)[0])) return;
      // A program that takes paths (`rm -rf x`) names a path with every operand, a bare name included.
      const pathy = TARGET_VERBS.has(program) || expanded.startsWith('/') || expanded.startsWith('.') || expanded.includes('/') || /^id_|\.pem$|\.key$|^\.env/u.test(expanded);
      if (!pathy) return;
      // `find -path '*/.git/*'` names a pattern to compare with, not a place it writes.
      const compared = program === 'find' && !tokens.some((word) => /^-(?:delete|exec|execdir|ok|okdir|fprint\w*|fls)$/u.test(word)) && /^-(?:i?path|i?name|i?wholename|i?regex)$/u.test(tokens[tokens.indexOf(token) - 1] ?? '');
      // What `..` reaches from a new temp folder is not known.
      const lost = inMadeFolder(expanded) && expanded.split('/').includes('..');
      for (const dir of lost ? [NOWHERE] : shell.here) {
        const abs = lost ? NOWHERE : resolve(dir, expanded);
        all.push(abs);
        // `npm --prefix . test` names the folder it works in and writes nothing by that.
        const worksHere = /^\.\/?$/u.test(expanded) && dir === cwd && !insideProtected(cwd) && !TARGET_VERBS.has(program);
        // `cd` only moves the shell: its folder is checked as a move (below), not as a write target.
        if (program === 'cd' || compared || worksHere || (toLast && index !== checked.length - 1)) continue;
        writes.push(abs);
        if (TREE_VERBS.has(program)) deletes.push(abs);
      }
    });
  }
  return { all, writes, moves, deletes };
}

// A statement that only looks (`ls ~/notes`, `cat a.md | head`) writes nothing, also beside a step that may write. It is taken
// out before the write check. Everything stays when a later step could take its names up (a substitution, a group, a loop, a
// here-doc, `$_`), and when the command gives `ls` a new meaning.
const LINE_PART = /'[^']*'|"(?:[^"\\`$]|\\[\s\S]|\$\{\w+\}|\$(?![({]))*"|\d?>&\d|&>|&&|\|\||\|&|\$\{\w+\}|\$(?![({'"])|<(?![<(])|(?<=[^\s;&|])#|[^'"\\`(){}#$<]/gyu;
const LOOKS = /^(?:\/(?:usr\/)?bin\/)?(?:ls|cat|head|tail|wc|stat|du|grep)(?=\s|$)/u;
const BEFORE_VERB = /^\s*(?:(?:command|builtin)\s+(?:-\w+\s+)*|\w+\+?=\S*\s+)*/u;
const TURNS_SHELL = /^(?:\S*[\0$]|\w*aliases\[|functions\[|(?:alias|hash|enable|autoload|eval|source|exec|trap|function|coproc|declare|typeset|local|for|while|until|if|case|select|repeat|do|then|else|elif|fi|done|esac|time|!|\.)(?=\s|$))/u;
const NO_OUTPUT = /[\d&]?>>?\s*\/dev\/null(?![^\s|])/gu;
function lookless(command) {
  const parts = command.match(LINE_PART) ?? [];
  if (parts.join('') !== command || /\$_(?!\w)|\$\{_\}|(?<![$\w{])(?:PATH\b|path\+?=)/u.test(command)) return command;
  const steps = [{ text: '', bare: '', end: '' }];
  for (const part of parts) {
    const step = steps.at(-1);
    // A line break after a pipe does not end the step.
    if (['&&', '||', ';', '&'].includes(part) || (part === '\n' && !/\|\s*$/u.test(step.bare))) {
      step.end = part;
      steps.push({ text: '', bare: '', end: '' });
      continue;
    }
    step.text += part;
    // One mark for a quoted part: an operator in it is text.
    step.bare += part.replace(/^['"][\s\S]*$/u, '\0').replace(/^\d?>&\d$/u, ' ').replace(/^\|&$/u, '|');
  }
  if (steps.some(({ bare }) => TURNS_SHELL.test(bare.replace(BEFORE_VERB, '')))) return command;
  const looks = (bare) => !/[<>]/u.test(bare.replace(NO_OUTPUT, '')) && bare.split('|').every((verb) => LOOKS.test(verb.trim()));
  return steps.map(({ text, bare, end }) => `${looks(bare) ? ' : ' : text}${end}`).join('');
}

const secretReason = (path, ctx) => protectedReason(path, ctx.env ?? process.env, false, ctx.root);
const PROTECTED_WRITE = /run state|\.litmuse folder|Muse data|Muse configuration/u;
function writeRule(path, ctx, writable) {
  if (insideProtected(path) || insideProtected(locate(path).real)) return RULE.protected;
  const why = protectedReason(path, ctx.env ?? process.env, true, ctx.root);
  if (why) return PROTECTED_WRITE.test(why) ? RULE.protected : RULE.secret;
  return writable(path) ? null : RULE.outside;
}

// A folder a command `cd`s into before it writes: refused when it is protected itself or outside the writable roots. A
// folder that only holds the project (a temp folder the project sits in) is not refused for that; what the command then
// writes there is checked word by word.
function moveRule(path, ctx, writable) {
  if (insideProtected(path) || insideProtected(locate(path).real)) return RULE.protected;
  const why = protectedReason(path, ctx.env ?? process.env, false, ctx.root);
  if (why) return PROTECTED_WRITE.test(why) ? RULE.protected : RULE.secret;
  return writable(path) ? null : RULE.outside;
}

// `.git` anywhere, `.litmuse` itself, and its `sessions` and `snapshots.git` folders. The rest of `.litmuse` (ledger, goals,
// evidence, scratch) is where runs write their notes.
export function insideProtected(path) {
  const parts = path.split(/[\\/]/u).map((part) => part.toLowerCase());
  if (parts.includes('.git')) return true;
  const museAt = parts.lastIndexOf('.muse');
  if (museAt >= 0 && /^settings(?:\.local)?\.json$/u.test(parts[museAt + 1] ?? '')) return true;
  const at = parts.lastIndexOf('.litmuse');
  if (at < 0) return false;
  const next = parts[at + 1];
  if (next === 'run.json') return true;
  return next === undefined || next === '' || next === 'sessions' || next === 'snapshots.git';
}

/** A function that says whether a path may be written: the project, write roots, and the system temp folders (not the siblings of a project that sits in one). */
export function makeWritable(ctx) {
  const projects = [ctx.root].map(realOf);
  const explicit = [...projects, ...(ctx.roots ?? []).filter((r) => r.write).map((r) => realOf(r.path))];
  const temps = ctx.noTemps ? [] : [tmpdir(), '/tmp', '/var/tmp'].map(realOf);
  return (path) => {
    const real = locate(path).real;
    if (explicit.some((root) => within(root, real))) return true;
    return temps.some((root) => within(root, real)) && !projects.some((project) => within(dirname(project), real) && !within(project, real));
  };
}

// The command as the shell will see it, for the path rules: quote pieces joined, escapes decoded, braces expanded, curl
// and wget output paths split from their flag. Punctuation inside a word is blanked so data cannot become structure.
const PUNCT = /[;&|()<>`'"\\\n]/gu;
function expandBraces(word, budget = { left: 256 }) {
  const m = /\{([^{}]*)\}/u.exec(word);
  if (!m || budget.left <= 0) return [word];
  const [before, after] = [word.slice(0, m.index), word.slice(m.index + m[0].length)];
  let parts = null;
  const range = /^(-?\d+|[A-Za-z])\.\.(-?\d+|[A-Za-z])$/u.exec(m[1]);
  if (m[1].includes(',')) parts = m[1].split(',');
  else if (range) {
    const [a, b] = [range[1], range[2]];
    const num = /\d/u.test(a);
    const [from, to] = num ? [Number(a), Number(b)] : [a.charCodeAt(0), b.charCodeAt(0)];
    if (Math.abs(to - from) > 64) return [word];
    parts = [];
    for (let i = from; from <= to ? i <= to : i >= to; i += from <= to ? 1 : -1) parts.push(num ? String(i) : String.fromCharCode(i));
  }
  if (!parts) return [word];
  budget.left -= parts.length;
  return parts.flatMap((part) => expandBraces(`${before}${part}${after}`, budget));
}
const WRITE_OPS = /^(?:>>?|>\||&>>?|<>)$/u;
const TARGET_VERBS = new Set(['rm', 'rmdir', 'unlink', 'shred', 'mv', 'cp', 'ln', 'install', 'tee', 'touch', 'mkdir', 'chmod', 'chown', 'chgrp', 'truncate', 'rsync', 'ditto']);
const LAST_ONLY = new Set(['cp', 'ln', 'install', 'rsync', 'ditto']);
function decodedView(command, ctx, marks = folderMarks([])) {
  const parts = [];
  let unknown = false;
  let linksOut = false;
  const writable = makeWritable(ctx);
  const home = pathFrom('/', (ctx.env ?? process.env).HOME || homedir());
  for (const seg of lexShell(splitHeredocs(command).text).segments) {
    const cmd = commandOf(seg.words);
    const forms = (word) => (word.brace ? expandBraces(word.v) : [word.v])
      .map((v) => v.replace(/^\$\{?(HOME|PWD|TMPDIR|XDG_CONFIG_HOME|XDG_DATA_HOME|XDG_STATE_HOME|XDG_CACHE_HOME)\}?(?=\/|$)/u, (whole, name) => (name === 'HOME' ? home : name === 'PWD' ? pathFrom(ctx.cwd, '.') : (ctx.env ?? process.env)[name] || whole)))
      .map((v) => marks.markWord(v).replace(PUNCT, ' '));
    const words = seg.words.flatMap((word) => {
      const out = /^(?:curl|wget)$/u.test(cmd.program ?? '') ? /^-([oOP])(.+)$/u.exec(word.v) : null;
      return out ? [`-${out[1]}`, ...forms({ ...word, v: out[2] })] : forms(word);
    });
    const redirs = seg.redirs.filter((r) => r.target && !/^<</u.test(r.op)).flatMap((r) => [`${r.fd ?? ''}${r.op}`, ...forms(r.target)]);
    parts.push([...words, ...redirs].join(' '));
    // A write target the guard cannot know before the command runs (`> "$(pwd)/x"`, `rm -rf "$X"`).
    if (seg.redirs.some((r) => WRITE_OPS.test(r.op) && r.target?.dyn)) unknown = true;
    if (TARGET_VERBS.has(cmd.program)) {
      const operands = cmd.args.filter((word) => !word.v.startsWith('-'));
      const targets = LAST_ONLY.has(cmd.program) ? operands.slice(-1) : operands;
      // An expansion may split into more words (`-rf$IFS../x`), so a dynamic flag word counts as a target too.
      if (targets.some((word) => word.dyn) || cmd.args.some((word) => word.dyn && word.v.startsWith('-'))) unknown = true;
      if ((cmd.program === 'rm' || cmd.program === 'rmdir') && operands.some((word) => word.v === '*' || word.v === '.*')) unknown = true;
      // A link made in this command to a place outside the writable roots: a later step may write through it.
      // A symbolic link's relative source is read from the folder the link sits in.
      if (cmd.program === 'ln' && operands.length > 1) {
        const dest = resolve(ctx.cwd, expandHome(operands.at(-1).v, home));
        let from = ctx.cwd;
        if (cmd.args.some((word) => /^-[A-Za-z]*s|^--symbolic$/u.test(word.v))) from = existsSync(dest) && statSync(dest).isDirectory() ? dest : dirname(dest);
        if (operands.slice(0, -1).some((word) => !word.dyn && !writable(resolve(from, expandHome(word.v, home))))) linksOut = true;
      }
    }
  }
  return { text: parts.join(' ; '), unknown, linksOut };
}

// Whether the command sets one of the names `decodedView` fills in and uses it: `PWD=docs; rm -rf $PWD/x`.
const FOLDER_NAMES = 'HOME|PWD|TMPDIR|XDG_CONFIG_HOME|XDG_DATA_HOME|XDG_STATE_HOME|XDG_CACHE_HOME';
const SETS_FOLDER = new RegExp(`(?:^|[\\s;&|(])(${FOLDER_NAMES})\\+?=[^\\s;&|]*[ \\t]*(?:[;\\n&|)]|$)|\\b(?:export|read|for|declare|typeset|local|unset|printf[ \\t]+-v)\\b[^;\\n&|]*\\b(${FOLDER_NAMES})\\b`, 'gu');
const resetsFolderName = (command) => [...command.matchAll(SETS_FOLDER)].some(([, a, b]) => new RegExp(`\\$\\{?${a ?? b}\\b`, 'u').test(command) || /~/u.test(command) && (a ?? b) === 'HOME');

/** The one rule a shell command breaks, or null. `ctx`: `{ cwd, root, roots, charter, env }`. */
export function zeroTouchShell(given, ctx, depth = 0) {
  const command = drivesSpelled(given);
  if (depth === 0 && !ctx.spelledOut) {
    const once = { ...ctx, spelledOut: true };
    const here = folderSpelled(command, ctx.cwd);
    const files = spelledOut(here, ctx.cwd, ctx.root);
    return zeroTouchShell(here, once) ?? (files === null ? null : zeroTouchShell(files, once));
  }
  if (depth === 0) {
    // Every plain form must pass; one the rules cannot read whole ends it before any other parse.
    const forms = plainForms(command);
    if (forms.some((form) => Buffer.byteLength(form) > MAX_GUARD_BYTES)) return RULE.tooLong;
    // One tool call, one budget for what its scripts start.
    // A plain form drops the strings of inline code, and one of them may name a file this command writes and then runs.
    const { text: outer, bodies } = splitHeredocs(command);
    const code = [...bodies, ...quotedCode(outer)].filter(({ feeder }) => feeder === 'code');
    const inline = new Set(code.flatMap(({ body }) => [...body.matchAll(STRING_LITERAL)].map(([, , text]) => baseName(text))));
    const started = { depth: 0, inline, budget: { count: 0, until: Date.now() + MAX_STARTED_MS } };
    // A target that is known only because a name was filled in: a delete there must stay in the project.
    const filled = forms.some((form) => form !== command) && command.length <= 4 * MAX_GUARD_BYTES && decodedView(command, ctx).unknown;
    const judge = (more) => {
      for (const form of forms) {
        const rule = zeroTouchShell(form, { ...ctx, filled, started, ...more }, 1);
        if (rule) return rule;
      }
      return null;
    };
    const rule = judge({});
    if (rule || (forms.length === 1 && forms[0] === command)) return rule;
    // Only the plain forms may run: then a shell script they run is read line by line like a typed command.
    return zeroTouchShell(command, { ...ctx, started }, 1) ? judge({ readScripts: true }) : null;
  }
  return zeroTouchOne(command, ctx, depth);
}
function zeroTouchOne(command, ctx, depth = 0) {
  if (Buffer.byteLength(command) > MAX_GUARD_BYTES) return RULE.tooLong;
  const text = deniedByText(command, ctx);
  if (text) return text;
  const home = pathFrom('/', (ctx.env ?? process.env).HOME || homedir());
  const commit = commitRule(command, ctx, home);
  if (commit) return commit;
  // A shell body (`bash -c`, `eval`, a here-doc fed to a shell) meets the path rules too.
  if (depth < 4) {
    const { text: outer, bodies } = splitHeredocs(command);
    for (const { feeder, body } of [...bodies, ...quotedCode(outer)]) {
      if (feeder !== 'shell') continue;
      for (const form of plainForms(body)) {
        const rule = zeroTouchShell(form, ctx, depth + 1);
        if (rule) return rule;
      }
    }
  }
  const marks = folderMarks([ctx.root, ctx.cwd]);
  const marked = marks.mark(command);
  const view = decodedView(pathLineOut(command), ctx, marks);
  const raw = pathWords(marked, ctx.cwd, home, marks);
  const decoded = pathWords(view.text, ctx.cwd, home, marks);
  const all = [...raw.all, ...decoded.all];
  if (all.some((path) => secretReason(path, ctx))) return RULE.secret;
  if (!canWrite(command) && !canWrite(view.text)) return null;
  if (view.unknown || view.linksOut || resetsFolderName(pathLineOut(command))) return RULE.unchecked;
  const writable = makeWritable(ctx);
  if (ctx.filled) {
    const inProject = makeWritable({ ...ctx, noTemps: true });
    if ([...raw.deletes, ...decoded.deletes].some((path) => !inMadeFolder(path) && !inProject(path))) return RULE.outside;
  }
  const writes = [marked, view.text].flatMap((form) => pathWords(lookless(pathLineOut(variablesRead(form))), ctx.cwd, home, marks).writes);
  for (const path of writes.filter((p) => !insidePlugin(p))) {
    const rule = writeRule(path, ctx, writable);
    if (rule) return rule;
  }
  for (const path of [...raw.moves, ...decoded.moves].filter((p) => !insidePlugin(p))) {
    const rule = moveRule(path, ctx, writable);
    if (rule) return rule;
  }
  return null;
}

/** The one rule a file-tool target breaks, or null. */
export function zeroTouchWrite(target, ctx) {
  const abs = resolve(ctx.cwd, target);
  if (secretReason(abs, ctx)) return RULE.secret;
  return writeRule(abs, ctx, makeWritable(ctx));
}
