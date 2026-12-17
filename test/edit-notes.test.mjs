// X20 project rule files (always-apply at session start, glob-scoped only after a matching edit, description-only never),
// X21 the Windows Git Bash rule (Windows only), X22 after an edit the model hears only the checks that edit earned.
import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { earnedChecks, globMatch, windowsRule } from '../plugin/hooks/lib/edit-notes.mjs';

const HOOKS = join(dirname(fileURLToPath(import.meta.url)), '..', 'plugin', 'hooks');

function world() {
  const ws = realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-notes-')));
  const env = { ...process.env, HOME: ws, XDG_DATA_HOME: join(ws, 'd'), XDG_STATE_HOME: join(ws, 's'), LITMUSE_SESSION_STORE: join(ws, 'none') };
  const hook = (name, payload) => {
    const r = spawnSync(process.execPath, [join(HOOKS, `${name}.mjs`)], { input: JSON.stringify({ cwd: ws, session_id: 'n1', ...payload }), cwd: ws, encoding: 'utf8', env, timeout: 60_000 });
    try { return JSON.parse(r.stdout).hookSpecificOutput.additionalContext; } catch { return ''; }
  };
  const rule = (name, text) => { mkdirSync(join(ws, '.claude', 'rules'), { recursive: true }); writeFileSync(join(ws, '.claude', 'rules', name), text); };
  const edit = (path, content = 'x = 1\n') => hook('post-tool-use', { tool_name: 'write_file', tool_input: { path, content } });
  return { ws, hook, rule, edit };
}

test('X20 always-apply at session start; a glob rule only after a matching edit, once; description-only never', () => {
  const w = world();
  w.rule('always.md', '---\nalwaysApply: true\n---\nUse tabs in this repo.\n');
  w.rule('py.md', '---\nglobs: "**/*.py"\n---\nPython files use type hints.\n');
  w.rule('ask.md', '---\ndescription: How we name branches\n---\nBranch names start with the ticket id.\n');
  const start = w.hook('session-start', { source: 'startup' });
  assert.match(start, /Use tabs in this repo/);
  assert.doesNotMatch(start, /type hints|ticket id/);
  w.hook('user-prompt-submit', { prompt: 'lit fix it', turn_id: 't1' });
  assert.doesNotMatch(w.edit('app.ts'), /type hints/, 'must never: no matching edit, no glob rule');
  assert.match(w.edit('src/x.py'), /Python files use type hints/);
  assert.doesNotMatch(w.edit('src/y.py'), /type hints/, 'once per session');
  assert.doesNotMatch(w.edit('notes.md', 'hello\n'), /ticket id/);
});

test('X20 glob matching', () => {
  assert.equal(globMatch('**/*.py', 'a/b/x.py'), true);
  assert.equal(globMatch('**/*.py', 'x.py'), true);
  assert.equal(globMatch('*.py', 'deep/x.py'), true, 'a pattern without a slash matches the file name');
  assert.equal(globMatch('src/*.ts', 'src/a/b.ts'), false);
  assert.equal(globMatch('src/**/*.{ts,tsx}', 'src/a/b.tsx'), true);
  assert.equal(globMatch('**/*.py', 'app.ts'), false);
});

test('X21 the Git Bash rule loads only on Windows', () => {
  assert.match(windowsRule('win32'), /Git Bash[^]*\/c\/Users/);
  assert.equal(windowsRule('darwin'), null);
  assert.equal(windowsRule('linux'), null);
  assert.doesNotMatch(world().hook('session-start', { source: 'startup' }), /Git Bash/, 'absent on this macOS or Linux host');
});

