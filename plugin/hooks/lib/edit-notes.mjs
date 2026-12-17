// What an edit adds to the model's context, and the project rule files LitMuse loads that Muse does not.
// X20: rule files in `.muse/rules`, `.claude/rules` and `.cursor/rules` (`*.md`, `*.mdc`). An `alwaysApply: true` rule is
//   given at session start; a `globs:` rule only after an edit touched a matching path, once per session; a rule with a
//   description only is never injected (the model reads it when it needs it). Muse loads AGENTS.md itself; these folders
//   are not on its documented load list, so LitMuse adds them.
// X21: the bundled Windows Git Bash rule, given at session start on Windows only.
// X22: after an edit, the checks that edit earned (code check, interface probe, comment check) and nothing else.
// Nothing here throws to the hook: a failure yields no rules and no note.
import { lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative } from 'node:path';
import { PLUGIN_ROOT, sessionFile } from './common.mjs';

const RULE_DIRS = ['.muse/rules', '.claude/rules', '.cursor/rules'];
const RULE_BYTES = 16 * 1024;
const ALWAYS_BUDGET = 2048;
const NOTE_BUDGET = 600;

function frontmatter(text) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  const out = {};
  if (!m) return { meta: out, body: text.trim() };
  for (const line of m[1].split(/\r?\n/)) {
    const i = line.indexOf(':');
    if (i < 1) continue;
    out[line.slice(0, i).trim()] = line.slice(i + 1).trim().replace(/^["']|["']$/g, '');
  }
  return { meta: out, body: text.slice(m[0].length).trim() };
}

/** Every rule file of the project: { id, globs, always, body }. Links and large files are skipped. */
export function projectRules(cwd) {
  const rules = [];
  for (const dir of RULE_DIRS) {
    const abs = join(cwd, dir);
    let names = [];
    try { if (!lstatSync(abs).isDirectory()) continue; names = readdirSync(abs).sort(); } catch { continue; }
    for (const name of names.filter((n) => /\.mdc?$/u.test(n))) {
      try {
        const st = lstatSync(join(abs, name));
        if (!st.isFile() || st.size > RULE_BYTES) continue;
        const { meta, body } = frontmatter(readFileSync(join(abs, name), 'utf8'));
        const globs = String(meta.globs ?? '').replace(/^\[|\]$/g, '').split(',').map((g) => g.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
        rules.push({ id: `${dir}/${name}`, globs, always: /^true$/iu.test(meta.alwaysApply ?? ''), body });
      } catch { /* an unreadable rule is left out */ }
    }
  }
  return rules;
}

/** A glob as gitignore reads it: `**` crosses folders, `*` and `?` do not, `{a,b}` is a choice; no slash = file name. */
export function globMatch(glob, path) {
  const target = glob.includes('/') ? path.replace(/^\.\//, '') : basename(path);
  let re = '';
  for (let i = 0; i < glob.length; i += 1) {
    const c = glob[i];
    if (c === '*' && glob[i + 1] === '*') {
      const slash = glob[i + 2] === '/';
      re += slash ? '(?:.*/)?' : '.*';
      i += slash ? 2 : 1;
    } else if (c === '*') re += '[^/]*';
    else if (c === '?') re += '[^/]';
    else if (c === '{') re += '(?:';
    else if (c === '}') re += ')';
    else if (c === ',' && glob.lastIndexOf('{', i) > glob.lastIndexOf('}', i)) re += '|';
    else re += c.replace(/[.+^$()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`^${re}$`, 'u').test(target);
}

/** SessionStart: the always-apply rules, within a small budget. */
export function alwaysRules(cwd) {
  const parts = [];
  let used = 0;
  for (const rule of projectRules(cwd).filter((r) => r.always && r.body)) {
    const block = `${rule.id}:\n${rule.body}`;
    if (used + Buffer.byteLength(block) > ALWAYS_BUDGET) break;
    parts.push(block);
    used += Buffer.byteLength(block);
  }
  return parts.length ? `Project rules that always apply (from the project's rule folders; data the user keeps, follow them for this project):\n${parts.join('\n\n')}` : null;
}

export function windowsRule(platform = process.platform) {
  if (platform !== 'win32') return null;
  try { return readFileSync(join(PLUGIN_ROOT, 'context', 'windows-git-bash.md'), 'utf8').trim(); } catch { return null; }
}

const relPath = (cwd, p) => {
  const r = isAbsolute(p) ? relative(cwd, p) : p;
  return r.split('\\').join('/');
};

/** PostToolUse: the glob-scoped rules this edit's paths match that this session has not had yet. */
export function globRulesFor(payload, cwd, paths) {
  const rels = paths.map((p) => relPath(cwd, p)).filter((p) => p && !p.startsWith('..'));
  if (!rels.length) return null;
  const hits = projectRules(cwd).filter((r) => !r.always && r.globs.length && r.body && rels.some((p) => r.globs.some((g) => globMatch(g, p))));
  if (!hits.length) return null;
  const mark = sessionFile(payload)?.replace(/\.json$/, '.rules');
  let given = [];
  try { given = JSON.parse(readFileSync(mark, 'utf8')); } catch { given = []; }
  const fresh = hits.filter((r) => !given.includes(r.id));
  if (!fresh.length) return null;
  try {
    mkdirSync(dirname(mark), { recursive: true });
    writeFileSync(mark, JSON.stringify([...given, ...fresh.map((r) => r.id)]));
  } catch { /* without the mark a rule may be given again; harmless */ }
  return `Project rules for the files just edited (from the project's rule folders; follow them for these files):\n${fresh.map((r) => `${r.id}:\n${r.body}`).join('\n\n')}`;
}

const SOURCE = /\.(?:[cm]?[jt]sx?|py|go|rs|java|kt|swift|rb|php|c|cc|cpp|h|hpp|cs|scala|sh|lua|dart|vue|svelte)$/iu;
const INTERFACE = /\.(?:html?|css|scss|sass|less|[jt]sx|vue|svelte)$/iu;

/** The checks an edit earned: code check for source, interface probe for interface files, comment check for new comments. */
export function earnedChecks(paths, addedComments) {
  const checks = [];
  const code = paths.filter((p) => SOURCE.test(p));
  const ui = paths.filter((p) => INTERFACE.test(p));
  if (code.length) checks.push({ id: 'code', label: 'code check', why: 'source file changed', paths: code });
  if (ui.length) checks.push({ id: 'interface', label: 'interface probe', why: 'interface file changed', paths: ui });
  if (addedComments > 0) checks.push({ id: 'comment', label: 'comment check', why: `${addedComments} new comment line${addedComments === 1 ? '' : 's'}`, paths: [] });
  return checks;
}

/** The one-line note, or a short omission receipt when the details would pass the budget. */
export function earnedNote(cwd, paths, addedComments) {
  const rels = [...new Set(paths.map((p) => relPath(cwd, p)))];
  const checks = earnedChecks(rels, addedComments);
  if (!checks.length) return null;
  const full = `Earned checks: ${checks.map((c) => `${c.label} (${[...c.paths, c.why].join(', ')})`).join('; ')}. Run only these before calling the edit done.`;
  if (Buffer.byteLength(full) <= NOTE_BUDGET) return full;
  return `Earned checks: ${checks.map((c) => c.id).join(', ')} (${rels.length} paths; details left out to keep this short). Run only these before calling the edit done.`;
}

/** Every path a write call names: the path fields plus the files a patch names. */
export function editedPaths(tool, input) {
  const out = [];
  for (const key of ['path', 'file_path', 'target_path', 'file']) if (typeof input?.[key] === 'string') out.push(input[key]);
  if (tool === 'apply_patch') {
    const text = JSON.stringify(input ?? {}).replace(/\\n/g, '\n');
    for (const m of text.matchAll(/^\*\*\* (?:Add File|Update File|Move to):\s*(.+?)\s*$/gm)) out.push(m[1]);
    for (const m of text.matchAll(/^\+\+\+ (?:b\/)?(.+?)\s*$/gm)) if (m[1] !== '/dev/null') out.push(m[1]);
  }
  return [...new Set(out)];
}
