import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { UNKNOWN } from './code-tokens.mjs';
import { Script, Unread, known, unread } from './code-values.mjs';

// The programs a script starts, for the zero-touch guard: JavaScript with node's child_process, Python with subprocess,
// `os.system` and `os.popen`. A check that runs `git status` or ffmpeg is an ordinary step, so each start is written as the
// shell command it amounts to and zero-touch.mjs judges that command as if it had been typed.
//
// This file judges nothing. What it cannot know in a command is `$UNKNOWN`, which the rules read as any other expansion;
// a script it cannot follow gives null, and the guard then refuses it as before.

const MAX_CODE = 300_000;
const MAX_COMMANDS = 60;
/** How much code one tool call may have read here; past it every further script counts as unread. */
export const MAX_CALL_CODE = 800_000;

const PYTHON = /^python[\d.]*$/u;
const NODE = new Set(['node', 'nodejs', 'bun', 'tsx', 'ts-node', 'deno']);
const SHELL = /^(?:ba|z|da|k)?sh$/u;
const baseName = (word) => String(word ?? '').split('/').at(-1);
const runsFiles = (program) => PYTHON.test(program) || NODE.has(program) || SHELL.test(program) || /^(?:perl|ruby|php|lua\w*|osascript)$/u.test(program);
const isMake = (program) => program === 'make' || program === 'gmake';
const runsPackage = (program) => ['npm', 'pnpm', 'yarn', 'bun'].includes(program) || isMake(program);

// --- which names start a program ---------------------------------------------------------------------------------

const JS_STARTS = new Set(['exec', 'execSync', 'execFile', 'execFileSync', 'spawn', 'spawnSync', 'fork']);
const PY_STARTS = new Set(['run', 'call', 'check_call', 'check_output', 'Popen', 'getoutput', 'getstatusoutput']);
const PY_PARTS = new Set([...PY_STARTS, 'PIPE', 'DEVNULL', 'STDOUT', 'CalledProcessError', 'TimeoutExpired', 'CompletedProcess', 'SubprocessError']);
// Names through which a script can start a program, or reach one at run time, that are not followed here.
const JS_HIDES = new Set(['eval', 'Function', 'child_process', 'globalThis', 'global', 'mainModule', 'getBuiltinModule', 'execve', 'binding', 'internalBinding', 'dlopen',
  'Reflect', 'Proxy', 'Bun', 'Deno', 'vm', 'Worker', 'createRequire', '_load']);
const PY_HIDES = /^(?:system|popen\w*|exec(?:file|[lv]\w*)?|spawn\w*|posix_spawn\w*|fork\w*|eval|compile|subprocess|pty|getattr|setattr|vars|globals|locals|importlib|runpy|ctypes|builtins|multiprocessing|create_subprocess\w*|subprocess_\w+|__\w+__)$/u;
const PLAIN_DUNDER = /^__(?:name|file|doc|version|init|main|future|class|dict|enter|exit)__$/u;
// Packages that start programs, or run git, by themselves.
const PY_PACKAGES = new Set(['pexpect', 'ptyprocess', 'plumbum', 'sh', 'git', 'dulwich', 'pygit2', 'fabric', 'invoke', 'paramiko']);
const CHILD_PROCESS = /^(?:node:)?child_process$/u;
const JS_PACKAGES = /^(?:node:)?(?:child_process|vm|worker_threads|module|cluster|repl|inspector)$|^(?:execa|shelljs|cross-spawn|zx)(?:\/|$)/u;

