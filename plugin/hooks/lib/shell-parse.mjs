import { basename } from 'node:path';

// A quote-aware reader for the zero-touch guard. It turns shell text into segments of words the way the shell reads them
// (quotes removed, adjacent pieces joined, backslash escapes and ANSI-C strings decoded, substitutions marked) and finds
// the program a segment really runs behind its wrappers. It judges nothing; zero-touch.mjs decides what a shape means.
// A shape this reader cannot resolve comes back as `unresolved`, and the guard treats that as a call it cannot check.

const SPACE = /[ \t]/u;
const SAFE_KEYS = new Set(['HOME', 'PWD', 'OLDPWD', 'PATH', 'USER', 'SHELL', 'TMPDIR', 'LANG']);
const ASSIGNMENT = /^([A-Za-z_][A-Za-z0-9_]*)(\+?=)(.*)$/su;

// bash's `$'...'` escapes, cut at the first NUL the way bash cuts the string.
export function decodeAnsiC(body) {
  let out = '';
  for (let at = 0; at < body.length; at += 1) {
    const c = body[at];
    if (c !== '\\') { out += c; continue; }
    const n = body[at + 1];
    at += 1;
    const simple = { a: '\x07', b: '\b', e: '\x1b', E: '\x1b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v', '\\': '\\', "'": "'", '"': '"', '?': '?' };
    if (n in simple) { out += simple[n]; continue; }
    let m;
    if ((m = /^[0-7]{1,3}/u.exec(body.slice(at)))) { out += String.fromCharCode(parseInt(m[0], 8) & 255); at += m[0].length - 1; continue; }
    if ((m = /^x[0-9a-fA-F]{1,2}/u.exec(body.slice(at)))) { out += String.fromCharCode(parseInt(m[0].slice(1), 16)); at += m[0].length - 1; continue; }
    if ((m = /^u[0-9a-fA-F]{1,4}/u.exec(body.slice(at)))) { out += String.fromCodePoint(parseInt(m[0].slice(1), 16)); at += m[0].length - 1; continue; }
    if ((m = /^U[0-9a-fA-F]{1,8}/u.exec(body.slice(at)))) { out += String.fromCodePoint(Math.min(parseInt(m[0].slice(1), 16), 0x10ffff)); at += m[0].length - 1; continue; }
    if (n === 'c' && body[at + 1]) { out += String.fromCharCode(body[at + 1].charCodeAt(0) & 31); at += 1; continue; }
    out += `\\${n ?? ''}`;
  }
  const nul = out.indexOf('\0');
  return nul >= 0 ? out.slice(0, nul) : out;
}

// The index of the `)` that closes the `(` at `open`, skipping quotes and nested parentheses; text.length when unclosed.
function closingParen(text, open) {
  let depth = 0;
  for (let at = open; at < text.length; at += 1) {
    const c = text[at];
    if (c === '\\') at += 1;
    else if (c === "'") { const e = text.indexOf("'", at + 1); at = e < 0 ? text.length : e; }
    else if (c === '"') {
      for (at += 1; at < text.length && text[at] !== '"'; at += 1) if (text[at] === '\\') at += 1;
    } else if (c === '(') depth += 1;
    else if (c === ')' && (depth -= 1) === 0) return at;
  }
  return text.length;
}

const newSegment = () => ({ words: [], redirs: [], hereStrings: [], nested: [], sep: '', fedBy: null });

