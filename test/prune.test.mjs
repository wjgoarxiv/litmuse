// C01 `litmuse prune` and the whole prompt `lit prune`: a read-only report on the text Muse loads every session.
import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { ROOT } from './helpers.mjs';

const BIN = join(ROOT, 'bin', 'litmuse.mjs');
const HOOK = join(ROOT, 'plugin', 'hooks', 'user-prompt-submit.mjs');

function project() {
  const h = realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-prune-')));
  const ws = join(h, 'proj');
  mkdirSync(join(ws, 'src'), { recursive: true });
  mkdirSync(join(ws, '.git'));
  mkdirSync(join(ws, '.claude', 'rules'), { recursive: true });
  writeFileSync(join(ws, 'src', 'app.mjs'), 'export {};\n');
  writeFileSync(join(ws, 'AGENTS.md'), '# Agents\n\n- `src/app.mjs` is the entry point\n\nThe entry point is src/app.mjs, read it first.\nAlways use two spaces for indentation.\n한국어 문장입니다\n');
  writeFileSync(join(ws, '.claude', 'rules', 'style.md'), 'Keep functions short.\n');
  const env = { PATH: process.env.PATH, HOME: h, XDG_DATA_HOME: join(h, 'd'), XDG_STATE_HOME: join(h, 's'), XDG_CONFIG_HOME: join(h, 'c') };
  return { h, ws, env };
}

// Every file under the folder, with its content hash and mtime.
function snapshot(dir) {
  const out = {};
  const walk = (d) => {
    for (const name of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, name.name);
      if (name.isDirectory()) walk(p);
      else if (name.isFile()) out[relative(dir, p)] = `${createHash('sha256').update(readFileSync(p)).digest('hex')} ${statSync(p).mtimeMs}`;
    }
  };
  walk(dir);
  return out;
}

test('C01 must never: prune reports the loaded files and changes, creates or deletes nothing', () => {
  const p = project();
  const before = snapshot(p.h);
  const r = spawnSync(process.execPath, [BIN, 'prune'], { cwd: p.ws, env: p.env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /AGENTS\.md\s+~\d+ tokens/);
  assert.match(r.stdout, /\.claude\/rules\/style\.md\s+~\d+ tokens/);
  assert.match(r.stdout, /restates the repo: line 3/);
  assert.match(r.stdout, /a lint rule could hold it: line 6/);
  assert.match(r.stdout, /A\/B\/C/);
  assert.deepEqual(snapshot(p.h), before);
});

test('C01 only a path in a list item counts as restating the repo; --json has one entry per file; a link is unreadable', () => {
  const p = project();
  symlinkSync(join(p.ws, 'AGENTS.md'), join(p.ws, '.claude', 'rules', 'link.md'));
  const r = spawnSync(process.execPath, [BIN, 'prune', '--json'], { cwd: p.ws, env: p.env, encoding: 'utf8' });
  assert.equal(r.status, 0);
  const data = JSON.parse(r.stdout);
  const agents = data.files.find((f) => f.path === 'AGENTS.md');
  assert.deepEqual(agents.restates.map((x) => x.line), [3], 'the same path in prose (line 5) is not flagged');
  assert.ok(agents.tokens >= 8, 'CJK counts one token per character');
  assert.equal(data.files.find((f) => f.path === '.claude/rules/link.md').status, 'unreadable');
});

test('C01 the whole prompt `lit prune` brings the report as data; a sentence that mentions it does not', () => {
  const p = project();
  const run = (prompt) => {
    const r = spawnSync(process.execPath, [HOOK], { input: JSON.stringify({ prompt, cwd: p.ws, session_id: 'pr1', turn_id: 't' }), cwd: p.ws, env: p.env, encoding: 'utf8' });
    try { return JSON.parse(r.stdout).hookSpecificOutput.additionalContext; } catch { return ''; }
  };
  const before = snapshot(p.ws);
  const ctx = run('lit prune');
  assert.match(ctx, /edit nothing[^]*AGENTS\.md/);
  assert.deepEqual(snapshot(p.ws), before, 'the prompt route writes nothing in the project');
  assert.doesNotMatch(run('please lit prune my notes'), /edit nothing/);
});

test('C01 prune is in --help', () => {
  const r = spawnSync(process.execPath, [BIN, '--help'], { encoding: 'utf8', env: project().env });
  assert.match(r.stdout, /\n  prune\s+/);
});
