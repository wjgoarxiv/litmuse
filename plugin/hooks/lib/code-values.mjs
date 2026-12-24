import { homedir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { UNKNOWN, readTokens } from './code-tokens.mjs';

// What the names in a script stand for: a scope tree over the tokens of code-tokens.mjs, and the values that follow from
// it. started-commands.mjs asks it what a call is handed. Nothing is run and nothing is guessed: a name set twice, a list
// another place may change or a parameter with callers this file does not see has no known value.
//
// A value is `{ text, made }` (`made`: the string tokens it was put together from), `{ list }`, `{ none: true }` for one left
// out, or `{ open: true, many, says, id }`: not known, `many` when it may be any number of words, `says` its source when it is
// one word (`None`), `id` equal for two values only when they are certainly the same.

export class Unread extends Error {}
export const unread = () => { throw new Unread(); };

const MAX_WORK = 4_000_000;
const MAX_DEPTH = 16;
const MAX_CALL_DEPTH = 5;
const MAX_FRAMES = 60;
const ASSIGNS = new Set(['=', '+=', '-=', '*=', '/=', '%=', '**=', '//=', '@=', '&=', '|=', '^=', '<<=', '>>=', '>>>=', '&&=', '||=', '??=', ':=']);
const CHANGES_LIST = new Set(['push', 'unshift', 'splice', 'pop', 'shift', 'reverse', 'sort', 'fill', 'copyWithin', 'append', 'extend', 'insert', 'remove', 'clear']);
const ADDS_ITEMS = new Set(['push', 'append', 'extend']);
// Calls that read a list they are handed and leave it as it is.
const KEEPS_LIST = new Set(['exec', 'execSync', 'execFile', 'execFileSync', 'spawn', 'spawnSync', 'fork', 'run', 'call', 'check_call', 'check_output', 'Popen',
  'log', 'error', 'warn', 'info', 'print', 'len', 'String', 'str', 'repr', 'stringify', 'dumps', 'join', 'isArray', 'list', 'tuple', 'set', 'sorted', 'Set',
  'equal', 'deepEqual', 'strictEqual', 'deepStrictEqual', 'write', 'includes', 'test']);
// Calls that give the same answer to the same words.
const SAME_ANSWER = new Set(['join', 'resolve', 'String', 'str', 'Path', 'dirname', 'realpathSync', 'realpath', 'abspath', 'normalize', 'fileURLToPath', 'fspath',
  'cwd', 'getcwd', 'tmpdir', 'gettempdir', 'mkdtempSync', 'mkdtemp', 'TemporaryDirectory']);
const SAME_PATH = new Set(['String', 'str', 'Path', 'realpathSync', 'realpath', 'abspath', 'normalize', 'fileURLToPath', 'fspath', 'resolve', 'absolute']);
const BLOCK_HEADS = new Set(['if', 'while', 'for', 'switch', 'with', 'catch']);
const OPEN = { open: true };
export const known = (value) => value?.text !== undefined && !value.text.includes(UNKNOWN);

export class Script {
  constructor(tokens, python, { file, cwd }) {
    Object.assign(this, { tokens, python, file, cwd, work: 0, cache: new Map(), scopes: [], functions: [] });
    this.around = [];
    const open = [];
    tokens.forEach((token, at) => {
      if (token.pair < at) open.pop();
      this.around.push(open.at(-1) ?? -1);
      if (token.pair > at) open.push(at);
    });
    this.findFunctions();
    this.findScopes();
    this.findNames();
  }

  static read(source, python, place) {
    const tokens = readTokens(source, python);
    return tokens && new Script(tokens, python, place);
  }

  spend(count = 1) {
    this.work += count;
    if (this.work > MAX_WORK) unread();
  }

  once(key, find) {
    if (!this.cache.has(key)) this.cache.set(key, find());
    return this.cache.get(key);
  }

  is(at, v) { return this.tokens[at]?.k === 'op' && this.tokens[at].v === v; }

  word(at, v) { return this.tokens[at]?.k === 'id' && (v === undefined || this.tokens[at].v === v); }

  // `name` in `a.name`, `a?.name`, `this.#name`.
  member(at) { return this.is(at - 1, '.') || this.is(at - 1, '?.') || this.is(at - 1, '#'); }

  // A range cut at `mark` outside its brackets.
  split(from, to, mark = ',') {
    const out = [];
    let start = from;
    for (let at = from; at < to; at += 1) {
      this.spend();
      if (this.tokens[at].pair > at) at = this.tokens[at].pair;
      else if (this.is(at, mark)) {
        out.push([start, at]);
        start = at + 1;
      }
    }
    if (start < to) out.push([start, to]);
    return out;
  }

  inside(open) { return this.split(open + 1, this.tokens[open].pair); }

  // Where the statement that holds `at` begins; its line in Python.
  lineStart(at) {
    let from = at;
    while (from > 0 && !this.tokens[from].first && !(this.python && this.is(from - 1, ';'))) from -= 1;
    return from;
  }

  lineEnd(at) {
    let to = at + 1;
    while (to < this.tokens.length && !this.tokens[to].first && !(this.python && this.is(to, ';'))) to += 1;
    return to;
  }

  // Where the expression at `from` ends.
  end(from) {
    if (this.python) {
      const stop = this.lineEnd(from);
      return Math.min(stop, this.split(from, stop).at(0)?.[1] ?? stop);
    }
    let at = from;
    while (at < this.tokens.length) {
      this.spend();
      const { k, v, pair, first } = this.tokens[at];
      if (k === 'op' && (v === ';' || v === ',' || pair < at)) break;
      if (first && at > from) {
        const last = this.tokens[at - 1];
        const carries = last.k === 'op' && !(last.pair < at - 1) && last.v !== '++' && last.v !== '--';
        const joins = k === 'op' ? !['{', '++', '--', '!', '~', '@', '#'].includes(v) : ['in', 'instanceof', 'of'].includes(v);
        if (!carries && !joins) break;
      }
      at = (pair > at ? pair : at) + 1;
    }
    return at;
  }

  // --- functions, scopes, names ---

  addFunction(params, body, { name = null, nameAt = -1, hidden = false }) {
    this.functions.push({ name, nameAt, params, from: params[0], body: body[0], to: body[1], hidden, id: this.functions.length });
  }

  bodyAt(at) { return [at, this.is(at, '{') ? this.tokens[at].pair + 1 : this.end(at)]; }

  // `hidden`: something this file does not see may call it (a decorator, a method, a callback).
  findFunctions() {
    const { tokens } = this;
    tokens.forEach((token, at) => {
      if (this.python) {
        if (this.word(at, 'lambda')) {
          let colon = at + 1;
          while (colon < tokens.length && !this.is(colon, ':')) colon = Math.max(colon, tokens[colon].pair ?? 0) + 1;
          this.addFunction([at + 1, colon], [colon + 1, this.end(colon + 1)], { hidden: true });
        }
        if (!this.word(at, 'def') || !this.is(at + 2, '(')) return;
        const close = tokens[at + 2].pair;
        let body = close + 1;
        while (body < tokens.length && !this.is(body, ':')) body = Math.max(body, tokens[body].pair ?? 0) + 1;
        const head = this.lineStart(at);
        let to = this.lineEnd(body);
        while (to < tokens.length && (!tokens[to].first || tokens[to].col > tokens[head].col)) to += 1;
        const self = ['self', 'cls'].includes(tokens[at + 3].v);
        this.addFunction([at + 3, close], [body + 1, to], { name: tokens[at + 1].v, nameAt: at + 1, hidden: self || (head > 0 && this.is(this.lineStart(head - 1), '@')) });
        return;
      }
      if (this.is(at, '=>')) {
        const params = this.is(at - 1, ')') ? [tokens[at - 1].pair + 1, at - 1] : [at - 1, at];
        this.addFunction(params, this.bodyAt(at + 1), this.nameFor(this.is(at - 1, ')') ? params[0] - 1 : at - 1));
      } else if (this.word(at, 'function') && !this.member(at)) {
        let list = at + 1;
        if (this.is(list, '*')) list += 1;
        const own = this.word(list) ? list : -1;
        if (own >= 0) list += 1;
        if (!this.is(list, '(')) return;
        const lead = this.word(at - 1, 'async') ? at - 1 : at;
        const statement = lead === 0 || this.is(lead - 1, ';') || this.is(lead - 1, '{') || this.is(lead - 1, '}') || this.word(lead - 1, 'export')
          || (tokens[lead].first && !(tokens[lead - 1].k === 'op' && !(tokens[lead - 1].pair < lead)));
        const name = own >= 0 && statement ? { name: tokens[own].v, nameAt: own } : own < 0 ? this.nameFor(at) : { hidden: true };
        this.addFunction([list + 1, tokens[list].pair], this.bodyAt(tokens[list].pair + 1), name);
      } else if (this.word(at) && this.is(at + 1, '(') && this.is(tokens[at + 1].pair + 1, '{') && !this.word(at - 1, 'function') && !this.is(at - 1, '*')
        && !BLOCK_HEADS.has(token.v) && !this.member(at)) {
        this.addFunction([at + 2, tokens[at + 1].pair], this.bodyAt(tokens[at + 1].pair + 1), { hidden: true });
      }
    });
  }

  // `const name = (…) => …`: the name the function goes by.
  nameFor(at) {
    const lead = this.word(at - 1, 'async') ? at - 1 : at;
    if (!this.is(lead - 1, '=') || !this.word(lead - 2) || !['const', 'let', 'var'].includes(this.tokens[lead - 3]?.v)) return { hidden: true };
    return { name: this.tokens[lead - 2].v, nameAt: lead - 2 };
  }

  findScopes() {
    const { tokens, scopes } = this;
    const add = (from, to, fn = null) => scopes.push({ from, to, fn, names: new Map() });
    add(0, tokens.length);
    for (const fn of this.functions) add(fn.from, fn.to, fn);
    if (!this.python) {
      tokens.forEach(({ pair }, at) => {
        if (!(pair > at)) return;
        if (this.is(at, '{')) add(at, pair + 1);
        // `for (const x of list) …`, `catch (e) {…}`: the head and what it rules.
        else if (this.is(at, '(') && (this.word(at - 1, 'for') || this.word(at - 1, 'catch') || (this.word(at - 1, 'await') && this.word(at - 2, 'for')))) add(at, this.bodyAt(pair + 1)[1]);
      });
    }
    // Wider first, so the last one that holds a place is the innermost.
    scopes.sort((a, b) => a.from - b.from || b.to - a.to);
    const open = [];
    let next = 0;
    this.scopeAt = tokens.map((_, at) => {
      while (open.length && open.at(-1).to <= at) open.pop();
      while (next < scopes.length && scopes[next].from <= at) {
        const scope = scopes[next];
        next += 1;
        if (scope.to <= at) continue;
        while (open.length && open.at(-1).to <= at) open.pop();
        scope.parent = open.at(-1) ?? null;
        open.push(scope);
      }
      return open.at(-1);
    });
  }

  functionAt(at) {
    let scope = this.scopeAt[at];
    while (scope && !scope.fn) scope = scope.parent;
    return scope?.fn ?? null;
  }

  declare(scope, at, about) {
    const { v } = this.tokens[at];
    const entry = { name: v, at, scope, writes: [], uses: [], ...about };
    if (scope.names.has(v)) scope.names.get(v).twice = true;
    else scope.names.set(v, entry);
  }

  findNames() {
    const { tokens } = this;
    // Parameters, `a`, `a = b`, `...a`, `*a`, `**a`; the names in a pattern have no known value.
    for (const scope of this.scopes.filter((s) => s.fn)) {
      const { fn } = scope;
      fn.takes = this.split(...fn.params).map(([from, to]) => {
        const stars = this.is(from, '**') ? 2 : this.is(from, '...') || this.is(from, '*') ? 1 : 0;
        const at = from + (stars ? 1 : 0);
        const [, sum] = this.split(at, to, '=');
        const plain = this.word(at) && (at + 1 === to || this.is(at + 1, '=') || (this.python && this.is(at + 1, ':')));
        const param = { at: plain ? at : -1, name: plain ? tokens[at].v : null, stars, instead: sum ?? null };
        if (plain) this.declare(scope, at, { param });
        else for (let next = at; next < to; next += 1) if (this.word(next) && !this.member(next) && !this.is(next + 1, ':')) this.declare(scope, next, { param });
        return param;
      });
    }
    this.shared = new Set();
    tokens.forEach((token, at) => {
      if (token.k !== 'id' || this.member(at)) return;
      const scope = this.scopeAt[at];
      if (this.python) {
        if (this.word(this.lineStart(at), 'global') || this.word(this.lineStart(at), 'nonlocal')) this.shared.add(token.v);
        if (!this.pythonSets(at)) return;
        let home = scope;
        while (!home.names.has(token.v) && !home.fn && home.parent) home = home.parent;
        if (!home.names.has(token.v)) this.declare(home, at, {});
        return;
      }
      if (['const', 'let', 'var'].includes(token.v)) {
        let home = scope;
        if (token.v === 'var') while (!home.fn && home.parent) home = home.parent;
        for (let from = at + 1; ;) {
          if (this.word(from)) this.declare(home, from, { value: this.is(from + 1, '=') ? from + 2 : null });
          else if (tokens[from]?.pair > from) {
            for (let next = from + 1; next < tokens[from].pair; next += 1) if (this.word(next) && !this.member(next) && !this.is(next + 1, ':')) this.declare(home, next, {});
          } else break;
          const past = Math.max(from, tokens[from].pair ?? 0) + 1;
          const to = this.is(past, '=') ? this.end(past + 1) : past;
          if (!this.is(to, ',')) break;
          from = to + 1;
        }
      } else if ((this.word(at - 1, 'function') || (this.is(at - 1, '*') && this.word(at - 2, 'function')) || this.word(at - 1, 'class')) && tokens[at].k === 'id') {
        this.declare(scope, at, {});
      } else if (this.is(at - 1, '(') && this.word(at - 2, 'catch')) this.declare(scope, at, {});
    });
    // Each use, and each place that gives a name another value or its list other items.
    tokens.forEach((token, at) => {
      if (token.k !== 'id' || this.member(at)) return;
      const entry = this.nameAt(at);
      if (!entry) return;
      entry.uses.push(at);
      if (this.python ? this.pythonSets(at) || this.changesItems(at) : at !== entry.at && (this.setsAgain(at) || this.changesItems(at))) entry.writes.push(at);
    });
  }

  /** The declaration the name at `at` stands for, or null when this file declares none. */
  nameAt(at) {
    const { v } = this.tokens[at];
    for (let scope = this.scopeAt[at]; scope; scope = scope.parent) if (scope.names.has(v)) return scope.names.get(v);
    return null;
  }

  changesItems(at) {
    const next = this.tokens[at + 1];
    if (next?.k !== 'op') return false;
    let past = at + 1;
    if (next.v === '.' || next.v === '?.') {
      if (CHANGES_LIST.has(this.tokens[at + 2]?.v)) return true;
      past = at + 3;
    } else if (next.v === '[') {
      past = next.pair + 1;
      // Reading one item changes nothing; a call or a member of it may.
      if (['(', '.', '?.', '['].some((v) => this.is(past, v))) return true;
    } else return false;
    return this.tokens[past]?.k === 'op' && (ASSIGNS.has(this.tokens[past].v) || ['++', '--'].includes(this.tokens[past].v)) && !(this.python && this.around[at] >= 0 && this.is(this.around[at], '('));
  }

  setsAgain(at) {
    const next = this.tokens[at + 1];
    if (next?.k === 'op' && (ASSIGNS.has(next.v) || next.v === '++' || next.v === '--')) return true;
    if (this.is(at - 1, '++') || this.is(at - 1, '--')) return true;
    if (this.is(at - 1, '(') && this.word(at - 2, 'for') && ['of', 'in'].includes(next?.v)) return true;
    // `[a, name] = …`, `({ name } = …)`
    for (let open = this.around[at]; open >= 0 && !this.is(open, '('); open = this.around[open]) if (this.is(this.tokens[open].pair + 1, '=')) return true;
    return false;
  }

  pythonSets(at) {
    const next = this.tokens[at + 1];
    if (next?.k === 'op' && next.v === ':=') return true;
    if (next?.k === 'op' && ASSIGNS.has(next.v)) return !this.is(this.around[at], '(') || this.tokens[this.around[at]].pair < at;
    if (next?.k === 'op' && next.v === ':' && this.lineStart(at) === at && !['else', 'try', 'finally', 'except'].includes(this.tokens[at].v)) return true;
    if (['as', 'global', 'nonlocal', 'def', 'class', 'del', 'except'].includes(this.tokens[at - 1]?.v) && this.word(at - 1)) return true;
    const start = this.lineStart(at);
    if (this.word(start, 'import') || this.word(start, 'from')) return at > start && !this.word(at, 'import');
    // `for name in`, `for a, (b, name) in`
    let from = at - 1;
    while (from >= start && (this.is(from, ',') || this.is(from, '(') || this.is(from, '*') || this.is(from, ')') || (this.word(from) && !this.word(from, 'for') && !this.word(from, 'in')))) from -= 1;
    if (this.word(from, 'for')) return !this.tokens.slice(from, at).some((t) => t.v === 'in');
    // `cmd, n = …`, `(n, cmd) = …`: an `=` outside every bracket.
    const end = this.lineEnd(at);
    for (let to = at + 1; to < end; to = Math.max(to, this.tokens[to].pair > to ? this.tokens[to].pair : 0) + 1) {
      if (this.is(to, '=') && this.around[to] < 0) return this.around[at] < 0 ? this.is(at + 1, ',') || this.is(at - 1, ',') : !this.is(this.around[at] - 1, ']') && !(this.word(this.around[at] - 1) && !this.is(this.around[at], '{'));
    }
    return false;
  }

  // Whether a name gets one value at most, whatever that is.
  settled(entry) {
    if (!entry || entry.twice || this.shared.has(entry.name)) return false;
    const given = this.python ? Boolean(entry.param) : entry.param || entry.value != null || !['let', 'var'].includes(this.tokens[entry.at - 1]?.v);
    return entry.writes.length + (given ? 1 : 0) <= 1;
  }

  // Whether another place may change the list this name holds: a second name for it, or a call not known to only read it.
  escapes(entry, trail = new Set()) {
    if (trail.has(entry)) return false;
    trail.add(entry);
    return entry.uses.some((at) => {
      this.spend();
      if (at === entry.at || this.is(at + 1, '.') || this.is(at + 1, '?.') || this.is(at + 1, '[') || this.is(at - 1, '...') || this.is(at - 1, '*') || this.is(at - 1, '**')) return false;
      if (this.python && entry.writes.includes(at)) return false;
      if (this.word(at - 1, 'of') || this.word(at - 1, 'in')) return false;
      const open = this.around[at];
      if (!this.is(open, '(') || this.tokens[open].made || !this.word(open - 1) || !(this.is(at - 1, '(') || this.is(at - 1, ',') || (this.python && this.is(at - 1, '=')))) return !this.is(at + 1, '+') && !this.is(at - 1, '+');
      const callee = this.tokens[open - 1].v;
      if (KEEPS_LIST.has(callee) || BLOCK_HEADS.has(callee)) return false;
      const target = !this.member(open - 1) && this.nameAt(open - 1);
      const fn = target && this.functions.find((f) => f.nameAt === target.at);
      return !fn || fn.takes.some((param) => param.at < 0 || this.nameAt(param.at).writes.length || this.escapes(this.nameAt(param.at), trail));
    });
  }

  // --- values ---

  /** Source text as something to compare: two ranges with one key give one value. '' when that is not certain. */
  key(from, to, frame) {
    const parts = [];
    for (let at = from; at < to; at += 1) {
      this.spend();
      const { k, v, made } = this.tokens[at];
      if (k === 'str') parts.push(JSON.stringify(v));
      else if (k !== 'id') {
        if (v === '[' || k === 're') return '';
        if (!made || v === '+') parts.push(v);
      } else if (this.is(at + 1, '(')) {
        if (!SAME_ANSWER.has(v)) return '';
        parts.push(v);
      } else if (this.member(at)) {
        if (this.tokens.filter((t, place) => t.v === v && this.is(place - 1, '.') && this.is(place + 1, '=')).length > 1) return '';
        parts.push(v);
      } else {
        const entry = this.nameAt(at);
        if (entry && !this.settled(entry)) return '';
        const id = entry && frame.has(entry) ? this.identity(frame.get(entry)) : `${v}@${entry?.at ?? -1}`;
        if (!id) return '';
        parts.push(id);
      }
    }
    return parts.join(' ');
  }

  /** What a value certainly is: its text when known, else where it comes from. */
  identity(value) {
    if (!value) return '';
    if (known(value)) return value.text;
    return value.id ?? (value.range ? this.key(...value.range) : '');
  }

  notKnown(from, to, frame) {
    return { open: true, says: to === from + 1 ? this.tokens[from].v : '', range: [from, to, frame] };
  }

  /** The value of the expression between two tokens; `frame` holds those of the parameters around it. */
  value(from, to, frame, depth = 0) {
    this.spend();
    const none = this.notKnown(from, to, frame);
    if (from >= to || depth > MAX_DEPTH) return none;
    const { k, v, pair, made } = this.tokens[from];
    const last = to - 1;
    if (this.is(from, '(') && pair === last && (made || this.split(from + 1, last).length === 1) && !this.is(last - 1, ',')) return { ...this.value(from + 1, last, frame, depth + 1), ...(made ? { range: none.range } : {}) };
    for (let at = from; at < to; at = Math.max(at, this.tokens[at].pair ?? 0) + 1) {
      const { k: kind, v: op } = this.tokens[at];
      if (kind === 'op' ? ['?', '||', '&&', '??', '=>', ',', '='].includes(op) : this.python && kind === 'id' && ['if', 'or', 'and', 'not', 'lambda'].includes(op)) return none;
    }
    const sums = this.split(from, to, '+');
    if (sums.length > 1) {
      const parts = sums.map(([a, b]) => this.value(a, b, frame, depth + 1));
      if (parts.some((part) => part.list)) return { list: parts.flatMap((part) => part.list ?? [{ ...OPEN, many: true }]) };
      if (parts.every((part) => part.text === undefined)) return none;
      return { text: parts.map((part) => part.text ?? UNKNOWN).join(''), made: parts.flatMap((part) => part.made ?? []), range: none.range };
    }
    if (from === last) {
      if (k === 'str') return { text: v, made: [from] };
      if (k === 'num' && /^\d+$/u.test(v)) return { text: v };
      return k === 'id' ? this.named(from, frame, depth) ?? none : none;
    }
    if (this.is(from, '{') && from + 1 === last) return { none: true };
    const loops = this.tokens.slice(from + 1, last).some((t, step) => t.k === 'id' && t.v === 'for' && this.around[from + 1 + step] === from);
    if (pair === last && !loops && (this.is(from, '[') || (this.python && this.is(from, '(')))) return { list: this.items(this.inside(from), frame, depth) };
    return this.path(from, to, frame, depth) ?? none;
  }

  // Each argument or element as a value; a list handed on whole (`...list`, `*list`) as its items.
  items(ranges, frame, depth = 0) {
    return ranges.flatMap(([from, to]) => {
      if (!this.is(from, '...') && !(this.python && this.is(from, '*'))) return [this.value(from, to, frame, depth + 1)];
      return this.value(from + 1, to, frame, depth + 1).list ?? [{ ...OPEN, many: true }];
    });
  }

  named(at, frame, depth) {
    const { v } = this.tokens[at];
    const entry = this.nameAt(at);
    if (!entry) {
      if (!this.file) return null;
      return v === '__file__' || v === '__filename' ? { text: this.file } : v === '__dirname' ? { text: dirname(this.file) } : null;
    }
    if (entry.twice || this.shared.has(v)) return null;
    if (entry.param) return entry.writes.length ? null : frame.get(entry) ?? null;
    let from = entry.value;
    // A list that is only added to begins as it was written; what comes after that may be there or not.
    const adds = entry.writes.filter((use) => this.is(use + 1, '.') && ADDS_ITEMS.has(this.tokens[use + 2].v) && this.is(use + 3, '('));
    const writes = entry.writes.filter((use) => !adds.includes(use));
    if (this.python) {
      const [place] = writes;
      if (writes.length !== 1 || this.lineStart(place) !== place || !this.is(place + 1, '=') || this.split(place + 2, this.lineEnd(place)).length !== 1) return null;
      from = place + 2;
    } else if (writes.length || from == null) return null;
    const read = (values) => this.value(from, this.end(from), values, depth + 1);
    const value = this.functionAt(from) ? read(frame) : this.once(`value ${from}`, () => read(new Map()));
    if (value.list && this.escapes(entry)) return null;
    if (!adds.length) return value;
    return value.list ? { list: [...value.list, { ...OPEN, many: true, may: adds.flatMap((use) => this.items(this.inside(use + 3), new Map(), depth)).flatMap((item) => item.list ?? [item]) }] } : null;
  }

  // A path put together from known pieces: `join(root, 'bin/x.js')`, `Path(__file__).parent / 'x.py'`.
  path(from, to, frame, depth) {
    const last = to - 1;
    const spelled = to - from > 12 ? '' : this.tokens.slice(from, to).map((t) => t.v).join('');
    if (spelled === 'process.execPath') return { text: 'node' };
    if (spelled === 'sys.executable') return { text: 'python3' };
    if (this.file && spelled === 'import.meta.dirname') return { text: dirname(this.file) };
    if (this.file && (spelled === 'import.meta.url' || spelled === 'import.meta.filename')) return { text: this.file };
    if (['homedir()', 'os.homedir()', 'Path.home()', 'process.env.HOME', 'os.environ[HOME]'].includes(spelled)) return { text: homedir() };
    if (this.cwd && ['process.cwd()', 'os.getcwd()', 'Path.cwd()'].includes(spelled)) return { text: this.cwd };
    const sure = ([a, b]) => {
      const value = this.value(a, b, frame, depth + 1);
      return known(value) ? value : null;
    };
    const put = (text, parts) => ({ text, made: parts.flatMap((part) => part.made ?? []) });
    // Python's `join` and `/` start over at an absolute part.
    const joined = (words) => words.reduce((path, word) => (isAbsolute(word) ? word : join(path, word)), '');
    if (this.python) {
      const parts = this.split(from, to, '/').map(sure);
      if (parts.length > 1) return parts.every(Boolean) ? put(joined(parts.map((p) => p.text)), parts) : null;
      const base = this.word(last, 'parent') && this.is(last - 1, '.') ? sure([from, last - 1]) : null;
      if (base) return put(dirname(base.text), [base]);
    }
    if (!this.is(last, ')')) return null;
    const open = this.tokens[last].pair;
    if (open <= from || !this.word(open - 1)) return null;
    const name = this.tokens[open - 1].v;
    if (this.python && (name === 'list' || name === 'tuple') && open === from + 1) return this.value(open + 1, last, frame, depth + 1);
    if (this.python && open + 1 === last && this.is(open - 2, '.') && (name === 'resolve' || name === 'absolute')) return sure([from, open - 2]);
    const owner = this.tokens.slice(from, open - 1).map((t) => t.v).join('');
    if (!['', 'new', 'path.', 'os.path.', 'os.', 'fs.', 'pathlib.', 'url.'].includes(owner)) return null;
    const args = this.inside(open).map(sure);
    if (!args.length || !args.every(Boolean)) return null;
    const words = args.map((arg) => arg.text);
    if (name === 'URL') return owner === 'new' && this.file && words[1] === this.file ? put(resolve(dirname(this.file), words[0]), args) : null;
    if (name === 'join') return put(this.python ? joined(words) : join(...words), args);
    if (name === 'resolve' && !this.python) return this.cwd || words.some(isAbsolute) ? put(resolve(this.cwd ?? '/', ...words), args) : null;
    if (words.length > 1) return name === 'Path' ? put(joined(words), args) : null;
    if (name === 'dirname') return put(dirname(words[0]), args);
    return SAME_PATH.has(name) ? put(words[0], args) : null;
  }

  // --- calls ---

  /** What a call is handed: `ranges` and `values` by position, `byName` by name (Python). */
  given(open, frame) {
    const byName = new Map();
    const ranges = this.inside(open).filter(([from, to]) => {
      if (this.python && this.is(from, '**')) {
        const entry = to === from + 2 && this.word(from + 1) ? this.nameAt(from + 1) : null;
        for (const [name, value] of (entry && frame.get(entry)?.byName) ?? unread()) byName.set(name, value);
        return false;
      }
      if (!this.python || !this.word(from) || !this.is(from + 1, '=')) return true;
      byName.set(this.tokens[from].v, this.value(from + 2, to, frame));
      return false;
    });
    return { ranges, byName, values: this.items(ranges, frame) };
  }

  /** The parameter values that can hold at a place, one map per way to get there; one empty map outside every function. */
  frames(at, depth = 0) {
    const fn = this.functionAt(at);
    if (!fn) return [new Map()];
    return this.once(`frames ${fn.id} ${depth}`, () => this.callers(fn, depth) ?? this.blind(fn, depth));
  }

  // Nothing is known of what the function is handed, only that a parameter is the same thing wherever it is named.
  blind(fn, depth) {
    const outer = this.functionAt(fn.from - 1);
    const around = outer && outer !== fn && depth < MAX_CALL_DEPTH ? this.frames(fn.from - 1, depth + 1) : [new Map()];
    return around.map((frame) => {
      const own = new Map(frame);
      for (const param of fn.takes) if (param.at >= 0) own.set(this.nameAt(param.at), { ...OPEN, many: param.stars > 0, says: param.name, id: `${param.name}@${param.at}` });
      return own;
    });
  }

  // One frame per call of the function; null when nothing calls it or a caller cannot be followed.
  callers(fn, depth) {
    if (fn.hidden || fn.nameAt < 0 || depth > MAX_CALL_DEPTH) return null;
    const entry = this.nameAt(fn.nameAt);
    if (!entry || entry.twice || entry.at !== fn.nameAt || entry.writes.length > (this.python ? 1 : 0) || this.shared.has(fn.name)) return null;
    const out = [];
    for (const at of entry.uses) {
      if (at === fn.nameAt) continue;
      if (!this.is(at + 1, '(')) return null;
      for (const frame of this.frames(at, depth + 1)) {
        out.push(this.bind(fn, at + 1, frame));
        if (out.length > MAX_FRAMES) return null;
      }
    }
    return out.length ? out : null;
  }

  bind(fn, open, frame) {
    const { byName, values } = this.given(open, frame);
    const own = new Map(frame);
    fn.takes.forEach((param, index) => {
      if (param.at < 0) return;
      const entry = this.nameAt(param.at);
      const shifted = values.slice(0, index + 1).some((value) => value.many);
      if (param.stars === 2) own.set(entry, { ...OPEN, byName: new Map([...byName].filter(([name]) => !fn.takes.some((other) => other.name === name))) });
      else if (param.stars) own.set(entry, { list: shifted ? [{ ...OPEN, many: true }] : values.slice(index) });
      else if (shifted) own.set(entry, { ...OPEN, says: param.name });
      else own.set(entry, byName.get(param.name) ?? values[index] ?? (param.instead ? this.value(...param.instead, new Map()) : { none: true }));
    });
    return own;
  }
}