/** Lexes shell text into flat segments. A word is `{ v, dyn, glob, quoted, tilde }`; `dyn` marks an expansion. */
export function lexShell(text, depth = 0) {
  const segments = [];
  if (depth > 6) return { segments, deep: true };
  let seg = newSegment();
  let word = null;
  let pending = null;
  let lastTop = null;
  const startWord = () => { word ??= { v: '', dyn: false, glob: false, quoted: false, tilde: false, unquotedText: '' }; return word; };
  const endWord = () => {
    if (!word) return;
    // Brace expansion (`{git,push}`, `.{env,x}`, `{1..3}`) turns one word into several before anything runs.
    word.brace = /\{[^{}\s]*(?:,|\.\.)[^{}\s]*\}/u.test(word.unquotedText);
    if (pending) {
      if (pending.op === '<<<') seg.hereStrings.push(word);
      pending.target = word;
      seg.redirs.push(pending);
      pending = null;
    } else seg.words.push(word);
    word = null;
  };
  const endSegment = (sep) => {
    endWord();
    pending = null;
    if (seg.words.length || seg.redirs.length) {
      seg.sep = sep;
      seg.fedBy = lastTop && (lastTop.sep === '|' || lastTop.sep === '|&') ? lastTop : null;
      lastTop = seg;
      segments.push(seg, ...seg.nested);
    } else segments.push(...seg.nested);
    seg = newSegment();
  };
  const nest = (inner) => {
    const sub = lexShell(inner, depth + 1);
    if (sub.deep) seg.words.push({ v: '$(…)', dyn: true, glob: false, quoted: false, tilde: false, unquotedText: '', deep: true });
    seg.nested.push(...sub.segments);
  };
  const dollar = (at, inDouble) => {
    // Returns the index after the expansion handled at `at` (a `$`), marking the word dynamic.
    const n = text[at + 1];
    const w = startWord();
    if (n === '(') {
      const close = closingParen(text, at + 1);
      nest(text.slice(at + 2, close));
      w.dyn = true;
      w.v += '$()';
      return close + 1;
    }
    if (n === '{') {
      const close = text.indexOf('}', at + 2);
      const stop = close < 0 ? text.length : close;
      const body = text.slice(at + 2, stop);
      w.dyn = !SAFE_KEYS.has(body) || w.dyn;
      w.v += `\${${body}}`;
      return stop + 1;
    }
    if (n && /[A-Za-z_0-9@*#?!$-]/u.test(n)) {
      const m = /^[A-Za-z_][A-Za-z0-9_]*/u.exec(text.slice(at + 1));
      const name = m ? m[0] : n;
      w.dyn = !SAFE_KEYS.has(name) || w.dyn;
      w.v += `$${name}`;
      return at + 1 + name.length;
    }
    w.v += '$';
    return at + 1;
  };
  for (let at = 0; at < text.length;) {
    const c = text[at];
    if (c === '\\') {
      const n = text[at + 1];
      if (n === '\n') { at += 2; continue; }
      const w = startWord();
      w.quoted = true;
      if (n !== undefined) { w.v += n; w.unquotedText += ''; }
      at += 2;
      continue;
    }
    if (c === "'") {
      const e = text.indexOf("'", at + 1);
      const stop = e < 0 ? text.length : e;
      const w = startWord();
      w.quoted = true;
      w.v += text.slice(at + 1, stop);
      at = stop + 1;
      continue;
    }
    if (c === '$' && text[at + 1] === "'") {
      let stop = at + 2;
      while (stop < text.length && text[stop] !== "'") stop += text[stop] === '\\' ? 2 : 1;
      const w = startWord();
      w.quoted = true;
      w.v += decodeAnsiC(text.slice(at + 2, stop));
      at = stop + 1;
      continue;
    }
    if (c === '"' || (c === '$' && text[at + 1] === '"')) {
      at += c === '$' ? 2 : 1;
      const w = startWord();
      w.quoted = true;
      while (at < text.length && text[at] !== '"') {
        if (text[at] === '\\') {
          const n = text[at + 1];
          if (n === '\n') { at += 2; continue; }
          w.v += ['"', '\\', '$', '`'].includes(n) ? n : `\\${n ?? ''}`;
          at += 2;
        } else if (text[at] === '$') at = dollar(at, true);
        else if (text[at] === '`') {
          const e = text.indexOf('`', at + 1);
          const stop = e < 0 ? text.length : e;
          nest(text.slice(at + 1, stop).replace(/\\`/gu, '`'));
          w.dyn = true;
          w.v += '$()';
          at = stop + 1;
        } else { w.v += text[at]; at += 1; }
      }
      at += 1;
      continue;
    }
    if (c === '$') { at = dollar(at, false); continue; }
    if (c === '`') {
      const e = text.indexOf('`', at + 1);
      const stop = e < 0 ? text.length : e;
      const w = startWord();
      nest(text.slice(at + 1, stop).replace(/\\`/gu, '`'));
      w.dyn = true;
      w.v += '$()';
      at = stop + 1;
      continue;
    }
    if (SPACE.test(c)) { endWord(); at += 1; continue; }
    if (c === '\n') { endSegment('\n'); at += 1; continue; }
    if (c === '#' && !word) { const e = text.indexOf('\n', at); at = e < 0 ? text.length : e; continue; }
    if ((c === '<' || c === '>') && text[at + 1] === '(') {
      const close = closingParen(text, at + 1);
      const w = startWord();
      nest(text.slice(at + 2, close));
      w.dyn = true;
      w.v += `${c}()`;
      at = close + 1;
      continue;
    }
    if (c === '<' || c === '>' || (c === '&' && text[at + 1] === '>')) {
      let fd = null;
      if (word && /^\d+$/u.test(word.v) && !word.quoted) { fd = word.v; word = null; } else endWord();
      let op = c;
      for (const longer of ['&>>', '<<<', '<<-', '>>', '>|', '&>', '<<', '>&', '<&', '<>']) {
        if (text.startsWith(longer, at)) { op = longer; break; }
      }
      at += op.length;
      pending = { op, fd, target: null };
      continue;
    }
    if (c === ';' || c === '(' || c === ')') {
      endSegment(c);
      at += text.startsWith(';;', at) || text.startsWith(';&', at) ? 2 : 1;
      continue;
    }
    if (c === '&' || c === '|') {
      const two = text.slice(at, at + 2);
      const sep = two === '&&' || two === '||' || two === '|&' ? two : c;
      endSegment(sep);
      at += sep.length;
      continue;
    }
    const w = startWord();
    if (c === '*' || c === '?' || c === '[') w.glob = true;
    if (c === '~' && !w.v) w.tilde = true;
    w.v += c;
    w.unquotedText += c;
    at += 1;
  }
  endSegment('');
  return { segments, deep: false };
}

const KEYWORDS = new Set(['do', 'then', 'else', 'elif', 'if', 'while', 'until', '!', '{', '}', 'done', 'fi', 'esac', 'in']);
const SHELL_NAMES = new Set(['bash', 'sh', 'zsh', 'dash', 'ksh', 'fish', 'ash']);
const INTERPRETER_CODE = new Map([
  ['python', ['-c']], ['python3', ['-c']], ['node', ['-e', '--eval', '-p', '--print']], ['nodejs', ['-e', '--eval', '-p', '--print']], ['bun', ['-e', '--eval', '-p', '--print']],
  ['deno', ['eval']], ['ruby', ['-e']], ['perl', ['-e', '-E']], ['php', ['-r']], ['lua', ['-e']], ['r', ['-e']], ['rscript', ['-e']], ['osascript', ['-e']],
]);
const WORD_OF = (value) => ({ v: value, dyn: /\$|`/u.test(value), glob: false, quoted: false, tilde: false, unquotedText: '' });

// Flags of each wrapper that take a value in the next word; a flag not listed or known to take none is unresolved.
// `__proto__: null`: a program may be called `constructor` or `toString`, names every ordinary object already has.
const WRAPPER_FLAGS = {
  __proto__: null,
  nice: { value: new Set(['-n', '--adjustment']), plain: /^-\d+$/u },
  nohup: { value: new Set(), plain: null },
  setsid: { value: new Set(), plain: /^(?:-c|-f|-w|--ctty|--fork|--wait)$/u },
  caffeinate: { value: new Set(['-t', '-w', '-u']), plain: /^-[dimsu]+$/u },
  unbuffer: { value: new Set(), plain: /^-p$/u },
  builtin: { value: new Set(), plain: null },
  command: { value: new Set(), plain: /^-[pvV]+$/u },
  exec: { value: new Set(['-a']), plain: /^-[cl]+$/u },
  chronic: { value: new Set(), plain: /^-[evn]+$/u },
  timeout: { value: new Set(['-k', '-s', '--kill-after', '--signal']), plain: /^(?:-v|-p|--foreground|--preserve-status|--verbose)$/u },
  stdbuf: { value: new Set(['-i', '-o', '-e', '--input', '--output', '--error']), plain: null },
  ionice: { value: new Set(['-c', '-n', '-p', '-P', '-u', '--class', '--classdata']), plain: /^(?:-t|--ignore)$/u },
  arch: { value: new Set(['-e']), plain: /^-(?:arm64|arm64e|x86_64|x86_64h|i386|ppc)$/u },
  xcrun: { value: new Set(['-sdk', '--sdk', '-toolchain', '--toolchain']), plain: /^(?:-v|--verbose|--no-cache|-n|--log)$/u },
  'sandbox-exec': { value: new Set(['-f', '-p', '-n', '-D']), plain: null },
  xargs: { value: new Set(['-I', '-J', '-n', '-P', '-L', '-s', '-d', '-E', '-a', '-R', '-S']), plain: /^(?:-0|-r|-t|-p|-x|-o|--null|--no-run-if-empty|--verbose|--open-tty)$/u },
  time: { value: new Set(['-f', '-o']), plain: /^(?:-p|-l|-h|-v)$/u },
};
const ATTACHED_VALUE = { nice: /^-n.+/u, stdbuf: /^-[ioe].+/u, ionice: /^-[cnpPu].+/u, xargs: /^-[IJnPLsdEaRS].+/u, timeout: /^-[ks].+/u, exec: null };
const WRAPPER_NAMES = new Set([...Object.keys(WRAPPER_FLAGS), 'env', 'flock', 'coproc']);
// Program names taken as the shell reads them: a path is dropped, the wrapper names look through `\` and quotes already.
export const baseName = (word) => basename(word.replace(/\/+$/u, '')) || word;

function skipFlags(words, at, name) {
  const spec = WRAPPER_FLAGS[name];
  let i = at;
  while (i < words.length) {
    const w = words[i].v;
    if (w === '--') { i += 1; break; }
    if (!w.startsWith('-') || w === '-') break;
    const flag = w.split('=')[0];
    if (spec.value.has(w)) { i += 2; continue; }
    if (spec.value.has(flag) && w.includes('=')) { i += 1; continue; }
    if (ATTACHED_VALUE[name]?.test(w) || spec.plain?.test(w) || (spec.value.size === 0 && !spec.plain)) { i += 1; continue; }
    return { at: i, unknown: w };
  }
  return { at: i };
}

const LAUNCH_PM = new Set(['npm', 'pnpm', 'yarn', 'bun']);
const SPLIT_FLAG = /^(?:-[A-Za-z]*S|--split-string)(?:=|$)/u;

/**
 * The program a segment runs behind its prefixes. Returns `{ env, program, args, bodies, unresolved, sudo, launcher }`:
 * `env` the assignments met on the way, `args` the words after the program, `bodies` shell text the wrappers carry
 * (`env -S`, `flock -c`, `su -c`, `npx -c`), `unresolved` the first thing the reader could not follow.
 */
export function commandOf(words, depth = 0) {
  const out = { env: [], program: null, programRaw: null, args: [], bodies: [], unresolved: null, sudo: false, launcher: null, wrapped: [] };
  if (depth > 8) { out.unresolved = 'wrappers nested too deep'; return out; }
  let at = 0;
  for (;;) {
    while (at < words.length) {
      const m = ASSIGNMENT.exec(words[at].v);
      if (m) { out.env.push({ name: m[1], value: m[3], word: words[at] }); at += 1; continue; }
      if (KEYWORDS.has(words[at].v) && !words[at].quoted) { at += 1; continue; }
      break;
    }
    if (at >= words.length) return out;
    const head = words[at];
    if (head.dyn && !SAFE_KEYS.has(head.v.replace(/^\$\{?|\}$/gu, ''))) { out.unresolved = `a program built from an expansion (${head.v})`; return out; }
    if (head.brace) { out.unresolved = `a program built from brace expansion (${head.v})`; return out; }
    // macOS disks fold case, so `GIT push` and `/USR/BIN/GIT push` run git: names are compared in lower case.
    const name = baseName(head.v).toLowerCase();
    // `function NAME { BODY }`: the body is the command.
    if (name === 'function' && !head.quoted) { at += 2; if (words[at]?.v === '()') at += 1; continue; }
    if (['sudo', 'doas', 'su', 'pkexec', 'runas', 'run0'].includes(name)) { out.sudo = true; out.program = name; out.args = words.slice(at + 1); return out; }
    if (name === 'env') {
      let i = at + 1;
      for (; i < words.length; i += 1) {
        const w = words[i].v;
        if (w === '--') { i += 1; break; }
        const asg = ASSIGNMENT.exec(w);
        if (asg && /^[A-Za-z_]/u.test(w)) { out.env.push({ name: asg[1], value: asg[3], word: words[i] }); continue; }
        // A lone `-` is `-i`: the environment is emptied and the command still runs.
        if (w === '-') continue;
        if (!w.startsWith('-')) break;
        if (/^-[A-Za-z]*S/u.test(w) || w.startsWith('--split-string')) {
          // The split string is shell text spliced in front of the words that follow it.
          let value = w.startsWith('--split-string=') ? w.slice('--split-string='.length) : w.replace(/^-[A-Za-z]*S/u, '');
          if (!value && !w.includes('=')) { value = words[i + 1]?.v ?? ''; i += 1; }
          const rest = words.slice(i + 1).map((x) => x.v).join(' ');
          const text = `${value.replace(/\\_/gu, ' ')} ${rest}`.trim();
          out.bodies.push(text);
          const sub = lexShell(text).segments[0];
          const inner = sub ? commandOf(sub.words, depth + 1) : out;
          out.program = inner.program;
          out.programRaw = inner.programRaw;
          out.args = inner.args;
          out.env.push(...(inner.env ?? []));
          out.unresolved ??= inner.unresolved;
          out.sudo ||= inner.sudo;
          out.launcher = inner.launcher;
          if (words.slice(i + 1).some((x) => x.dyn) || value.includes('$')) out.unresolved ??= 'an expansion inside env -S';
          return out;
        }
        const flag = w.split('=')[0];
        if (['-u', '--unset', '-C', '--chdir', '-P', '--path'].includes(w)) { i += 1; continue; }
        if (w.startsWith('-u') || w.startsWith('-C') || w.startsWith('-P') || ['--unset', '--chdir', '--path'].includes(flag)) continue;
        if (/^-[i0v]+$/u.test(w) || ['--ignore-environment', '--null', '--debug'].includes(w)) continue;
        out.unresolved = `an env flag the reader does not know (${w})`;
        return out;
      }
      words = words.slice(i);
      at = 0;
      if (!words.length) { out.program = 'env'; return out; }
      continue;
    }
    if (name === 'flock') {
      let i = at + 1;
      let body = null;
      for (; i < words.length; i += 1) {
        const w = words[i].v;
        if (w === '-c' || w === '--command') { body = words[i + 1]?.v ?? ''; i += 2; break; }
        if (w.startsWith('--command=')) { body = w.slice('--command='.length); i += 1; break; }
        if (['-w', '-E', '--timeout', '--conflict-exit-code'].includes(w)) { i += 1; continue; }
        if (/^-[sxuneo]+$/u.test(w) || ['--shared', '--exclusive', '--unlock', '--nonblock', '--nb', '--no-fork', '--close'].includes(w) || w.startsWith('--timeout=')) continue;
        if (w.startsWith('-') && w !== '-') { out.unresolved = `a flock flag the reader does not know (${w})`; return out; }
        // The lock file; `-c BODY` may follow it.
        if (words[i + 1]?.v === '-c' || words[i + 1]?.v === '--command') { body = words[i + 2]?.v ?? ''; i += 3; }
        else i += 1;
        break;
      }
      if (body !== null) {
        out.bodies.push(body);
        out.program = 'sh';
        out.args = [WORD_OF('-c'), WORD_OF(body)];
        return out;
      }
      words = words.slice(i);
      at = 0;
      if (!words.length) return out;
      continue;
    }
    if (name === 'coproc') { at += 1; continue; }
    if (WRAPPER_FLAGS[name]) {
      const skipped = skipFlags(words, at + 1, name);
      if (skipped.unknown) { out.unresolved = `a flag of ${name} the reader does not know (${skipped.unknown})`; return out; }
      let next = skipped.at;
      if (name === 'timeout') next += 1;
      out.wrapped.push(name);
      words = words.slice(next);
      at = 0;
      if (!words.length) return out;
      continue;
    }
    out.program = name;
    out.programRaw = head.v;
    out.args = words.slice(at + 1);
    // Launchers run the program they name: `npx tool args`, `pnpm dlx tool`, `yarn exec tool`, `npm exec -- tool`.
    const launched = launch(name, out.args);
    if (launched) {
      if (launched.unresolved) { out.unresolved = launched.unresolved; return out; }
      out.launcher = name;
      out.bodies.push(...launched.bodies);
      if (launched.words) { words = launched.words; at = 0; if (!words.length) { out.program = name; return out; } depth += 1; if (depth > 8) { out.unresolved = 'launchers nested too deep'; return out; } out.wrapped.push(name); continue; }
      return out;
    }
    return out;
  }
}

// The words a package launcher hands to the program it runs, its `-c` body, or `unresolved`. null when the call is no launcher.
// Manager flags that take the next word as their value, met before the launching verb (`pnpm --filter x exec`).
const PM_VALUE_FLAGS = new Set(['--filter', '-F', '--workspace', '-w', '--prefix', '-C', '--dir', '--cwd', '--registry', '--userconfig', '--cache', '--loglevel']);
const FOREACH_VALUE_FLAGS = new Set(['--include', '--exclude', '--from', '-j', '--jobs', '--since']);
function launch(name, all) {
  if (name === 'corepack') return ['npm', 'npx', 'pnpm', 'pnpx', 'yarn'].includes(all[0]?.v) ? { words: all, bodies: [] } : null;
  let skip = 0;
  if (LAUNCH_PM.has(name)) {
    while (skip < all.length && all[skip].v.startsWith('-') && all[skip].v !== '--') skip += PM_VALUE_FLAGS.has(all[skip].v) ? 2 : 1;
  }
  const args = all.slice(skip);
  const first = args[0]?.v;
  // `yarn workspace NAME <yarn command>` and `yarn workspaces foreach [flags] <yarn command>` run another yarn command.
  if (name === 'yarn' && first === 'workspace') return { words: [WORD_OF('yarn'), ...args.slice(2)], bodies: [] };
  if (name === 'yarn' && first === 'workspaces' && args[1]?.v === 'foreach') {
    let i = 2;
    while (i < args.length && args[i].v.startsWith('-')) i += FOREACH_VALUE_FLAGS.has(args[i].v) ? 2 : 1;
    return { words: [WORD_OF('yarn'), ...args.slice(i)], bodies: [] };
  }
  let rest = null;
  if (['npx', 'bunx', 'pnpx'].includes(name)) rest = args;
  else if (name === 'npm' && ['exec', 'x'].includes(first)) rest = args.slice(1);
  else if (name === 'pnpm' && ['dlx', 'exec', 'x'].includes(first)) rest = args.slice(1);
  else if (name === 'yarn' && ['exec', 'dlx'].includes(first)) rest = args.slice(1);
  else if (name === 'bun' && first === 'x') rest = args.slice(1);
  else if (name === 'npm' && first === 'explore') {
    const dash = args.findIndex((a) => a.v === '--');
    return dash < 0 ? { words: [], bodies: [] } : { words: args.slice(dash + 1), bodies: [] };
  } else return null;
  const bodies = [];
  let i = 0;
  for (; i < rest.length; i += 1) {
    const w = rest[i].v;
    if (w === '--') { i += 1; break; }
    if (w === '-c' || w === '--call') { bodies.push(rest[i + 1]?.v ?? ''); i += 1; return { words: null, bodies }; }
    if (w.startsWith('--call=')) { bodies.push(w.slice('--call='.length)); return { words: null, bodies }; }
    if (['-p', '--package', '--workspace', '-w', '--prefix', '--cache', '--registry', '--userconfig'].includes(w)) { i += 1; continue; }
    if (w.startsWith('-')) continue;
    break;
  }
  return { words: rest.slice(i), bodies };
}

/** True when the word is a shell, a node/python-like runner or `eval`, with the flags that carry its code. */
export const isShell = (name) => SHELL_NAMES.has(name);
export const codeFlagsOf = (name) => INTERPRETER_CODE.get(name.replace(/\d+(?:\.\d+)*$/u, '')) ?? INTERPRETER_CODE.get(name) ?? null;

/**
 * The shell text and code a segment's own words carry: `bash -c BODY`, `eval WORDS`, here-strings into a shell,
 * `su -c`, and the code of `python -c`, `node -e` and the like. `shell` and `code` hold `{ body, dyn }`.
 */
export function carriedText(seg, cmd) {
  const shell = cmd.bodies.map((body) => ({ body, dyn: /\$|`/u.test(body) }));
  const code = [];
  const { program, args } = cmd;
  if (!program) return { shell, code };
  if (isShell(program)) {
    for (let i = 0; i < args.length; i += 1) {
      const w = args[i].v;
      if (/^-[A-Za-z]*c$/u.test(w) && !w.startsWith('--')) { if (args[i + 1]) shell.push({ body: args[i + 1].v, dyn: args[i + 1].dyn }); break; }
      if (['-O', '+O', '-o', '+o', '--rcfile', '--init-file'].includes(w)) { i += 1; continue; }
      if (!w.startsWith('-') && !w.startsWith('+')) break;
    }
    for (const word of seg.hereStrings) shell.push({ body: word.v, dyn: word.dyn });
  } else if (program === 'eval') {
    if (args.length) shell.push({ body: args.map((a) => a.v).join(' '), dyn: args.some((a) => a.dyn) });
  } else if (program === 'su') {
    const at = args.findIndex((a) => a.v === '-c' || a.v === '--command');
    if (at >= 0 && args[at + 1]) shell.push({ body: args[at + 1].v, dyn: args[at + 1].dyn });
  } else {
    const flags = codeFlagsOf(program);
    if (flags) {
      for (let i = 0; i < args.length; i += 1) {
        // A flag cluster that ends in the code letter (`perl -le`, `ruby -ne`, `python3 -Bc`) takes the next word as code too.
        const cluster = /^-[A-Za-z]{2,}$/u.test(args[i].v) && flags.includes(`-${args[i].v.at(-1)}`);
        if ((flags.includes(args[i].v) || cluster) && args[i + 1]) code.push({ body: args[i + 1].v, dyn: args[i + 1].dyn });
        else if (/^--eval=|^-[A-Za-z]*c.+|^-[ep].+/u.test(args[i].v) && flags.some((f) => f.startsWith('-'))) code.push({ body: args[i].v.replace(/^--eval=|^-[A-Za-z]/u, ''), dyn: true, attached: true });
      }
    }
  }
  return { shell, code };
}

/** The program name and words of each command inside a `find -exec ... ;` (or `+`), `{}` left as is. */
export function findExecs(args) {
  const found = [];
  for (let i = 0; i < args.length; i += 1) {
    if (!/^-(?:exec|execdir|ok|okdir)$/u.test(args[i].v)) continue;
    const words = [];
    let j = i + 1;
    for (; j < args.length && args[j].v !== ';' && args[j].v !== '+'; j += 1) words.push(args[j]);
    found.push(words);
    i = j;
  }
  return found;
}
