// JavaScript and Python source as tokens, for the zero-touch guard. Two readers use it: plain-forms.mjs (is this Python
// only text and files?) and started-commands.mjs (which programs does this script start?). It judges nothing, and source
// it does not read for certain gives null, which both readers take as "keep the verdict on the text as typed".
//
// A token is `{ k, v, at, end, col, first }`: `k` is `id`, `str`, `num`, `re` or `op`, `first` marks the first token of
// a line (Python: of a logical line), and every bracket carries its partner's index as `pair`. A string with fields
// (`` `a${b}c` ``, `f'a{b}c'`) comes out as the sum it is, `("a" + (b) + "c")`, its brackets marked `made`, so the names
// inside stand in the scope they are written in and need no second reader.

/** What stands for a part of a word that cannot be known; the shell rules read it as any other expansion. */
export const UNKNOWN = '$UNKNOWN';

const CLOSER = { '(': ')', '[': ']', '{': '}' };
const NAME = /[A-Za-z_$][\w$]*/y;
const NUMBER = /(?:0[xob][\da-f_]+|(?:\d[\d_]*\.?\d*|\.\d+)(?:e[+-]?\d+)?)[nj]?/iy;
const JS_MARK = /\.{3}|=>|\?\.(?!\d)|(?:\*\*|&&|\|\||\?\?|<<|>>>?)=?|\+\+|--|[=!]==|[-+*%&|^<>=!]=|[-+*%&|^<>=!~?:;,.()[\]{}@#]/y;
const PY_MARK = /\.{3}|->|:=|(?:\*\*|\/\/|<<|>>)=?|[-+*/%&|^@=!<>]=|[-+*/%&|^@=<>~:;,.()[\]{}!]/y;
const REGEX = /\/(?![*/])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\[\n])+\/([a-z]*)/y;
// Words an expression can follow, so a slash after one opens a regular expression.
const BEFORE_VALUE = new Set(['return', 'typeof', 'case', 'in', 'of', 'do', 'else', 'void', 'delete', 'throw', 'new', 'await', 'yield', 'instanceof']);
const HEADS = new Set(['if', 'while', 'for', 'with']);
const SIMPLE = { n: '\n', t: '\t', r: '\r', b: '\b', f: '\f', v: '\v', '\n': '', '\\': '\\', "'": "'", '"': '"' };

const STOP = Symbol('not read');
const stop = () => { throw STOP; };

class Reader {
  constructor(source, python) {
    this.source = source;
    this.python = python;
    this.at = 0;
    this.row = 0;
    this.rowStart = 0;
    this.depth = 0;
    this.fresh = true;
    this.out = [];
  }

  take(pattern) {
    pattern.lastIndex = this.at;
    const found = pattern.exec(this.source);
    if (found) this.at += found[0].length;
    return found;
  }

  put(k, v, at, extra = {}) {
    this.out.push({ k, v, at, end: this.at, col: at - this.rowStart, first: this.fresh, ...extra });
    this.fresh = false;
    if (k !== 'op') return;
    if (CLOSER[v]) this.depth += 1;
    else if (v === ')' || v === ']' || v === '}') this.depth -= 1;
  }

  mark(v) { this.put('op', v, this.at, { made: true }); }

  newline(at) {
    this.row += 1;
    this.rowStart = at + 1;
  }

