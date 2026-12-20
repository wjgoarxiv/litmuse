import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { sandbox, setMuseState, collect } from './helpers.mjs';
import { install } from '../lib/install.mjs';
import { doctor } from '../lib/doctor.mjs';
import { paths } from '../lib/paths.mjs';

const quiet = () => {};

test('doctor before install reports FAIL and exits 1', async () => {
  const { env } = sandbox();
  const out = collect();
  const code = await doctor({ env, flags: {}, print: out.print });
  assert.equal(code, 1);
  assert.match(out.text(), /FAIL .*not installed/i);
});

test('unapproved capabilities read "approval needed", never PASS', async () => {
  const { env } = sandbox();
  await install({ env, flags: { yes: true }, interactive: false, print: quiet });
  const out = collect();
  const code = await doctor({ env, flags: {}, print: out.print });
  assert.equal(code, 1);
  assert.match(out.text(), /APPROVAL NEEDED hook:user-prompt-submit .*muse plugins approve litmuse:hook:user-prompt-submit/);
  assert.match(out.text(), /APPROVAL NEEDED agent:lit-planner/);
  assert.match(out.text(), /21 approvals needed/);
  assert.doesNotMatch(out.text(), /LitMuse doctor: PASS/);
});

test('after an update that left hooks unapproved, doctor says plainly that Muse does not run them yet', async () => {
  const { env } = sandbox();
  await install({ env, flags: { yes: true }, interactive: false, print: quiet });
  const out = collect();
  await doctor({ env, flags: {}, print: out.print });
  assert.match(out.text(), /installed, 21 approvals needed\. Muse does not run [^\n]*hooks[^\n]*until [^\n]*approved/);
  assert.match(out.text(), /The person who uses Muse runs the commands above\./);
});

test('after the approvals doctor passes and lists every skill and the catalog bytes', async () => {
  const { env } = sandbox();
  await install({ env, flags: { yes: true, approve: true }, interactive: false, print: quiet });
  const out = collect();
  const code = await doctor({ env, flags: {}, print: out.print });
  assert.equal(code, 0, out.text());
  assert.match(out.text(), /PASS skills: 43\/43 enrolled/);
  assert.match(out.text(), /catalog: LitMuse descriptions \d+ B/);
  assert.match(out.text(), /LitMuse doctor: PASS/);
});

test('overlapping personal skills and LitClaude paths produce a WARN, not a FAIL', async () => {
  const { env } = sandbox();
  await install({ env, flags: { yes: true, approve: true }, interactive: false, print: quiet });
  setMuseState(env, {
    extraSkills: [
      { id: 'lit-plan', name: 'lit-plan', scope: 'user', activation: 'on', path: '$HOME/.claude/skills/lit-plan/SKILL.md', context_cost: { startup_bytes: 400 } },
      { id: 'helper', name: 'helper', scope: 'user', activation: 'on', path: '$HOME/.claude/plugins/cache/x/litclaude/1.0.0/skills/helper/SKILL.md', context_cost: { startup_bytes: 200 } },
    ],
  });
  const out = collect();
  const code = await doctor({ env, flags: {}, print: out.print });
  assert.equal(code, 0);
  assert.match(out.text(), /WARN overlap: personal skill lit-plan/);
  assert.match(out.text(), /WARN overlap: .*\.claude\/plugins/);
});

test('over the catalog cap the WARN says LitMuse descriptions can be shortened too (Muse 1.4.11)', async () => {
  const { env } = sandbox();
  await install({ env, flags: { yes: true, approve: true }, interactive: false, print: quiet });
  setMuseState(env, {
    extraSkills: [
      { id: 'bundled:big', name: 'big', scope: 'bundled', activation: 'on', path: 'bundled://muse-core/skills/big/SKILL.md', context_cost: { startup_bytes: 30000 } },
    ],
  });
  const out = collect();
  const code = await doctor({ env, flags: {}, print: out.print });
  assert.equal(code, 0);
  assert.match(out.text(), /WARN catalog: over the 32 KB cap: .*plugin descriptions in id order.*LitMuse/);
  assert.doesNotMatch(out.text(), /keeps bundled and plugin descriptions/);
});

test('foreign rules file is reported as INFO when present', async () => {
  const { home, env } = sandbox();
  mkdirSync(join(home, '.claude'), { recursive: true });
  writeFileSync(join(home, '.claude', 'CLAUDE.md'), 'x');
  await install({ env, flags: { yes: true, approve: true }, interactive: false, print: quiet });
  const out = collect();
  await doctor({ env, flags: {}, print: out.print });
  assert.match(out.text(), /INFO foreign rules: ~\/\.claude\/CLAUDE\.md/);
});