// The calls that start a program, `{ at, open, how }`, `how` the name child_process or subprocess gives it, or `helper` for a
// function of another project file, which may start what it is handed (`run('git', ['push'])`).
function findCalls(script) {
  const { tokens, python } = script;
  const starts = new Map();
  const modules = new Set();
  const helpers = new Set();
  const seen = new Set();
  // `import { a as b } from '…'`, `const { a: b } = require('…')`: the last token of what a module's text is bound to.
  const boundBefore = (at) => {
    if (script.word(at - 1, 'from')) return at - 2;
    return script.word(at - 2, 'require') && script.is(at - 1, '(') && script.is(at + 1, ')') && script.is(at - 3, '=') ? (script.is(at + 2, '.') ? null : at - 4) : null;
  };
  const jsImport = (at) => {
    const text = tokens[at].v;
    const last = boundBefore(at);
    if (JS_PACKAGES.test(text)) {
      if (!CHILD_PROCESS.test(text) || last === null) unread();
      // `import * as cp from …`, `import cp from …`, `const cp = require(…)`
      if (script.word(last) && ['as', 'import', 'const'].includes(tokens[last - 1].v)) {
        modules.add(tokens[last].v);
        seen.add(last);
        return;
      }
      if (!script.is(last, '}') || script.is(tokens[last].pair - 1, ',')) unread();
      for (const [from, to] of script.inside(tokens[last].pair)) {
        const renamed = to === from + 3 && (script.word(from + 1, 'as') || script.is(from + 1, ':'));
        if ((to !== from + 1 && !renamed) || !JS_STARTS.has(tokens[from].v)) unread();
        starts.set(tokens[to - 1].v, tokens[from].v);
        seen.add(from).add(to - 1);
      }
    } else if (/^[./]/u.test(text) && last !== null) {
      for (let from = script.is(last, '}') ? tokens[last].pair : last; from <= last; from += 1) if (script.word(from) && !['as', 'default'].includes(tokens[from].v)) helpers.add(tokens[from].v);
    }
  };
  const pythonImport = (at) => {
    const end = script.lineEnd(at);
    if (PY_PACKAGES.has(tokens[at + 1]?.v)) unread();
    if (script.word(at, 'import')) {
      for (const [from, to] of script.split(at + 1, end)) {
        if (tokens[from].v !== 'subprocess') continue;
        if (to !== from + 1 && !(to === from + 3 && script.word(from + 1, 'as'))) unread();
        modules.add(tokens[to - 1].v);
        seen.add(from).add(to - 1);
      }
      return;
    }
    let names = at + 1;
    while (names < end && !script.word(names, 'import')) names += 1;
    const [first, last] = script.is(names + 1, '(') ? [names + 2, tokens[names + 1].pair] : [names + 1, end];
    const whole = script.word(at + 1, 'subprocess') && names === at + 2;
    if (whole) seen.add(at + 1);
    for (const [from, to] of script.split(first, last)) {
      if (!whole) {
        helpers.add(tokens[to - 1].v);
        continue;
      }
      const renamed = to === from + 3 && script.word(from + 1, 'as');
      if ((to !== from + 1 && !renamed) || !PY_PARTS.has(tokens[from].v)) unread();
      seen.add(from).add(to - 1);
      if (PY_STARTS.has(tokens[from].v)) starts.set(tokens[to - 1].v, tokens[from].v);
    }
  };
  tokens.forEach((token, at) => {
    if (python && token.k === 'id' && ['import', 'from'].includes(token.v) && script.lineStart(at) === at) pythonImport(at);
    else if (!python && token.k === 'str') jsImport(at);
  });

  const calls = [];
  const callOf = (at, open, how) => {
    if (!script.is(open, '(')) unread();
    calls.push({ at, open, how });
  };
  const literalOnly = (range) => range && range[1] === range[0] + 1 && tokens[range[0]].k === 'str' && !tokens[range[0]].v.includes(UNKNOWN);
  const pythonName = (at, name, member) => {
    if (modules.has(name) && !member) {
      const what = tokens[at + 2]?.v;
      if (!script.is(at + 1, '.') || !PY_PARTS.has(what)) unread();
      seen.add(at + 2);
      if (PY_STARTS.has(what)) callOf(at, at + 3, what);
    } else if (name === 'os' && script.is(at + 1, '.') && ['system', 'popen'].includes(tokens[at + 2]?.v)) {
      seen.add(at + 2);
      callOf(at, at + 3, 'getoutput');
    } else if (!member && starts.has(name)) callOf(at, at + 1, starts.get(name));
    else if (!member && helpers.has(name)) helperCall(at);
    else if (PY_HIDES.test(name) && !pythonPlain(at, name, member)) unread();
  };
  const pythonPlain = (at, name, member) => {
    if (PLAIN_DUNDER.test(name)) return true;
    const owner = tokens[at - 2]?.v;
    if (name === 'importlib') return script.is(at + 1, '.') ? ['util', 'metadata', 'resources', 'machinery'].includes(tokens[at + 2]?.v) : script.word(at - 1, 'import') && script.lineEnd(at) === at + 1;
    if (member) return (name === 'compile' && owner === 're') || (name === 'system' && owner === 'platform');
    // `getattr(args, 'name')` with its name written out.
    if (!['getattr', 'setattr'].includes(name) || !script.is(at + 1, '(')) return false;
    const written = script.inside(at + 1)[1];
    return literalOnly(written) && /^\w+$/u.test(tokens[written[0]].v) && !PY_HIDES.test(tokens[written[0]].v);
  };
  const jsName = (at, name, member) => {
    // `{ spawnSync: fake }` names a key; `ok ? spawnSync : null` hands the program starter on.
    const key = script.is(at + 1, ':') && script.is(script.around[at], '{') && (script.is(at - 1, '{') || script.is(at - 1, ','));
    if (!member && modules.has(name) && !key) {
      if (!script.is(at + 1, '.') || !JS_STARTS.has(tokens[at + 2]?.v)) unread();
      seen.add(at + 2);
      callOf(at, at + 3, tokens[at + 2].v);
    } else if (!member && starts.has(name) && !key) callOf(at, at + 1, starts.get(name));
    else if (key) return;
    // child_process comes in only by the names read above; `/x/.exec(text)` is no start.
    else if ((JS_STARTS.has(name) && name !== 'exec' && !starts.has(name)) || (name === 'exec' && !member && script.is(at + 1, '('))) unread();
    else if (!member && helpers.has(name)) helperCall(at);
    else if (JS_HIDES.has(name) && !(name === 'globalThis' && script.is(at + 1, '.'))) unread();
    else if (name === 'constructor' && member && (script.is(at + 1, '(') || (script.is(at + 1, '.') && !script.word(at + 2, 'name')))) unread();
    else if (name === 'process' && script.is(at + 1, '[')) unread();
    else if ((name === 'require' || name === 'import') && !member && script.is(at + 1, '(')) {
      const wanted = script.inside(at + 1);
      if (!(wanted.length === 1 && literalOnly(wanted[0])) && !(name === 'import' && byPath(at + 1))) unread();
    } else if (name === 'require' && !member && !script.is(at + 1, '.')) unread();
  };
  // A module file named by its path (`pathToFileURL(file)` in a dynamic import) is read no more than a static import is.
  const byPath = (open) => tokens.slice(open, tokens[open].pair).some(({ k, v }) => (k === 'str' ? /\/|\.[cm]?js$/u.test(v) && !JS_PACKAGES.test(v) && !/^(?:node|data):/u.test(v) : v === 'pathToFileURL' || v === 'href'));
  const helperCall = (at) => {
    const open = script.is(at + 1, '(') ? at + 1 : script.is(at + 1, '.') && script.is(at + 3, '(') ? at + 3 : null;
    if (open !== null) calls.push({ at, open, how: 'helper' });
  };
  tokens.forEach(({ k, v }, at) => {
    if (k === 'id' && !seen.has(at)) (python ? pythonName : jsName)(at, v, script.member(at));
  });
  return calls;
}