  // Reads code up to the end, or up to the brace that closes a string's field.
  code(field) {
    const base = this.depth;
    for (;;) {
      const { source, at, python } = this;
      const ch = source[at];
      if (ch === undefined) return field ? stop() : undefined;
      if (field && this.depth === base && this.fieldEnds(ch)) return undefined;
      if (ch === '\n') {
        this.newline(at);
        this.at += 1;
        // Inside brackets a Python line goes on; in JavaScript a line break counts everywhere.
        if (!python || this.depth === 0) this.fresh = true;
      } else if (ch === ' ' || ch === '\t') this.at += 1;
      else if (python && ch === '\\' && source[at + 1] === '\n') {
        this.newline(at + 1);
        this.at += 2;
      } else if (python ? ch === '#' : source.startsWith('//', at) || (at === 0 && source.startsWith('#!'))) {
        if (field) stop();
        const end = source.indexOf('\n', at);
        this.at = end < 0 ? source.length : end;
      } else if (!python && source.startsWith('/*', at)) this.blockComment();
      else if (ch === "'" || ch === '"' || (ch === '`' && !python)) this.string('');
      else if (/[A-Za-z_$]/u.test(ch)) this.name();
      else if (/\d/u.test(ch) || (ch === '.' && /\d/u.test(source[at + 1] ?? ''))) this.put('num', this.take(NUMBER)[0], at);
      else if (ch === '/' && !python) this.slash();
      else {
        const mark = this.take(python ? PY_MARK : JS_MARK);
        if (!mark) stop();
        this.put('op', mark[0], at);
        if (this.depth < base) stop();
      }
    }
  }