test('doctor names the opt-in percent handoff and says when a compacted run resumes', async () => {
  const { env } = sandbox();
  await install({ env, flags: { yes: true, approve: true }, interactive: false, print: quiet });
  const out = collect();
  const code = await doctor({ env, flags: {}, print: out.print });
  assert.equal(code, 0, out.text());
  const line = out.text().split('\n').find((l) => l.startsWith('INFO handoff: '));
  assert.ok(line, out.text());
  assert.match(line, /lit-handoff auto on <percent>/);
  assert.match(line, /session log/);
  assert.match(line, /cannot start a compaction or a turn/);
  assert.doesNotMatch(line, /no percent trigger|no context usage/);
  assert.match(line, /\.litmuse\/handoff\/latest\.md/);
  assert.match(line, /waits for your next message/);
});

test('doctor --json emits machine-readable rows', async () => {
  const { env } = sandbox();
  await install({ env, flags: { yes: true }, interactive: false, print: quiet });
  const out = collect();
  await doctor({ env, flags: { json: true }, print: out.print });
  const report = JSON.parse(out.text());
  assert.equal(report.summary.approvalsNeeded, 21);
  assert.ok(report.rows.some((r) => r.status === 'APPROVAL NEEDED' && r.fix.startsWith('muse plugins approve ')));
});

// Review L4: doctor's expectation comes from the skill folders, not from the manifest it checks.
test('doctor expects every skill folder, including one the manifest forgot', async () => {
  const { expectedSkillIds } = await import('../lib/doctor.mjs');
  const { mkdtempSync, cpSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { ROOT } = await import('./helpers.mjs');
  const copy = mkdtempSync(join(tmpdir(), 'litmuse-plugin-'));
  cpSync(join(ROOT, 'plugin'), copy, { recursive: true });
  mkdirSync(join(copy, 'skills', 'orphan-skill'));
  writeFileSync(join(copy, 'skills', 'orphan-skill', 'SKILL.md'), '---\nname: orphan-skill\ndescription: "x"\n---\n');
  assert.ok(expectedSkillIds(copy).includes('plugin:litmuse:orphan-skill'));
});

test('C13 doctor says automatic update is off and why, and names the update command', async () => {
  const { env } = sandbox();
  const out = collect();
  await doctor({ env, flags: { offline: true }, print: out.print });
  assert.match(out.text(), /auto update.*off: an update asks you to approve the changed hooks again in Muse.*@latest update/);
});

// F (backlog 9.213): doctor never advises a version older than the one installed or the one the command carries.
async function withRegistry(version, body) {
  const { createServer } = await import('node:http');
  const server = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ name: '@litfamily/litmuse', version }));
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  try {
    return await body(`http://127.0.0.1:${server.address().port}/@litfamily%2flitmuse/latest`);
  } finally {
    server.close();
  }
}

test('F doctor says nothing to update when npm has an older release than the command carries', async () => {
  await withRegistry('0.0.1', async (url) => {
    const { env } = sandbox();
    delete env.LITMUSE_NO_UPDATE_CHECK;
    await install({ env, flags: { yes: true }, interactive: false, print: quiet });
    const out = collect();
    await doctor({ env: { ...env, LITMUSE_REGISTRY_URL: url }, flags: {}, print: out.print });
    const row = out.text().split('\n').find((line) => /^INFO update/u.test(line));
    assert.ok(row, out.text());
    assert.doesNotMatch(row, /run npx|@latest update/u, row);
    assert.match(row, /0\.0\.1/u, 'it still says what npm has');
  });
});

test('F doctor does not tell a person to update when the installed plugin is newer than the command running', async () => {
  const { env } = sandbox();
  await install({ env, flags: { yes: true }, interactive: false, print: quiet });
  const manifestPath = join(paths(env).stage, '.muse-plugin', 'plugin.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  writeFileSync(manifestPath, `${JSON.stringify({ ...manifest, version: '99.0.0' }, null, 2)}\n`);
  const out = collect();
  await doctor({ env, flags: { offline: true }, print: out.print });
  const row = out.text().split('\n').find((line) => /^WARN plugin/u.test(line));
  assert.ok(row, out.text());
  assert.match(row, /99\.0\.0/u);
  assert.doesNotMatch(row, /@latest update/u, row);
});