// --- what a call starts ------------------------------------------------------------------------------------------

const NOWHERE_KNOWN = { open: true, says: '' };
const MANY = { open: true, many: true };
const TEXT_CALLS = new Set(['exec', 'execSync', 'getoutput', 'getstatusoutput']);
// Programs a helper may be handed, or be named after (`runGit('push')`).
const NAMED_AFTER = new Set(['git', 'gh', 'npm', 'pnpm', 'yarn', 'npx', 'cargo', 'twine', 'docker', 'sudo']);
const HANDED = new Set([...NAMED_AFTER, 'doas', 'security', 'printenv', 'env', 'pass', 'op', 'aws', 'gcloud', 'vault', 'defaults', 'rm', 'curl', 'wget', 'scp', 'rsync']);
const isHanded = (word) => HANDED.has(baseName(word)) || SHELL.test(baseName(word));

// A start is `{ words }` or `{ line }` (shell text), with `where` it runs (null: here) and, for a line, the string tokens
// it was `made` of.
const asLine = (values, where) => ({ line: values.map((value) => value.text ?? UNKNOWN).join(' '), made: values.flatMap((value) => value.made ?? []), where });

function pythonStart(script, { open, how }, frame, moved) {
  const { ranges, byName, values } = script.given(open, frame);
  if (byName.has('executable') || byName.has('preexec_fn') || ranges.length > 1) unread();
  const cwd = byName.get('cwd');
  const where = cwd && cwd.says !== 'None' ? cwd : moved;
  const first = byName.get('args') ?? values[0] ?? unread();
  const shell = byName.get('shell');
  if (TEXT_CALLS.has(how) || (shell && shell.says !== 'False')) return [asLine(first.list ?? [first], where)];
  return [{ words: first.list ?? [first], where }];
}