test('X22 an edit names only the checks it earned; README earns none; a large edit gets a receipt', () => {
  assert.deepEqual(earnedChecks(['src/a.ts'], 0).map((c) => c.id), ['code']);
  assert.deepEqual(earnedChecks(['index.html'], 0).map((c) => c.id), ['interface']);
  assert.deepEqual(earnedChecks(['src/App.tsx'], 2).map((c) => c.id), ['code', 'interface', 'comment']);
  assert.deepEqual(earnedChecks(['README.md'], 0), [], 'must never: a README earns no check');
  assert.deepEqual(earnedChecks(['server/api.py'], 0).map((c) => c.id), ['code'], 'a backend file earns no interface probe');
  const w = world();
  w.hook('user-prompt-submit', { prompt: 'lit fix it', turn_id: 't1' });
  assert.match(w.edit('src/a.ts', 'const a = 1;\n'), /Earned checks: code check \(src\/a\.ts/);
  assert.doesNotMatch(w.edit('README.md', '# hi\n'), /Earned checks/);
  const many = Array.from({ length: 80 }, (_, i) => `*** Update File: src/module-${i}/component-${i}.tsx`).join('\n');
  const big = w.hook('post-tool-use', { tool_name: 'apply_patch', tool_input: { patch: `*** Begin Patch\n${many}\n*** End Patch` } });
  assert.match(big, /Earned checks: code, interface \(80 paths; details left out to keep this short\)/);
});

test('X23 session start names the newest valid plan from a nested folder; never another plan than the run\'s', async () => {
  const { utimesSync, symlinkSync } = await import('node:fs');
  const { newestPlanNotice } = await import('../plugin/hooks/lib/plan-notice.mjs');
  const ws = realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-plan-')));
  mkdirSync(join(ws, '.git'));
  mkdirSync(join(ws, 'plans'));
  mkdirSync(join(ws, 'src', 'deep'), { recursive: true });
  const plan = (name, text, secondsAgo) => { writeFileSync(join(ws, 'plans', name), text); const t = Date.now() / 1000 - secondsAgo; utimesSync(join(ws, 'plans', name), t, t); };
  plan('a.md', '# A\n- [x] 1. one\n- [ ] 2. two\n', 300);
  const deep = join(ws, 'src', 'deep');
  assert.match(newestPlanNotice(deep, null), /plans\/a\.md[^]*2\. two/);
  plan('b.md', '# B\n- [ ] 1. first\n', 100);
  assert.match(newestPlanNotice(deep, null), /plans\/b\.md/);
  assert.equal(newestPlanNotice(deep, { status: 'active', plan: 'plans/a.md' }), null, 'must never: a run of a is not pointed at b');
  symlinkSync(join(ws, 'plans', 'a.md'), join(ws, 'plans', 'x.md'));
  plan('c.md', 'no rows here\n', 10);
  assert.match(newestPlanNotice(deep, null), /plans\/b\.md/, 'a link and a malformed plan are skipped');
  const start = spawnSync(process.execPath, [join(HOOKS, 'session-start.mjs')], { input: JSON.stringify({ cwd: deep, session_id: 'p1', source: 'startup' }), cwd: deep, encoding: 'utf8', env: { ...process.env, HOME: ws, XDG_DATA_HOME: join(ws, 'd'), XDG_STATE_HOME: join(ws, 's') } });
  assert.match(JSON.parse(start.stdout).hookSpecificOutput.additionalContext, /Newest plan: plans\/b\.md/);
});

test('X24 a Word file a shell step just made is scanned for drafting residue; a clean one and an old one say nothing', async () => {
  const w = world();
  w.hook('user-prompt-submit', { prompt: 'lit make the report', turn_id: 't1' });
  const docx = (name, text) => spawnSync('python3', ['-c', `import zipfile,sys
z=zipfile.ZipFile(sys.argv[1],'w')
z.writestr('[Content_Types].xml','<Types/>')
z.writestr('word/document.xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>'+sys.argv[2]+'</w:t></w:r></w:p></w:body></w:document>')
z.close()`, join(w.ws, name), text]);
  docx('report.docx', 'Great question! I hope this helps.');
  const shell = (command) => w.hook('post-tool-use', { tool_name: 'bash', tool_input: { command } });
  assert.match(shell('python3 build.py --out report.docx'), /deliverable residue[^]*report\.docx[^]*en-hope-helps/);
  docx('clean.docx', 'The parser now reads nested lists.');
  assert.doesNotMatch(shell('python3 build.py --out clean.docx'), /deliverable residue/);
  const { utimesSync } = await import('node:fs');
  const old = Date.now() / 1000 - 3600;
  utimesSync(join(w.ws, 'report.docx'), old, old);
  assert.doesNotMatch(shell('ls report.docx'), /deliverable residue/, 'a file not made just now is not scanned');
});
