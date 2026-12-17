// C01 prune: a read-only report on the text Muse loads into every session of this project. It lists each file with a
// token estimate, flags list lines that only restate the repository (a path that exists) and rules a lint or test could
// hold, and suggests an A/B/C check for the rest. This module has no write call; `litmuse prune` and the whole prompt
// `lit prune` both read it.
import { existsSync, lstatSync, readFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join, relative } from 'node:path';
import { resolveProjectStateRoot } from './workflow-stack.mjs';

const MAX_BYTES = 256 * 1024;
const RULE_DIRS = ['.muse/rules', '.claude/rules', '.cursor/rules'];
export const PRUNE_PROMPT = /^\s*\/?(?:litmuse:)?lit\s+prune\s*$/iu;

// One token per CJK character, one per four other characters: an estimate without a tokenizer.
export function estimateTokens(text) {
  const cjk = (text.match(/[぀-ヿ㐀-鿿가-힯豈-﫿]/gu) ?? []).length;
  return cjk + Math.ceil((text.length - cjk) / 4);
}

const LINT = /\b(?:always|never|use|prefer)\b.*\b(?:indent(?:ation)?|semicolons?|quotes?|tabs?|spaces|trailing (?:commas?|whitespace)|line length|import order|camelcase|snake_case|prettier|eslint|biome)\b/iu;
const LIST_LINE = /^\s*(?:[-*+]\s|\d+\.\s|\|)/u;

function loadedFiles(root, env) {
  const home = env.HOME || homedir();
  const configHome = env.XDG_CONFIG_HOME || join(home, '.config');
  const files = [{ path: join(root, 'AGENTS.md'), shown: 'AGENTS.md' }];
  for (const dir of RULE_DIRS) {
    let names = [];
    try { names = readdirSync(join(root, dir)).filter((n) => /\.mdc?$/u.test(n)).sort(); } catch { names = []; }
    for (const n of names) files.push({ path: join(root, dir, n), shown: `${dir}/${n}` });
  }
  files.push({ path: join(configHome, 'muse', 'AGENTS.md'), shown: "Muse's user rules file" });
  files.push({ path: join(home, '.claude', 'CLAUDE.md'), shown: '~/.claude/CLAUDE.md (Muse loads it as personal context)' });
  return files;
}

function inspect(file, root) {
  let st;
  try { st = lstatSync(file.path); } catch { return null; }
  if (!st.isFile() || st.size > MAX_BYTES) return { path: file.shown, status: 'unreadable', reason: st.isSymbolicLink() ? 'a link' : st.isFile() ? 'too large' : 'not a file' };
  const text = readFileSync(file.path, 'utf8');
  const lines = text.split('\n');
  const restates = [];
  const lint = [];
  lines.forEach((line, i) => {
    if (LIST_LINE.test(line)) {
      for (const [, p] of line.matchAll(/`([^`\s]+)`|(?:^|\s)((?:\.{0,2}\/)?[\w.-]+\/[\w./-]+)/gu)) {
        const candidate = p ?? '';
        if (candidate && !isAbsolute(candidate) && existsSync(join(root, candidate))) { restates.push({ line: i + 1, path: candidate }); break; }
      }
    }
    if (LINT.test(line)) lint.push({ line: i + 1 });
  });
  return { path: file.shown, status: 'read', lines: lines.length, tokens: estimateTokens(text), restates, lint };
}

/** The report as data: { root, files: [...], total }. Reads only. */
export function pruneReport(cwd, env = process.env) {
  const root = resolveProjectStateRoot(cwd);
  const files = loadedFiles(root, env).map((f) => inspect(f, root)).filter(Boolean);
  return { root: relative(cwd, root) || '.', files, total: files.reduce((n, f) => n + (f.tokens ?? 0), 0) };
}

/** The report as text lines. */
export function pruneLines(report) {
  const out = ['LitMuse prune: what Muse loads into every session here (read-only; nothing was changed)'];
  for (const f of report.files) {
    if (f.status !== 'read') { out.push(`  ${f.path}  unreadable (${f.reason})`); continue; }
    out.push(`  ${f.path}  ~${f.tokens} tokens, ${f.lines} lines`);
    for (const r of f.restates) out.push(`    restates the repo: line ${r.line} (${r.path} is in the repository; the model can read it there)`);
    for (const r of f.lint) out.push(`    a lint rule could hold it: line ${r.line}`);
  }
  out.push(`  total ~${report.total} tokens every session`);
  out.push('For the rest, an A/B/C check tells what a line earns: run one task with the file as it is, without it, and with only the lines you would keep, and compare.');
  return out;
}