function nodeStart(script, { open, how }, frame, moved) {
  const { ranges, values } = script.given(open, frame);
  const { tokens } = script;
  const isObject = ([from]) => script.is(from, '{');
  const list = ranges[1] && !isObject(ranges[1]) ? script.value(...ranges[1], frame) : null;
  const first = values[0] ?? unread();
  // The options: an object written here, or one that is not seen and may hold a folder and `shell`.
  let where = moved;
  let hidden = false;
  let shell = false;
  for (const [from, to] of ranges.slice(list?.list ? 2 : 1)) {
    if (!isObject([from])) {
      if (script.value(from, to, frame).none) continue;
      hidden = true;
      where = NOWHERE_KNOWN;
      continue;
    }
    for (const [start, end] of script.inside(from)) {
      const name = tokens[start].v;
      if (script.is(start, '...')) {
        if (script.value(start + 1, end, frame).none) continue;
        hidden = true;
        where = NOWHERE_KNOWN;
      } else if (name === 'cwd') where = script.is(start + 1, ':') ? script.value(start + 2, end, frame) : script.value(start, end, frame);
      else if (name === 'shell') shell = true;
    }
  }
  if (TEXT_CALLS.has(how)) return shell ? unread() : [asLine(first.list ?? [first], where)];
  const more = list?.list ?? (list && !list.none ? [MANY] : []);
  if (shell) return [asLine([first, ...more], where)];
  const words = how === 'fork' ? [{ text: 'node' }, first, ...more] : [first, ...more];
  // With `shell` perhaps set in options not seen here, the words are judged as shell text too.
  return hidden && how !== 'fork' ? [{ words, where }, asLine(words, where)] : [{ words, where }];
}

// What a helper is handed, when it reads as a command: `git(['push'])`, `run('npm', ['publish'])`, `run('git push')`.
function helperStart(script, { open }, frame) {
  const words = script.given(open, frame).values.flatMap((value) => value.list ?? [value]);
  const name = script.tokens[open - 1].v;
  const first = words[0]?.text ?? '';
  if (isHanded(name)) return [{ words: [{ text: name }, ...words], where: null }];
  const after = name.split(/_|(?=[A-Z])/u).map((part) => part.toLowerCase()).find((part) => NAMED_AFTER.has(part));
  if (after && /^-|^[a-z][a-z-]*$/u.test(first) && !isHanded(first)) return [{ words: [{ text: after }, ...words], where: null }];
  if (!isHanded(first.split(' ')[0])) return [];
  return [first.includes(' ') ? asLine([words[0]], null) : { words, where: null }];
}

// --- the shell command for a start --------------------------------------------------------------------------------

const asWord = (text) => (/^[\w./:=@%+,-]+$/u.test(text) ? text : `"${text.replace(/["\\`]|\$(?!UNKNOWN)/gu, '\\$&')}"`);
const say = (value) => (value.text !== undefined ? asWord(value.text) : value.many ? UNKNOWN : `"${UNKNOWN}"`);