  // A Python field ends at its `}` or before `!r`, `:>4` and the `=` of `{x=}`; those are read by `string`.
  fieldEnds(ch) {
    if (ch === '}') return true;
    if (!this.python) return false;
    const next = this.source[this.at + 1];
    return ch === ':' || (ch === '!' && next !== '=') || (ch === '=' && /[}!:]/u.test(next ?? ''));
  }

  blockComment() {
    const end = this.source.indexOf('*/', this.at + 2);
    if (end < 0) stop();
    for (let at = this.at; at < end; at += 1) {
      if (this.source[at] !== '\n') continue;
      this.newline(at);
      this.fresh = true;
    }
    this.at = end + 2;
  }

  name() {
    const { at } = this;
    const [word] = this.take(NAME);
    const quote = this.source[this.at];
    if (this.python && (quote === "'" || quote === '"') && word.length <= 2) {
      if (!/^(?:[rbuft]|[rbft]{2})$/iu.test(word)) stop();
      this.string(word.toLowerCase(), at);
    } else this.put('id', word, at);
  }

  string(prefix, from = this.at) {
    const { source, python } = this;
    const one = source[this.at];
    const col = from - this.rowStart;
    const quote = python && source.startsWith(one.repeat(3), this.at) ? one.repeat(3) : one;
    const fields = python ? /[ft]/u.test(prefix) : one === '`';
    // Two Python strings side by side are one string.
    const last = this.out.at(-1);
    if (python && !this.fresh && (last?.k === 'str' || (last?.made && last.v === ')'))) this.mark('+');
    let text = '';
    let split = false;
    this.at += quote.length;
    while (!source.startsWith(quote, this.at)) {
      const ch = source[this.at];
      if (ch === undefined || (ch === '\n' && quote.length === 1 && one !== '`')) stop();
      if (ch === '\n') this.newline(this.at);
      if (ch === '\\') text += this.escape(prefix.includes('r'), prefix.includes('b'));
      else if (python && fields && (source.startsWith('{{', this.at) || source.startsWith('}}', this.at))) {
        text += ch;
        this.at += 2;
      } else if (fields && (python ? ch === '{' : source.startsWith('${', this.at))) {
        if (!split) this.mark('(');
        split = true;
        this.put('str', text, from, { col });
        text = '';
        this.at += python ? 1 : 2;
        this.field();
      } else {
        text += ch;
        this.at += 1;
      }
    }
    this.at += quote.length;
    this.put('str', text, from, { col });
    if (split) this.mark(')');
  }

  field() {
    this.mark('+');
    this.mark('(');
    this.code(true);
    this.mark(')');
    this.mark('+');
    if (!this.python) {
      this.at += 1;
      return;
    }
    // `=`, `!r` and the format after `:`, where a quote is only a character and a nested field is code again.
    for (let ch = this.source[this.at]; ch !== '}'; ch = this.source[this.at]) {
      if (ch === undefined || ch === '\n') stop();
      this.at += 1;
      if (ch === '{') this.field();
    }
    this.at += 1;
  }

  escape(raw, bytes) {
    const { source } = this;
    const next = source[this.at + 1];
    if (next === undefined) stop();
    if (next === '\n') this.newline(this.at + 1);
    if (raw) {
      this.at += 2;
      return `\\${next}`;
    }
    const code = /^\\(?:x([\da-f]{2})|([0-7]{1,3})|u([\da-f]{4})|u\{([\da-f]{1,6})\}|U([\da-f]{8}))/iu.exec(source.slice(this.at, this.at + 12));
    if (code && !(bytes && /^\\u/iu.test(code[0]))) {
      const point = code[2] ? Number.parseInt(code[2], 8) : Number.parseInt(code.slice(1).find(Boolean), 16);
      this.at += code[0].length;
      return point <= 0x10ffff ? String.fromCodePoint(point) : UNKNOWN;
    }
    this.at += 2;
    if (next in SIMPLE) return SIMPLE[next];
    if (!this.python) return next === 'x' || next === 'u' ? UNKNOWN : next;
    return next === 'N' ? UNKNOWN : next === 'a' ? '\x07' : `\\${next}`;
  }

  // Division, or the start of a regular expression: the token before it says which, but for a `}`.
  slash() {
    const { at, out } = this;
    const last = out.at(-1);
    let divides = Boolean(last);
    if (last?.k === 'id') divides = !BEFORE_VALUE.has(last.v) || out.at(-2)?.v === '.';
    else if (last?.k === 'op') {
      divides = [']', '}', '++', '--'].includes(last.v) || (last.v === ')' && (last.made || !this.headBefore()));
    }
    const regex = divides && last?.v !== '}' ? null : this.take(REGEX);
    if (divides) {
      if (regex && /["'`(]/u.test(regex[0])) stop();
      this.at = at + (this.source[at + 1] === '=' ? 2 : 1);
      this.put('op', this.source.slice(at, this.at), at);
      return;
    }
    if (!regex || regex[1].includes('v')) stop();
    this.put('re', regex[0], at);
  }

  // Whether the `)` just read closes the head of an `if` or a loop.
  headBefore() {
    let depth = 0;
    for (let index = this.out.length - 1; index >= 0; index -= 1) {
      const { k, v } = this.out[index];
      if (k !== 'op') continue;
      if (v === ')' || v === ']' || v === '}') depth += 1;
      else if (CLOSER[v] && (depth -= 1) === 0) return this.out[index - 1]?.k === 'id' && HEADS.has(this.out[index - 1].v) && this.out[index - 2]?.v !== '.';
    }
    return false;
  }
}

function paired(tokens) {
  const open = [];
  tokens.forEach((token, at) => {
    if (token.k !== 'op') return;
    if (CLOSER[token.v]) open.push(at);
    else if (token.v === ')' || token.v === ']' || token.v === '}') {
      const from = open.pop();
      if (from === undefined || CLOSER[tokens[from].v] !== token.v) stop();
      tokens[from].pair = at;
      token.pair = from;
    }
  });
  if (open.length) stop();
  return tokens;
}

/** The tokens of `source` (`python` or JavaScript), or null when it does not read as that language for certain. */
export function readTokens(source, python) {
  const text = source.replaceAll('\r\n', '\n');
  // Other line ends and control characters end a line for one reader and not for another; a coding line changes the text.
  if (/[\0\r\f\v\u0085\u2028\u2029]/u.test(text)) return null;
  if (python && (/^(?:[^\n]*\n)?[ \t]*#[^\n]*coding[:=]/u.test(text) || (/^\t/mu.test(text) && /^ /mu.test(text)))) return null;
  try {
    const reader = new Reader(text, python);
    reader.code(false);
    return paired(reader.out);
  } catch (e) {
    if (e === STOP || e instanceof RangeError) return null;
    throw e;
  }
}
