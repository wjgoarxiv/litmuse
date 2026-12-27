import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { readTokens } from './code-tokens.mjs';

// The plain meaning of a shell command, for the zero-touch guard. The guard's rules read text, so an edit that only
// writes the words `git push` into a document, or a loop over plain folder names, looked like the real thing. This file
// says the same command more plainly: text that is only written is left out, a name that can only be one plain word is
// that word, and a look at one git setting is a look. The rules in zero-touch.mjs then judge every form it gives.
//
// It decides nothing. A command it cannot follow to the end comes back as it was typed.

const baseName = (word) => String(word ?? '').split('/').at(-1);
const cut = ({ start, end }, put = '') => ({ start, end, put });
function applied(text, edits) {
  let out = text;
  for (const { start, end, put } of [...edits].sort((a, b) => b.start - a.start)) out = out.slice(0, start) + put + out.slice(end);
  return out;
}

// --- the command line as steps ---------------------------------------------------------------------------------

const BLANK = /(?:[ \t]|\\\n)+/y;
const COMMENT = /#[^\n]*/y;
const DOC = /<<(-?)[ \t]*(?:'([A-Za-z_]\w*)'|"([A-Za-z_]\w*)"|([A-Za-z_]\w*))(?=[\s;&|)>]|$)/y;
const REDIRECT = /(?:\d+|&)?(?:>>|>\||<>|[<>]&|[<>])(?![<(])/y;
const OPERATOR = /\n|&&|\|\||\|&|;;|[;&|()]/y;
const SINGLE = /'([^']*)'/y;
const NAME = /\$(?:([A-Za-z_]\w*)|\{([A-Za-z_]\w*)\})/y;
const SPECIAL = /\$(?![({'"[\w])|\$\d/y;
const BARE = /[^\s'"\\$`<>;&|()]+/y;

// Splits a command into steps, `{ words, redirects, docs, before, after, level, start, end }`: `before` and `after` are the
// operators around a step, `level` counts the parentheses it stands in. A word is `{ text, start, end, pieces, names }`,
// `pieces` one letter per quoted (`q`) or bare (`b`) piece. null at anything not followed here: a substitution, a
// here-string, `$'…'`, an open quote, a function, a glob qualifier.
function readSteps(command) {
  if (/[\0\r]/u.test(command)) return null;
  const steps = [];
  const names = [];
  let at = 0;
  let level = 0;
  let before = '';
  let waiting = [];
  let word = null;
  let redirect = null;
  const blank = () => ({ words: [], redirects: [], docs: [] });
  let step = blank();
  const take = (pattern) => {
    pattern.lastIndex = at;
    const found = pattern.exec(command);
    if (found) at += found[0].length;
    return found;
  };
  const piece = (kind, text, start) => {
    word ??= { text: '', start, end: start, pieces: '', names: 0 };
    word.text += text;
    word.pieces += kind;
    word.end = at;
  };
  const endWord = () => {
    if (word && redirect) step.redirects.push({ ...redirect, target: word });
    else if (word) step.words.push(word);
    if (word) redirect = null;
    word = null;
  };
  const endStep = (after) => {
    endWord();
    const parts = [...step.words, ...step.redirects.map((r) => r.target), ...step.docs.map((d) => d.marker)];
    if (parts.length) {
      steps.push({ ...step, before, after, level, start: Math.min(...parts.map((p) => p.start)), end: Math.max(...parts.map((p) => p.end)) });
      for (const doc of step.docs) doc.step = steps.at(-1);
    }
    // A line break after `&&` does not end the chain.
    if (parts.length || after !== '\n' || !before) before = after;
    step = blank();
  };
  const name = () => {
    const start = at;
    const found = take(NAME);
    if (!found) return Boolean(take(SPECIAL)) && (piece('b', '$', start), word.names += 1, true);
    piece('b', found[0], start);
    word.names += 1;
    // zsh reads `$p:h` and `$p[1]` as more than the name.
    names.push({ name: found[1] ?? found[2], start, end: at, more: /^(?::[A-Za-z]|\[)/u.test(command.slice(at, at + 2)) });
    return true;
  };
  const doubleQuoted = () => {
    const start = at;
    let text = '';
    at += 1;
    piece('q', '', start);
    while (command[at] !== '"') {
      const ch = command[at];
      if (ch === undefined || ch === '`' || (ch === '\n' && waiting.length)) return false;
      if (ch === '$') {
        word.text += text;
        text = '';
        const { pieces } = word;
        if (!name()) return false;
        word.pieces = pieces;
      } else if (ch === '\\' && /[$`"\\\n]/u.test(command[at + 1] ?? '')) {
        text += command[at + 1] === '\n' ? '' : command[at + 1];
        at += 2;
      } else {
        text += ch;
        at += 1;
      }
    }
    at += 1;
    word.text += text;
    word.end = at;
    return true;
  };
  // The bodies of the here-docs a line opened, each up to its own end line.
  const bodies = () => {
    for (const doc of waiting) {
      doc.start = at;
      for (;;) {
        if (at >= command.length) return false;
        const stop = command.indexOf('\n', at);
        const line = command.slice(at, stop < 0 ? command.length : stop);
        const start = at;
        at = stop < 0 ? command.length : stop + 1;
        if ((doc.tabs ? line.replace(/^\t+/u, '') : line) !== doc.delimiter) continue;
        doc.end = start;
        doc.after = at;
        break;
      }
    }
    waiting = [];
    return true;
  };
  while (at < command.length) {
    const start = at;
    const ch = command[at];
    if (take(BLANK)) endWord();
    else if (!word && ch === '#') {
      // Where comments are off, a quote or a marker in one would count.
      if (/['"\\<$;&|()]/u.test(take(COMMENT)[0])) return null;
    } else if (ch === '<' && command[at + 1] === '<') {
      endWord();
      const found = take(DOC);
      if (!found || redirect) return null;
      const doc = { tabs: found[1] === '-', quoted: found[4] === undefined, delimiter: found[2] ?? found[3] ?? found[4], marker: { start, end: at } };
      step.docs.push(doc);
      waiting.push(doc);
    } else if ((!word || !/[\d&]/u.test(ch)) && take(REDIRECT)) {
      endWord();
      if (redirect) return null;
      redirect = { op: command.slice(start, at) };
    } else if (take(OPERATOR)) {
      const op = command.slice(start, at);
      if (op === '(' && (word || step.words.length || command[at] === '(')) return null;
      endStep(op);
      if (op === '(') level += 1;
      if (op === ')') level -= 1;
      if (op === '\n' && !bodies()) return null;
    } else if (ch === "'") {
      const found = take(SINGLE);
      if (!found || (waiting.length && found[1].includes('\n'))) return null;
      piece('q', found[1], start);
    } else if (ch === '"') {
      if (!doubleQuoted()) return null;
    } else if (ch === '\\') {
      if (command[at + 1] === undefined) return null;
      at += 2;
      piece('b', command[at - 1], start);
    } else if (ch === '$') {
      if (!name()) return null;
    } else {
      const found = take(BARE);
      if (!found) return null;
      piece('b', found[0], start);
    }
  }
  if (waiting.length || redirect && !word) return null;
  endStep('');
  return { steps, names, docs: steps.flatMap((s) => s.docs) };
}

const LEADS = new Set(['do', 'then', 'else', 'elif', 'if', 'while', 'until', '!', '{', '}', 'done', 'fi', 'time']);
const commandOf = ({ words }) => words.slice(words.findIndex((w) => !LEADS.has(w.text)) < 0 ? words.length : words.findIndex((w) => !LEADS.has(w.text)));
const SETS = /^([A-Za-z_]\w*)(\+?)=([\s\S]*)$/u;

// --- Python that only works on text and files ------------------------------------------------------------------

const TEXT_MODULES = new Set(['re', 'json', 'sys', 'os', 'pathlib', 'glob', 'fnmatch', 'io', 'datetime', 'time', 'math', 'collections', 'itertools',
  'functools', 'textwrap', 'difflib', 'hashlib', 'shutil', 'tempfile', 'csv', 'statistics', 'string', 'random', 'unicodedata', 'struct', 'zlib', 'base64',
  'enum', 'dataclasses', 'decimal', 'fractions', 'bisect', 'heapq', 'copy', 'pprint', 'html', 'numpy', 'PIL']);
// A name that can reach a program, a secret or another name at run time, wherever it stands in a longer name.
const REACHES_OUT = /system|popen|exec|spawn|fork|startfile|environ|getenv|putenv|eval|compile|import_|getattr|setattr|delattr|globals|locals|^vars$|modules|builtins|breakpoint|pickle|type_hints|dispatch|^help$|^show$|^input$|^__(?!name__$|file__$|init__$|version__$)\w+__$/iu;
const SPLITS = new Set(['split', 'rsplit', 'splitlines', 'partition', 'rpartition']);
const FINDS_FILES = new Set(['glob', 'rglob', 'iglob', 'iterdir', 'walk', 'listdir', 'scandir', 'fnmatch']);

// What the path rules read in a word: a path, or a name that is a secret wherever it lies.
const PATH_WORD = /^[~.]|\/|^id_|\.(?:pem|key|p12|pfx|keystore|jks)$|credentials/iu;
const SECRET_FILE = /(?:^|\/)(?:\.env[\w.-]*|id_\w+|\.netrc|[^/]*\.(?:pem|key|p12|pfx|keystore|jks))$/iu;
const SECRET_PIECE = /\.(?:env|netrc|npmrc|ssh|aws|pem|key|p12|pfx|jks)(?![A-Za-z])|id_(?:rsa|dsa|ecdsa|ed25519)/giu;
const pieces = (text) => text.split(/[^\w./~@+*%:-]+/u).filter(Boolean);
const paths = (text) => pieces(text).filter((p) => PATH_WORD.test(p));

const atHome = (text) => text.replace(/\$(?:HOME\b|\{HOME\})(?=\/)/gu, '~');
/** The paths a Python string holds. `apart`: the code cuts the string up itself, so any part of it may be a path. */
function pathsHeld(string, apart = false) {
  const text = atHome(string);
  if (apart) return [...new Set([...paths(text), ...paths(text.replaceAll(':', ' ')), ...text.match(SECRET_PIECE) ?? []])].join(' ');
  const line = text.trim();
  if (!line.includes('\n')) {
    if (SECRET_FILE.test(line) || /(?:^|\/)\.\.\//u.test(line)) return paths(line).join(' ');
    // One path, its spaces included.
    if (/^(?:~|\.{0,2})\/[\w.~]/u.test(line)) return pieces(line.replace(/["'\\`$]/gu, '')).join(' ');
  }
  // Text with a word that is no path is prose.
  const words = line.replace(/["'\\`$]/gu, '').split(/\s+/u).filter(Boolean);
  return words.every((w) => PATH_WORD.test(w)) ? words.flatMap(paths).join(' ') : '';
}

const is = (token, v) => token?.k === 'op' && token.v === v;
// Tokens back as code on one line each, every string through `say`.
function written(tokens, say) {
  let out = '';
  tokens.forEach((token, at) => {
    if (at > 0 && token.first) out += '\n';
    else if (at > 0 && token.k !== 'op' && tokens[at - 1].k !== 'op') out += ' ';
    // Spaces around `=`: without them the shell rules would read `a="x"` as an assignment and look past it.
    out += token.k === 'str' ? say(token, at) : is(token, '=') ? ' = ' : token.v;
  });
  return out;
}

const CHANGES_FILES = /writ|unlink|remove|rename|mkdir|rmdir|makedirs|rmtree|copy|move|^dump$|save|truncate|touch|chmod|chown|link|utime|tofile|memmap|fileio|fdopen|extract|shutil|tempfile/iu;
const OS_LOOKS = new Set(['path', 'walk', 'listdir', 'scandir', 'stat', 'getcwd', 'sep']);
const PLAIN_OPEN = /^(?:encoding|errors|newline) = ""$/u;

// Whether Python tokens change no file: no name that writes, `os` only to look, `open` without a mode, `replace` only on text.
function onlyLooks(tokens) {
  return tokens.every((token, at) => {
    if (token.k !== 'id') return true;
    const member = is(tokens[at - 1], '.');
    if (CHANGES_FILES.test(token.v)) return false;
    if (token.v === 'os' && !member) return is(tokens[at + 1], '.') ? OS_LOOKS.has(tokens[at + 2]?.v) : tokens[at - 1]?.v === 'import' && tokens[at + 1]?.v !== 'as';
    if (token.v !== 'open' && token.v !== 'replace') return true;
    if (!is(tokens[at + 1], '(')) return false;
    const given = splitAt(tokens, at + 2, tokens[at + 1].pair).map(([a, b]) => written(tokens.slice(a, b), () => '""'));
    if (token.v === 'replace') return member && given.length > 1;
    if (member && tokens[at - 2]?.v !== 'Image' && given.length) return false;
    return given.every((arg) => !arg.startsWith('*')) && given.slice(1).every((arg) => PLAIN_OPEN.test(arg));
  });
}
function splitAt(tokens, from, to) {
  const out = [];
  let start = from;
  for (let at = from; at < to; at += 1) {
    if (tokens[at].pair > at) at = tokens[at].pair;
    else if (is(tokens[at], ',')) { out.push([start, at]); start = at + 1; }
  }
  if (start < to) out.push([start, to]);
  return out;
}

// Whether the code opens a file it does not name in one string, or by a name set once to one string.
function opensUnnamed(tokens) {
  const once = (name) => {
    const sets = tokens.flatMap((t, at) => (t.k === 'id' && t.v === name && t.first && is(tokens[at + 1], '=') ? [at + 2] : []));
    if (sets.length !== 1) return false;
    let end = sets[0];
    while (end < tokens.length && !tokens[end].first && !is(tokens[end], ';')) end += 1;
    return /^(?:""|(?:pathlib\.)?Path\(""\))$/u.test(written(tokens.slice(sets[0], end), () => '""'));
  };
  return tokens.some((token, at) => {
    if (token.k !== 'id' || !is(tokens[at + 1], '(')) return false;
    let target = null;
    if (token.v === 'open' && !is(tokens[at - 1], '.') || token.v === 'Path') target = splitAt(tokens, at + 2, tokens[at + 1].pair)[0] ?? [at, at];
    else if (['write_text', 'write_bytes', 'open'].includes(token.v) && tokens[at - 2]?.k === 'id' && !is(tokens[at - 3], '.')) target = [at - 2, at - 1];
    if (!target) return false;
    const [from, to] = target;
    return to !== from + 1 || (tokens[from].k !== 'str' && !(tokens[from].k === 'id' && once(tokens[from].v)));
  });
}

/**
 * Python that only works on text and files, or null: `{ code, reads, seeks }`. `code` is the program without its prose,
 * `reads` the files it looks at when it changes none, `seeks` whether it may find the files it writes by itself.
 */
function plainPython(source) {
  const tokens = readTokens(source, true);
  if (!tokens) return null;
  const line = (at) => {
    let end = at + 1;
    while (end < tokens.length && !tokens[end].first && !is(tokens[end], ';')) end += 1;
    return end;
  };
  for (const [at, { k, v }] of tokens.entries()) {
    if (k !== 'id') continue;
    if (REACHES_OUT.test(v) && !(v === 'compile' && is(tokens[at - 1], '.') && tokens[at - 2].v === 're')) return null;
    if (v !== 'import') continue;
    const end = line(at);
    if (tokens.slice(at, end).some((t) => is(t, '*'))) return null;
    let from = at;
    while (from > 0 && !tokens[from].first && !is(tokens[from - 1], ';') && !is(tokens[from - 1], ':')) from -= 1;
    const roots = tokens[from].v === 'from' ? [tokens[from + 1]] : splitAt(tokens, at + 1, end).map(([a]) => tokens[a]);
    if (!roots.every((t) => t?.k === 'id' && TEXT_MODULES.has(t.v))) return null;
  }
  // Strings the code cuts up, there or by the name they are kept in: each part can be a path of its own.
  const cutLater = new Set(tokens.flatMap((t, at) => {
    if (t.k !== 'id') return [];
    if (is(tokens[at + 1], '.') && SPLITS.has(tokens[at + 2]?.v)) return [t.v];
    return is(tokens[at - 1], '(') && tokens[at - 2].v === 'loads' ? [t.v] : [];
  }));
  const apart = (at) => {
    let next = at + 1;
    while (is(tokens[next], ')')) next += 1;
    if (is(tokens[next], '.') && SPLITS.has(tokens[next + 1]?.v)) return true;
    if (is(tokens[at - 1], '(') && tokens[at - 2]?.v === 'loads') return true;
    let from = at;
    while (from > 0 && !tokens[from].first && !is(tokens[from - 1], ';')) from -= 1;
    return /^\+?=$/u.test(tokens[from + 1]?.v) && cutLater.has(tokens[from].v);
  };
  const code = written(tokens, (token, at) => JSON.stringify(pathsHeld(token.v, apart(at))));
  let reads = null;
  if (onlyLooks(tokens)) {
    const words = tokens.flatMap((t, at) => (t.k === 'str' ? [...paths(atHome(t.v)), ...(apart(at) ? pathsHeld(t.v, true).split(' ') : [])] : [])).filter((w) => w && !w.startsWith('-'));
    if (words.every((w) => /^[\w./~@+:-]+$/u.test(w))) reads = words.join(' ');
  }
  const has = (test) => tokens.some((t) => t.k === 'id' && test(t.v));
  const takesNames = has((v) => /^(?:loads?|reader|readlines?|argv|stdin)$/u.test(v)) || tokens.some((t, at) => t.v === 'in' && tokens[at + 1]?.v === 'open')
    || tokens.some((t, at) => t.v === 'read' && is(tokens[at + 2], ')') && SPLITS.has(tokens[at + 4]?.v));
  return { code, reads, seeks: has((v) => FINDS_FILES.has(v)) || (takesNames && opensUnnamed(tokens)) };
}

// --- text a command only writes --------------------------------------------------------------------------------

const PYTHON = /^python[\d.]*$/u;
// Programs that take another one's output, or stand beside it, and run none of it.
const PIPE_ENDS = new Set(['grep', 'egrep', 'fgrep', 'head', 'tail', 'wc', 'cut', 'sort', 'uniq', 'tr', 'cat', 'nl', 'column']);
const BYSTANDERS = new Set([...PIPE_ENDS, 'cd', 'mkdir', 'echo', 'printf', 'ls', 'diff', 'cmp', 'touch', 'true', 'test', '[', 'rm', 'cp', 'mv', 'for', 'stat', 'sleep', 'date']);
// git runs hooks, and those live in `.git`, where no step of a run may write.
const GIT_BYSTANDERS = new Set(['status', 'diff', 'log', 'show', 'add', 'commit', 'ls-files', 'rev-parse', 'branch', 'checkout', 'switch', 'restore', 'grep',
  'blame', 'fetch', 'config', 'merge-base', 'remote', 'describe', 'mv', 'rm', 'init', 'apply', 'worktree', 'stash', 'shortlog', 'cat-file', 'ls-tree']);
const SED_LINE = String.raw`(?:\d+|\$|\/[^/]*\/)`;
const SED_PRINTS = new RegExp(`^(?:${SED_LINE}(?:,(?:\\+?\\d+|\\$|\\/[^/]*\\/))?p[;\\s]*)+$`, 'u');
function runsNoFile(words) {
  const [name, ...args] = words.map((w, at) => (at ? w.text : baseName(w.text)));
  const operandsOnly = (list) => list.every((arg) => !/^[-+]/u.test(arg));
  switch (name) {
    case undefined: return true;
    case 'git': return GIT_BYSTANDERS.has(args[args[0] === '-C' ? 2 : 0]);
    case 'sed': return ['-n', '-nE', '-En'].includes(args[0]) && SED_PRINTS.test(args[1] ?? '') && operandsOnly(args.slice(2));
    case 'awk': return !args.some((arg) => /^-(?![Fv])|system|getline|\||@/u.test(arg));
    case 'node': return args[0] === '--check' && operandsOnly(args.slice(1));
    case 'bash': case 'zsh': case 'sh': return args[0] === '-n' && operandsOnly(args.slice(1));
    default: return BYSTANDERS.has(name);
  }
}

// Files a runner reads by itself, whatever its words say.
const READ_UNASKED = /package\.json|makefile|justfile|\.npmrc|\.config\.|conftest/iu;
const TEXT_FILE = /\.(?:md|txt|json|csv|html|css|svg|png)$/iu;
// Whether a step that runs files runs only files the rest of the command does not name, so none it could have written.
function runsOnlyOthers(step, command) {
  const rest = command.slice(0, step.start) + command.slice(step.end);
  if (READ_UNASKED.test(rest)) return false;
  const words = commandOf(step);
  const [program, script] = words.filter((w) => !w.text.startsWith('-'));
  return [...words, ...step.redirects.map((r) => r.target)].every((word) => {
    const text = word.text.replace(/\/+$/u, '');
    if (word.names || /[*?[\]{}]/u.test(text)) return false;
    if (!text || text.startsWith('-') || (word === program && !text.includes('/'))) return true;
    if (program?.text === 'npm' && /^[\w:-]+$/u.test(text)) return true;
    // A document handed to a script is read by it.
    if (/^(?:node|python[\d.]*)$/u.test(program?.text) && word !== script && TEXT_FILE.test(text)) return true;
    // One quoted word can hold a whole command.
    return text.split(/[\s;&|()<>'"=,]+/u).every((part) => !part || !rest.includes(baseName(part)));
  });
}

const MAX_FORMS = 16;
function withoutData(command) {
  const line = readSteps(command);
  if (!line) return command;
  const { steps } = line;
  const wholeDoc = (doc) => [cut(doc.marker), cut({ start: doc.start, end: doc.after })];
  // What a step prints reaches the user or a reader, never a shell.
  const shown = (at) => {
    for (let next = at; steps[next].after.startsWith('|') && steps[next].after !== '||'; next += 1) {
      if (steps[next].after !== '|' || !steps[next + 1] || !PIPE_ENDS.has(baseName(commandOf(steps[next + 1])[0]?.text))) return false;
    }
    return steps[at].level === 0;
  };
  const edits = [];
  const runners = [];
  let seeks = false;
  steps.forEach((step, at) => {
    const words = commandOf(step);
    const program = baseName(words[0]?.text);
    if (program === 'cat' && shown(at)) edits.push(...step.docs.filter((d) => d.quoted).flatMap(wholeDoc));
    if (runsNoFile(words) || words.every((w) => SETS.test(w.text))) return;
    if (PYTHON.test(program) && shown(at)) {
      const args = words.slice(1);
      while (/^-[uBIsSE]+$/u.test(args[0]?.text)) args.shift();
      const [flag, inline] = args;
      const [doc] = step.docs;
      let python = null;
      let place = null;
      if (flag?.text === '-c' && inline?.pieces === 'q' && !inline.names) {
        python = plainPython(inline.text);
        place = { start: flag.start, end: inline.end };
      } else if (step.docs.length === 1 && doc.quoted && (!flag || flag.text === '-')) python = plainPython(command.slice(doc.start, doc.end));
      if (python) {
        seeks ||= python.seeks;
        if (python.reads !== null) edits.push(cut(words[0], 'cat'), ...(place ? [cut(place, python.reads)] : [...(flag ? [cut(flag)] : []), cut(doc.marker, python.reads), cut({ start: doc.start, end: doc.after })]));
        else if (place) edits.push(cut(inline, `'${python.code.replaceAll("'", '')}'`));
        else edits.push(cut(doc, python.code && `${python.code}\n`));
        return;
      }
    }
    runners.push(step);
  });
  if (runners.length > MAX_FORMS || (seeks && runners.length)) return command;
  return runners.every((step) => runsOnlyOthers(step, command)) ? applied(command, edits) : command;
}

// --- names that are one plain word -----------------------------------------------------------------------------

const PLAIN_WORD = /^[\w./@%+:,-]+$/u;
// Programs that can set a name or change how one is read, and those that can run such a program.
const TOUCHES_NAMES = new Set(['eval', 'source', '.', 'read', 'let', 'declare', 'typeset', 'local', 'export', 'readonly', 'unset', 'print', 'mapfile', 'readarray',
  'getopts', 'select', 'set', 'setopt', 'unsetopt', 'shopt', 'emulate', 'trap', 'alias', 'function', 'vared', 'strftime', 'zparseopts', 'zstat', 'zformat',
  'zstyle', 'sysread', 'coproc', 'builtin', 'command', 'noglob']);
// Names the shell sets itself, or splits words by.
const SHELL_OWN = /^(?:IFS|PWD|OLDPWD|SECONDS|S?RANDOM|LINENO|EPOCH\w+|_|FUNCNAME|GROUPS|DIRSTACK|PIPESTATUS|HISTCMD|BASH\w*|COMP_\w+|SHELLOPTS|E?UID|PPID|REPLY|ARGC)$/u;
const BLOCK_END = { fi: ['if'], done: ['while', 'until', 'for'], esac: ['case'], '}': ['{'] };
const BLOCK_START = new Set(Object.values(BLOCK_END).flat());
const IN_ORDER = new Set(['', ';', '\n', '&&']);

// Which plain words each name can be, and from where to where: `{ values, from, to }`, `values` null for a name set twice
// or to anything else. null when the command may set names in a way this does not follow.
function namesOf(steps) {
  const known = new Map();
  const blocks = [];
  const learn = (name, values, from) => {
    const entry = known.has(name) ? { values: null } : { values, from, to: Infinity };
    known.set(name, entry);
    // A name set in a block may never have been set once the block is over.
    blocks.at(-1)?.push(entry);
    return entry;
  };
  const opened = [];
  for (const [at, step] of steps.entries()) {
    for (const { text, start } of step.words) {
      if (BLOCK_START.has(text)) {
        opened.push(text);
        blocks.push([]);
      } else if (BLOCK_END[text]) {
        if (!BLOCK_END[text].includes(opened.pop())) return null;
        for (const entry of blocks.pop()) entry.to = Math.min(entry.to, start);
      }
      if (!LEADS.has(text)) break;
    }
    const words = commandOf(step);
    const program = words.find((w) => !SETS.test(w.text))?.text ?? '';
    if (TOUCHES_NAMES.has(program) || (['printf', 'wait'].includes(program) && words.some((w) => /^-\w*[vp]/u.test(w.text)))) return null;
    if (program === 'for') {
      const list = words[2]?.text === 'in' ? words.slice(3) : [];
      const plain = list.length > 0 && list.every((w) => !w.names && PLAIN_WORD.test(w.text));
      for (const { text } of words.slice(1, words.findIndex((w) => w.text === 'in') < 0 ? words.length : words.findIndex((w) => w.text === 'in'))) learn(text, plain ? list.map((w) => w.text) : null, step.end);
      continue;
    }
    // `a=b cmd` and `(a=b)` set the name for that command or subshell only.
    const lasting = step.level === 0 && IN_ORDER.has(step.before) && IN_ORDER.has(step.after) && words.every((w) => SETS.test(w.text));
    for (const { text, names, end } of words) {
      const [, name, adds, value] = SETS.exec(text) ?? [];
      if (!name) continue;
      if (SHELL_OWN.test(name)) return null;
      const entry = learn(name, lasting && !names && !adds && PLAIN_WORD.test(value) ? [value] : null, end);
      // Behind `&&` it holds only for the rest of the chain.
      if (step.before !== '&&') continue;
      let last = at;
      while (steps[last].after === '&&' && steps[last + 1]) last += 1;
      entry.to = Math.min(entry.to, steps[last].end);
    }
  }
  return opened.length ? null : known;
}

// The command once for each value its names can have; null when that is more than `room` commands.
function filledIn(command, room) {
  const line = readSteps(command);
  const known = line?.names.length ? namesOf(line.steps) : null;
  if (!known) return [command];
  const value = ({ name, start, more }) => {
    const entry = known.get(name);
    return !more && entry?.values && entry.from <= start && start < entry.to ? entry.values : null;
  };
  const first = line.names.find(value);
  if (!first) return [command];
  const values = [...new Set(value(first))];
  if (values.length > room) return null;
  const places = line.names.filter((use) => use.name === first.name && value(use));
  const out = [];
  for (const word of values) {
    const more = filledIn(applied(command, places.map((use) => cut(use, word))), Math.floor(room / values.length));
    if (!more) return null;
    out.push(...more);
  }
  return out;
}

// --- a look at one setting, a list of tags ---------------------------------------------------------------------

// Settings whose value is a name, a switch or an address: never a credential, never a program's output.
const PLAIN_SETTING = /^(?:remote\.[\w./-]+\.(?:url|fetch)|user\.(?:name|email|signingkey)|(?:core|branch|init|pull|push|diff|merge|commit|color|status|rerere)\.[\w./-]+)$/iu;
const LOOKS = {
  config(rest) {
    const keys = rest.filter((text) => !/^--(?:get|get-all|local|global|system|show-origin|show-scope)$/u.test(text));
    // A second word would be the new value.
    return keys.length === 1 && PLAIN_SETTING.test(keys[0]);
  },
  tag(rest) {
    const flags = rest.filter((text) => text.startsWith('-'));
    if (!rest.length) return true;
    return flags.some((f) => f === '-l' || f === '--list') && flags.every((f) => /^(?:-l|--list|-n\d*|-i|--ignore-case|--(?:sort|format|contains|no-contains|merged|no-merged|points-at|column)(?:=.*)?)$/u.test(f));
  },
  clean(rest) {
    const flags = rest.filter((text) => text.startsWith('-'));
    return flags.some((f) => f === '--dry-run' || /^-[dxXfq]*n/u.test(f)) && flags.every((f) => /^-[ndxXfq]+$|^--dry-run$/u.test(f));
  },
};
// Such a git command as `git status`, the look the rules know.
function looksAsStatus(command) {
  const edits = [];
  for (const step of readSteps(command)?.steps ?? []) {
    const words = commandOf(step);
    if (words[0]?.text !== 'git') continue;
    const [verb, ...rest] = words.slice(words[1]?.text === '-C' ? 3 : 1);
    if (!verb || !Object.hasOwn(LOOKS, verb.text) || rest.some((w) => w.names) || !LOOKS[verb.text](rest.map((w) => w.text))) continue;
    edits.push(cut(verb, 'status'), ...rest.map((w) => cut(w)));
  }
  return applied(command, edits);
}

// --- here-doc markers that open nothing ------------------------------------------------------------------------

const MARKER = /<<(-?)[ \t]*(['"]?)([A-Za-z_][\w-]*)\2/y;
/**
 * The command with every `<<WORD` that opens no here-doc (in quotes, a comment, arithmetic) written `__WORD`. The rules find
 * here-docs by their marker, so after `echo "<<EOF"` they would take the next lines for text, and those lines run.
 */
export function withoutFalseMarkers(command) {
  // What encloses the current character, innermost last: `'`, `"`, `$'`, a backtick, `(` or `((`.
  const inside = [];
  let out = '';
  let waiting = [];
  let comment = false;
  for (let at = 0; at < command.length; at += 1) {
    const ch = command[at];
    const top = inside.at(-1);
    const text = top === "'" || top === '"' || top === "$'";
    MARKER.lastIndex = at;
    const marker = ch === '<' && command[at - 1] !== '<' ? MARKER.exec(command) : null;
    if (marker) {
      // `<<EOF.x` ends at a line the rules would not look for.
      const opens = !text && !comment && top !== '((' && /^[\s;|&<>()]?$/u.test(command[at + marker[0].length] ?? '');
      if (opens) waiting.push({ tabs: marker[1] === '-', delimiter: marker[3] });
      out += opens ? marker[0] : '__';
      at += (opens ? marker[0].length : 2) - 1;
      continue;
    }
    out += ch;
    if (ch === '\n') {
      comment = false;
      if (text) continue;
      for (const { tabs, delimiter } of waiting) {
        for (let line = null; at + 1 < command.length && line !== delimiter;) {
          const end = command.indexOf('\n', at + 1);
          line = command.slice(at + 1, end < 0 ? command.length : end);
          at += line.length + (end < 0 ? 0 : 1);
          out += line + (end < 0 ? '' : '\n');
          if (tabs) line = line.replace(/^\t+/u, '');
        }
      }
      waiting = [];
    } else if (comment) continue;
    else if (ch === '\\' && top !== "'") {
      out += command[at + 1] ?? '';
      at += 1;
    } else if (top === "'" || top === "$'") {
      if (ch === "'") inside.pop();
    } else if (ch === '"' || ch === '`') {
      if (top === ch) inside.pop();
      else inside.push(ch);
    } else if (ch === '(' && (top !== '"' || command[at - 1] === '$')) {
      const twice = command[at + 1] === '(';
      inside.push(twice ? '((' : '(');
      if (twice) { out += '('; at += 1; }
    } else if (ch === ')' && top === '(') inside.pop();
    else if (ch === ')' && top === '((' && command[at + 1] === ')') {
      inside.pop();
      out += ')';
      at += 1;
    } else if (ch === "'" && top !== '"') inside.push(command[at - 1] === '$' ? "$'" : "'");
    else if (ch === '#' && !text && /[\s;&|(]/u.test(command[at - 1] ?? ' ')) comment = true;
  }
  return out;
}

// --- the forms -------------------------------------------------------------------------------------------------

// The rules read 4096 bytes of a command, so a longer one gets no more forms, and all forms together stay near what one
// hook call can judge. Past MAX_READ characters nothing is read.
const RULES_READ = 4096;
const MAX_READ = 200_000;
// `T=$(mktemp -d)` is a folder nobody else has; the name stands for one under this prefix.
const MADE = '/tmp/.litmuse-mktemp-';
const MAKES_FOLDER = /(?<=^|[\s;&|(])([A-Za-z_]\w*)=("?)\$\(mktemp -d(?: -t [\w.-]+| (?:\/tmp\/)?[\w.-]+)?\)\2(?=[\s;&|)]|$)/gu;
/** Whether a path begins in a folder the judged command makes with `mktemp -d`. */
export const inMadeFolder = (path) => path.startsWith(MADE);

function formsOf(typed) {
  const plain = withoutData(typed.replace(MAKES_FOLDER, (_, name) => `${name}=${MADE}${name}`));
  const filled = plain.length > RULES_READ ? null : filledIn(plain, MAX_FORMS);
  const forms = filled && filled.reduce((sum, form) => sum + form.length, 0) <= Math.max(3 * RULES_READ, plain.length) ? filled : [plain];
  return forms.map(looksAsStatus);
}

const PATH_FOLDERS = /(?<![\w$])(?:PATH|path)(?:\[\w+\])?\+?=(?:\(([^)]*)\)|([^\s;&|()]*))|\bfor[ \t]+(?:PATH|path)[ \t]+in[ \t]+([^;\n]*)|\bunset[ \t][^;&|\n]{0,200}\bPATH\b/gu;
const HASH_ENTRY = /\bhash[ \t]+(?:-[a-z]+[ \t]+)*?-p[ \t]+(\S+)[ \t]+([^\s;&|()]+)|(?:\bhash[ \t]+(?:-[a-z]+[ \t]+)*|\b(?:BASH_CMDS|commands)\[)([\w.+-]+)\]?=([^\s;&|()]+)/gu;
const NAME_ALONE = /(?<![\w./$~{=:@%+\\-])\w[\w.+@-]*(?![\w./=({-])/gu;
const FAMILIAR = /^(?:(?:ba|z|da|k|fi|tc|c|a)?sh|pwsh|env|node|nodejs|bun|bunx|deno|tsx|ts-node|npm|npx|pnpm|pnpx|yarn|corepack|python[\d.]*|pypy[\d.]*|pytest|pip[\d.]*|pipx|uv|uvx|poetry|ruby|gem|bundle|rake|perl|php|composer|lua|R|Rscript|osascript|swift|java|go|cargo|make|gmake|cmake|ninja|just|[gmn]?awk|g?sed|jq|yq|git|gh|glab|docker|kubectl|find|fd|rg|grep|xargs|tee|cat|ls|cp|mv|rm|ln|dd|tar|zip|unzip|install|open|curl|wget|ssh|scp|rsync|vim?|nvim|tmux|screen|watch|parallel|time|timeout|nice|nohup|sudo|echo|printf|test|true|false|sort|head|tail|diff|patch|chmod|mkdir|touch)$/u;
const COMMAND_SPOT = /(^|[;&|(){}!`"'\n]|[ \t]-exec(?:dir)?(?=[ \t]))((?:[ \t]*(?:if|then|elif|else|while|until|do|time|exec|command|builtin|env|nohup|nice|timeout|xargs|-[\w-]+|\d\w*|[A-Za-z_]\w*=(?:"[^"\n]*"|'[^'\n]*'|[^\s;&|(){}<>"'`])*)(?=[ \t]))*[ \t]*)((?:"[^"\n]*"|'[^'\n]*'|[^\s;&|(){}<>"'`])+)/gu;

// On Windows one file has several names: `resolve` writes `C:\x`, Git Bash (its `pwd` too) `/c/x`, people also `c:/x`.
// Each is `C:/x` before it is compared. Other names of Git Bash (`/tmp/x`, `/proc/self/environ`) stay as they are.
export const WINDOWS = process.platform === 'win32';
export const pathFrom = (folder, path) => {
  const full = resolve(folder, path);
  return WINDOWS ? full.replaceAll('\\', '/').replace(/^[a-z]:/u, (drive) => drive.toUpperCase()) : full;
};
const DRIVE = /(?<=^|[\s;&|()<>"'`=:,{@])(?:\/([A-Za-z])(?=\/)|([a-z]):(?=[\\/]))/gu;
export const drivesSpelled = (command) => (WINDOWS ? command.replace(DRIVE, (_, bash, letter) => `${(bash ?? letter).toUpperCase()}:`) : command);
// The drive letter of `C:/x` ends no folder of a PATH.
const BETWEEN_FOLDERS = WINDOWS ? /(?<!(?:^|:)[A-Za-z]):|:(?!\/)/u : ':';

// Letters of any script and `~` need no backslash. The path rules would read one as the end of a folder's name.
const TO_ESCAPE = /[^\p{L}\p{M}\p{N}_./@+:~-]/gu;
const literal = (text) => text.replace(/[\\^$.*+?()[\]{}|/]/gu, '\\$&');
const OPENS = String.raw`(?:^|[\s;&|(=:,<>])`;
/**
 * A project folder such as `/x/a b` is cut in two where a rule splits a command into words. `mark` puts one character in
 * place of each spelling of it, `markWord` does so in a word already read, `typed` and `path` give the name back.
 */
export function folderMarks(folders) {
  const names = [];
  for (const folder of new Set(folders.map((one) => pathFrom(one, '.')))) {
    if (folder.search(TO_ESCAPE) < 0) continue;
    const spelled = [[folder.replace(TO_ESCAPE, '\\$&'), OPENS, String.raw`[/\s;&|):,<>]|$`], [folder.replace(/["$`\\]/gu, '\\$&'), `${OPENS}"`, '["/:]']];
    if (!folder.includes("'")) spelled.push([folder, `${OPENS}'`, "['/:]"]);
    for (const [text, before, after] of spelled) {
      names.push({ folder, text, sign: String.fromCodePoint(0xe000 + names.length), found: new RegExp(`(?<=${before})${literal(text)}(?=${after})`, 'gu') });
    }
  }
  const same = (text) => text;
  if (!names.length) return { mark: same, markWord: same, typed: same, path: same };
  const sign = new RegExp(`[${names.map((one) => one.sign).join('')}]`, 'gu');
  const back = (key) => (text) => text.replace(sign, (found) => names.find((one) => one.sign === found)[key]);
  return {
    mark: (command) => names.reduce((text, one) => text.replace(one.found, one.sign), command.replace(sign, '?')),
    // A word may be a shell's own text (`sh -c '…'`), where the name still has its backslashes.
    markWord: (word) => names.reduce((text, one) => text.replace(one.found, one.sign).replace(new RegExp(`(?<=^|[=:,'"(])${literal(one.folder)}(?=[/:,'")]|$)`, 'gu'), one.sign), word.replace(sign, '?')),
    typed: back('text'),
    path: back('folder'),
  };
}

/**
 * A bare name can run a file of this run: `PATH=$PWD/bin:$PATH ship`, `hash -p bin/ship s; s`. This is the command with
 * the file in place of each such name, or null when no name leads there.
 */
export const spelledOut = (given, cwd, root = cwd) => {
  if (given.length > MAX_READ) return null;
  const marks = folderMarks([root, cwd]);
  const command = marks.mark(given);
  const renamed = /PATH|\bpath\b|\bhash\b|\bBASH_CMDS\b|\bcommands\[/u.test(command);
  if (!renamed && !command.split(/[\s;&|()<>"'`]+/u).some((word) => word.includes('/') && FAMILIAR.test(word.slice(word.lastIndexOf('/') + 1)))) return null;
  const bare = (text) => text.replace(/\$\{PWD\}|\$\(pwd(?: -[LP])?\)|`pwd`/gu, () => '$PWD').replace(/["'\\]/gu, '');
  const typed = bare(command);
  const values = new Map();
  for (const [, name, value] of typed.matchAll(/(?<![\w$])([A-Za-z_]\w*)=([^\s;&|()]*)/gu)) if (!/^path$/iu.test(name)) values.set(name, value);
  const filled = (text) => [1, 2, 3].reduce((now) => now.length > 4096 ? now : now.replace(/\$\{?(\w+)\}?/gu, (all, name) => values.get(name) ?? all), text);
  const folders = [cwd];
  const places = (text) => {
    const path = filled(text).replaceAll('\0', ' ').replace(/^\$PWD(?=\/|$)/u, '.').replace(/^(?:~|\$\{?HOME\}?)(?=\/|$)/u, () => homedir());
    return path.includes('$') ? [] : folders.map((folder) => pathFrom(folder, marks.path(path)));
  };
  for (const [, to] of typed.matchAll(/\b(?:cd|pushd)[ \t]+([^\s;&|()]+)/gu)) if (folders.length < 16) folders.push(...places(to));
  const own = [cwd, root, tmpdir(), '/tmp', '/private/tmp', '/var/folders', '/private/var/folders'].map((top) => pathFrom(cwd, top));
  const fills = (path) => own.some((top) => path === top || path.startsWith(`${top}/`));
  const searched = new Map();
  // Quotes keep a folder with a space whole; without them the line inside `sh -c "…"` is read too.
  for (const text of [bare(command.replace(/'[^']*'|"[^"]*"/gu, (piece) => piece.replace(/\s/gu, '\0'))), typed]) {
    for (const [, list, value, looped] of text.matchAll(PATH_FOLDERS)) {
      for (const entry of value?.split(BETWEEN_FOLDERS) ?? (list ?? looped ?? '.').trim().split(/\s+/u)) for (const folder of places(entry)) {
        if (searched.size >= 32 || searched.has(folder) || folder.endsWith('/node_modules/.bin') || !fills(folder)) continue;
        let names = [];
        try { names = readdirSync(folder, { withFileTypes: true }).filter((item) => !item.isDirectory()).map((item) => item.name); } catch { /* made by this command, or not there */ }
        searched.set(folder, new Set(names));
      }
    }
  }
  const tied = new Map();
  for (const [, file, word, key, target] of typed.matchAll(HASH_ENTRY)) {
    const at = places(file ?? target ?? '');
    const path = at.find((one) => existsSync(one)) ?? at[0];
    if (path !== undefined) tied.set(word ?? key ?? '', path);
  }
  // A file this command makes is not there yet.
  const made = new Set(typed.split(/[\s;&|()<>]+/u).filter((word) => word.includes('/')).flatMap(places));
  const found = (word) => {
    if (tied.has(word)) return tied.get(word);
    const folder = [...searched].find(([at, names]) => names.has(word) || made.has(pathFrom(at, word)))?.[0];
    return folder === undefined ? undefined : pathFrom(folder, word);
  };
  // With its interpreter in front, a file named `npm` is read as a script too. A compiled program stays as it is.
  const run = (path) => {
    const file = path.replace(TO_ESCAPE, '\\$&');
    let head = '';
    try {
      const info = statSync(path);
      if (!info.isFile() || info.size > MAX_READ) return file;
      head = readFileSync(path, 'latin1').slice(0, 4096);
    } catch {
      /* made by this command */
    }
    if (head.includes('\0')) return file;
    const [, by = 'sh'] = /^#![^\n]*\b(python|node|ruby|perl)/u.exec(head) ?? [];
    return `${by === 'python' ? 'python3' : by} ${file}`;
  };
  const named = searched.size + tied.size === 0 ? command : command.replace(NAME_ALONE, (word) => {
    const path = found(word);
    return path === undefined ? word : run(path);
  });
  // `own/npm test` runs `own/npm` and nothing of npm. A file not there yet counts when this command writes it.
  const written = new Set(bare(named.replace(COMMAND_SPOT, (_, start, before) => start + before)).split(/[\s;&|()<>,]+/u).filter((word) => FAMILIAR.test(word.slice(word.lastIndexOf('/') + 1))).flatMap(places));
  const called = named.replace(COMMAND_SPOT, (all, start, before, word) => {
    const plain = bare(word);
    if (!plain.includes('/') || !FAMILIAR.test(plain.slice(plain.lastIndexOf('/') + 1))) return all;
    const at = places(plain).filter((path) => fills(path) && !path.includes('/node_modules/.bin/'));
    const path = at.find((one) => existsSync(one)) ?? at.find((one) => written.has(one));
    return path === undefined ? all : `${start}${before}${run(path)}`;
  });
  return called === command ? null : marks.typed(called);
};

/** The commands to judge in place of `command`: at least one, `command` itself when nothing can be said more plainly. */
export function plainForms(command) {
  const typed = String(command ?? '');
  if (typed.length > MAX_READ) return [typed];
  const marked = withoutFalseMarkers(typed);
  return marked === typed ? formsOf(typed) : [...formsOf(typed), ...formsOf(marked)];
}

// The shell keeps PWD on the folder it stands in, so `$PWD/x` is `./x`, which every rule can follow. Beside a step that runs
// from another folder than the shell's (`env -C`) it is the whole path. A command that names PWD itself stays as typed.
export function folderSpelled(command, cwd) {
  if (!/\$\{?PWD\b/u.test(command) || /(?<![$\w]|\$\{)PWD\b/u.test(command)) return command;
  const elsewhere = /(?<!\S)-C|--(?:chdir|directory|cwd|prefix)\b|execdir|\b(?:chdir|ln)\b/u.test(command);
  if (elsewhere && /\b(?:cd|pushd|popd)\b/u.test(command)) return command;
  const folder = elsewhere ? pathFrom(cwd, '.') : '.';
  const spelled = (text, unsafe) => text.replace(/(^|[\s;&|(])\$(?:PWD|\{PWD\})(?=\/)/gu, (_, lead) => lead + folder.replace(unsafe, '\\$&'));
  // A single-quoted `$PWD` is text; `"$PWD"/x` closes its quote before the slash.
  return command.replace(/"\$(?:PWD|\{PWD\})"(?=\/)|'[^']*'|"((?:[^"\\]|\\[\s\S])*)"|(?:[^'"\\]|\\[\s\S])+/gu, (piece, inner, at) => {
    const opens = at === 0 || /[\s;&|(]/u.test(command[at - 1] ?? '');
    if (piece.startsWith('\'')) return piece;
    if (!piece.startsWith('"')) return opens ? spelled(piece, TO_ESCAPE) : piece.slice(0, 1) + spelled(piece.slice(1), TO_ESCAPE);
    if (!opens) return piece;
    return `"${spelled(inner ?? '$PWD/', /["$`\\]/gu).replace(/^(.*)\/$/su, (all, start) => (inner === undefined ? start : all))}"`;
  });
}