// What git may do in a repository the script made itself, and the settings it may give on the way.
const IN_OWN_REPO = new Set(['add', 'commit', 'config', 'checkout', 'switch', 'branch', 'tag', 'merge', 'rm', 'mv', 'reset', 'update-ref', 'worktree', 'stash']);
const OWN_SETTING = /^(?:user\.(?:name|email)|commit\.gpgsign|init\.defaultBranch|core\.autocrlf)=/iu;
// A git start as `{ verb, rest, where }`: `-C` read as the folder, harmless `-c` settings passed over.
function gitOf({ words, where }) {
  if (!words || baseName(words[0]?.text) !== 'git') return null;
  let at = 1;
  let folder = where;
  let moved = false;
  for (; at < words.length; at += 2) {
    if (words[at].text === '-C' && words[at + 1] && !words[at + 1].many) {
      folder = words[at + 1];
      moved = true;
    } else if (words[at].text !== '-c' || !OWN_SETTING.test(words[at + 1]?.text ?? '')) break;
  }
  return { verb: words[at]?.text ?? '', rest: words.slice(at), where: folder, moved };
}

// Programs that run what their arguments say, and flags whose value is code: an unknown word there is an unknown program.
const RUNS_WORDS = new Set(['ssh', 'osascript', 'make', 'gmake', 'just', 'npx', 'bunx', 'xargs', 'env', 'nohup', 'time', 'nice', 'parallel', 'watch', 'expect',
  'script', 'docker', 'find', 'awk', 'gawk', 'sudo', 'exec', 'command', 'eval']);
const UNKNOWN_CODE = /\s(?:-[A-Za-z]*[ce]|--eval|--print|--exec|--command)[\s=]+"?[^"]*\$UNKNOWN/u;
const READS_PROGRAM = new Set(['ed', 'ex', 'red', 'psql', 'mysql', 'gdb', 'lldb', 'bc', 'm4', 'xargs', 'parallel', 'crontab', 'at', 'batch']);
// Whether a program runs text from its input, which is not followed.
function runsItsInput([first, ...args]) {
  const program = baseName(first);
  const plain = args.filter((word) => !word.startsWith('-'));
  const flag = (letters) => args.some((word) => new RegExp(`^-[A-Za-z]*[${letters}][A-Za-z]*$`, 'u').test(word));
  if (READS_PROGRAM.has(program)) return true;
  if (program === 'sqlite3') return plain.length < 2;
  if (isMake(program)) return /(?:^|\s)(?:-[A-Za-z]*f\s?|--(?:make)?file[= ])-(?:\s|$)/u.test(args.join(' '));
  if (program === 'ssh') return plain.length < 2 || SHELL.test(baseName(plain.at(-1)));
  if (program === 'docker' || program === 'podman') return args.includes('--interactive') || flag('i');
  if (!runsFiles(program)) return false;
  if (args.some((word) => /^(?:-c|-e|-p|--eval|--print|-m|--version)$/u.test(word)) || (SHELL.test(program) && /^-[A-Za-z]*c/u.test(args[0]))) return false;
  return plain.length === 0 || args.includes('-') || args.includes('--interactive') || flag(SHELL.test(program) ? 'si' : 'i');
}

// Programs that show, copy or send what is in a file.
const SHOWS = /(?:^|[\n;|&(]\s*)(?:\S*\/)?(?:cat|tac|nl|head|tail|less|more|bat|[efrz]?grep|rg|sed|g?awk|cut|sort|uniq|jq|yq|diff|cp|mv|install|tar|zip|gzip|base64|xxd|od|hexdump|strings|openssl|curl|wget|scp|rsync|source|\.)\s/u;
const DELETES_TREE = /\brm\s(?:.*\s)?-(?:-recursive|\w*[rR])|\s-delete\b/u;
const WRITES = /write|append|copy|^cp|rename|^mv|move|link|dump|save|extract|unpack|createWriteStream|chmod/iu;
const PY_WRITE_MODE = /^[rbt+]*[wax][bt+]*$/u;

function commandsIn(script, { cwd, loads, secret }) {
  const { tokens, python } = script;
  const calls = findCalls(script);
  if (calls.some(({ how }) => how !== 'helper')) refuseLoaders(script, loads);
  const moved = tokens.some(({ k, v }) => k === 'id' && (v === 'chdir' || v === 'fchdir')) ? NOWHERE_KNOWN : null;
  const read = python ? pythonStart : nodeStart;
  const pending = [];
  for (const call of calls) {
    for (const frame of script.frames(call.at)) pending.push(...(call.how === 'helper' ? helperStart : read)(script, call, frame, moved));
    if (pending.length > 4 * MAX_COMMANDS) unread();
  }

  // Repositories the script makes: `git init` in a folder that has none yet.
  const own = new Set();
  for (const start of pending) {
    const git = gitOf(start);
    if (git?.verb !== 'init') continue;
    const folder = git.rest.slice(1).filter((word) => !word.text?.startsWith('-')).at(-1) ?? git.where;
    if (!folder?.text || !existsSync(join(resolve(cwd ?? '/', folder.text), '.git'))) own.add(script.identity(folder));
  }
  own.delete('');

  const found = new Set();
  const add = (command) => {
    found.add(command);
    if (found.size > MAX_COMMANDS) unread();
  };
  // Files a start runs, each with the strings that name it there.
  const run = new Map();
  let others = false;
  for (const start of pending) {
    const git = gitOf(start);
    if (git && (git.verb === 'init' || (IN_OWN_REPO.has(git.verb) && own.has(script.identity(git.where))))) continue;
    const where = git ? git.where : start.where;
    const words = start.words ?? start.line.split(/\s+/u).filter(Boolean).map((text) => ({ text, made: start.made }));
    if (!words.length) unread();
    const command = start.line ?? (git?.moved ? [words[0], ...git.rest] : words).map(say).join(' ');
    const program = baseName(words[0].text);
    if (/[\0\r]/u.test(command) || UNKNOWN_CODE.test(command) || (RUNS_WORDS.has(program) && command.includes(UNKNOWN))) unread();
    const lines = start.words ? [words.map((word) => word.text ?? UNKNOWN)] : start.line.split(/&&|\|\||[;\n]/u).map((part) => part.split('|')[0].trim().split(/\s+/u));
    if (lines.some(runsItsInput)) unread();
    // Where a recursive delete lands has to be known.
    if (where && where.text === undefined && DELETES_TREE.test(command)) unread();
    // Unknown words in the middle may be options, or none at all: `['cargo', ...flags, 'publish']`.
    if (start.words?.some((word, at) => word.many && at < words.length - 1)) add(words.filter((word) => !word.many).map(say).join(' '));
    // A list the script adds to: what it adds may be there or not.
    if (start.words?.some((word) => word.may?.length)) add(words.flatMap((word) => [...(word.may ?? []), word]).map(say).join(' '));
    add(`${where ? `cd ${say(where)}\n` : ''}${command}`);
    const byPath = words[0].text?.includes('/');
    if (!runsFiles(program) && !runsPackage(program) && !byPath) {
      others = true;
      continue;
    }
    const operands = words.slice(1).filter((word) => !word.text?.startsWith('-'));
    const files = runsFiles(program) ? operands.filter((word, at) => at === 0 || /[./]/u.test(word.text ?? '')) : [words[0]];
    if (runsPackage(program)) files.push({ text: isMake(program) ? 'makefile' : 'package.json' });
    for (const file of files) if (known(file) && baseName(file.text)) run.set(baseName(file.text), [...(run.get(baseName(file.text)) ?? []), ...(file.made ?? [])]);
  }
  refuseRewritten(script, run, others);

  // A word that is not known may be any secret file the script names (`for (const f of ['.env']) cat(f)`).
  const secrets = [...new Set(tokens.filter(({ k, v }) => k === 'str' && v.length < 200 && secret(v)).map(({ v }) => v))].slice(0, 4);
  for (const command of [...found]) {
    if (!SHOWS.test(command) || !command.includes(UNKNOWN)) continue;
    for (const name of secrets) found.add(command.replace(/"\$UNKNOWN"|\$UNKNOWN(?!\w)/gu, () => asWord(name)));
  }
  for (const command of ownWork(script)) found.add(command);
  return [...found];
}

// Refuses a script that may write a file and then run it: the guard would have judged the file as it was before.
function refuseRewritten(script, run, others) {
  const { tokens, python } = script;
  const handedToWrite = (entry) => entry?.uses.some((at) => {
    if (script.is(at + 1, '.') && WRITES.test(tokens[at + 2]?.v ?? '')) return true;
    const open = script.around[at];
    return open > 0 && /^open$|write|append|copy|^cp|rename|link/iu.test(tokens[open - 1].v);
  });
  const nameKept = (at) => {
    const line = script.lineStart(at);
    const name = ['const', 'let', 'var'].includes(tokens[line].v) ? line + 1 : line;
    return script.word(name) && script.is(name + 1, '=') ? script.nameAt(name) : null;
  };
  const writes = others || tokens.some(({ k, v }) => (k === 'id' ? WRITES.test(v) : python && k === 'str' && PY_WRITE_MODE.test(v)));
  for (const [file, made] of run) {
    if (made.some((at) => handedToWrite(nameKept(at)))) unread();
    const names = (piece) => piece === file || (file === 'makefile' && /^(?:GNU)?makefile$/iu.test(piece));
    if (writes && tokens.some(({ k, v }, at) => k === 'str' && !made.includes(at) && v.split(/[\s/'"=<>;&|()]+/u).some(names))) unread();
  }
}

// What the script does itself to a file it names, as the shell command for it: `rmSync('../other')`, `open('.env')`. A file
// whose name is not known is most often one the script made, so it is left out.
const JS_WORK = [[/^(?:rm|rmdir|unlink)(?:Sync)?$/u, 'rm -rf'], [/^(?:readFile(?:Sync)?|createReadStream)$/u, 'cat'], [/^(?:(?:write|append)File(?:Sync)?|createWriteStream)$/u, 'tee'],
  [/^rename(?:Sync)?$/u, 'mv'], [/^(?:cp|copyFile)(?:Sync)?$/u, 'cp -r']];
const PY_WORK = [[/^(?:rmtree|remove|unlink|rmdir)$/u, 'rm -rf'], [/^(?:open|read_text|read_bytes)$/u, 'cat'], [/^write_(?:text|bytes)$/u, 'tee'], [/^(?:move|rename)$/u, 'mv'],
  [/^(?:copy2?|copyfile|copytree)$/u, 'cp -r']];
function ownWork(script) {
  const { tokens, python } = script;
  return tokens.flatMap(({ k, v }, at) => {
    const work = k === 'id' && script.is(at + 1, '(') && (python ? PY_WORK : JS_WORK).find(([names]) => names.test(v))?.[1];
    // `list.remove(x)` deletes no file.
    if (!work || script.word(at - 1, 'def') || (v === 'remove' && !script.word(at - 2, 'os'))) return [];
    const args = script.inside(at + 1).filter(([from]) => !script.is(from + 1, '='));
    // `Path('.env').read_text()`: the file stands before the dot.
    const onPath = python && script.is(at - 1, '.') && /^(?:unlink|rmdir|(?:read|write)_\w+|open)$/u.test(v) && !['os', 'io'].includes(tokens[at - 2].v);
    const files = onPath ? [[script.is(at - 2, ')') ? tokens[at - 2].pair - 1 : at - 2, at - 1]] : args.slice(0, work === 'mv' || work === 'cp -r' ? 2 : 1);
    const forWriting = python && v === 'open' && tokens.slice(at + 2, tokens[at + 1].pair).some((t) => t.k === 'str' && PY_WRITE_MODE.test(t.v));
    // `readFileSync(0)` reads the input, not a file.
    if (files.some(([from]) => tokens[from]?.k === 'num')) return [];
    return script.frames(at).flatMap((frame) => {
      const values = files.map((range) => script.value(...range, frame));
      return values.length && values.every(known) ? [`${forWriting ? 'tee' : work} ${values.map(say).join(' ')}`] : [];
    });
  });
}

// Refuses an environment variable set to something that loads code or changes which programs run (`NODE_OPTIONS`, `PATH`),
// and one whose name is put together at run time.
function refuseLoaders(script, loads) {
  const { tokens, python } = script;
  const nowhere = new Map();
  const computedName = (from, to) => {
    const name = script.value(from, to, nowhere);
    if (!known(name) || loads(name.text, UNKNOWN)) unread();
  };
  const harmless = (name, from, to) => {
    const spelled = tokens.slice(from, to).map(({ v }) => v).join('');
    if (['undefined', 'None'].includes(spelled) || [`process.env.${name}`, `process.env[${name}]`, `os.environ[${name}]`, `os.environ.get(${name})`].includes(spelled)) return true;
    const value = script.value(from, to, nowhere);
    return known(value) && (['', '/dev/null'].includes(value.text) || !loads(name, value.text));
  };
  tokens.forEach(({ k, v, pair }, at) => {
    if (k === 'op' || k === 'num') return;
    if (/^(?:env|environ)$/iu.test(v)) {
      const next = at + 1;
      if (script.is(next, '[') && script.is(tokens[next].pair + 1, '=') && tokens[next + 1].k !== 'str') computedName(next + 1, tokens[next].pair);
      if ((script.is(next, ':') || script.is(next, '=')) && script.is(next + 1, '{')) {
        for (const [from] of script.inside(next + 1)) {
          if (!python && script.is(from, '[')) computedName(from + 1, tokens[from].pair);
          else if (python && script.word(from) && script.is(from + 1, ':')) computedName(from, from + 1);
        }
      }
    }
    if (!/^\w+$/u.test(v) || !loads(v, UNKNOWN)) return;
    // `NAME: value`, `env.NAME = value`, `f(NAME=value)`, `env['NAME'] = value`, `setdefault('NAME', value)`.
    const inCall = script.is(at - 1, '(') || script.is(at - 1, ',');
    let from = null;
    if (script.is(at + 1, ':') || (script.is(at + 1, '=') && (script.member(at) || (python && inCall)))) from = at + 2;
    else if (k === 'str' && script.is(at + 1, ']') && script.is(at + 2, '=')) from = at + 3;
    else if (k === 'str' && script.is(at - 1, '(') && script.is(at + 1, ',') && !['get', 'getenv', 'pop', 'has'].includes(tokens[at - 2]?.v)) from = at + 2;
    if (from !== null && !harmless(v, from, valueEnd(script, from))) unread();
  });
}
function valueEnd(script, from) {
  let at = from;
  while (at < script.tokens.length && !script.is(at, ',') && !script.is(at, ';') && !(script.tokens[at].pair < at)) {
    if (at > from && script.tokens[at].first && !script.is(at, '+') && !script.is(at - 1, '+')) break;
    at = Math.max(at, script.tokens[at].pair ?? 0) + 1;
  }
  return at;
}

/**
 * The shell commands a script starts, or null when one cannot be read. `runner` is the program that runs it, `file` and
 * `cwd` where it stands and runs; `loads(name, value)` says whether an environment variable makes a program load or run
 * something else, `secret(path)` whether a path is a secret file; `call` is one object per tool call, for its share of code.
 */
export function startedCommands(source, runner, { file = null, cwd = null, loads = () => false, secret = () => false, call = {} } = {}) {
  const python = PYTHON.test(runner);
  if ((!python && !NODE.has(runner)) || source.length > MAX_CODE) return null;
  // One call is judged in several forms, and a script may start another more than once.
  call.read ??= new Map();
  const key = [runner, file, cwd, source].join('\0');
  if (call.read.has(key)) return call.read.get(key);
  call.code = (call.code ?? 0) + source.length;
  let commands = null;
  try {
    const script = call.code > MAX_CALL_CODE ? null : Script.read(source, python, { file, cwd });
    commands = script && commandsIn(script, { cwd, loads, secret });
  } catch (e) {
    if (!(e instanceof Unread) && !(e instanceof RangeError)) throw e;
  }
  call.read.set(key, commands);
  return commands;
}
