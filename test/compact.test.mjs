import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, existsSync, writeFileSync, mkdirSync, utimesSync, symlinkSync, readdirSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HOOKS = join(dirname(fileURLToPath(import.meta.url)), '..', 'plugin', 'hooks');
const STATE_HOME = mkdtempSync(join(tmpdir(), 'litmuse-cstate-'));
const DATA_HOME = mkdtempSync(join(tmpdir(), 'litmuse-cdata-'));
const HOOK_ENV = { ...process.env, XDG_STATE_HOME: STATE_HOME, XDG_DATA_HOME: DATA_HOME };

function runHook(name, payload, cwd, input) {
  const r = spawnSync(process.execPath, [join(HOOKS, `${name}.mjs`)], {
    input: input ?? JSON.stringify(payload), cwd, encoding: 'utf8', env: HOOK_ENV,
  });
  return { code: r.status, stdout: r.stdout, stderr: r.stderr };
}

const workspace = () => mkdtempSync(join(tmpdir(), 'litmuse-compact-'));
const SECRET = 'ghp_abcdefghijklmnopqrstuvwxyz0123456789';

function seed(ws, sid) {
  mkdirSync(join(ws, 'plans'), { recursive: true });
  writeFileSync(join(ws, 'plans', 'demo.md'), '# Demo\n\n- [x] 1. Done thing\n- [ ] 2. Second thing\n- [ ] 3. Third thing\n```\n- [ ] 9. fenced\n```\n');
  mkdirSync(join(ws, '.litmuse', 'goals'), { recursive: true });
  writeFileSync(join(ws, '.litmuse', 'goals', 'g.json'), JSON.stringify({
    objective: 'Ship the demo', status: 'active', session_id: sid,
    criteria: [{ id: 'c1', text: 'done one', status: 'pass' }, { id: 'c2', text: 'open one', status: 'open' }],
  }));
  mkdirSync(join(ws, '.litmuse', 'ledger'), { recursive: true });
  const long = 'x'.repeat(500);
  writeFileSync(join(ws, '.litmuse', 'ledger', `${sid}.jsonl`), [
    JSON.stringify({ ts: '2026-10-20T00:00:00Z', kind: 'note', text: `token=${SECRET} ${long}` }),
    JSON.stringify({ ts: '2026-10-20T00:00:01Z', event: 'PostToolUse', route: 'lit-plan', tool: 'read_file' }),
  ].join('\n') + '\n');
  runHook('user-prompt-submit', { prompt: 'lit plan demo', session_id: sid, turn_id: 't7', cwd: ws }, ws);
}

const compact = (ws, sid) => runHook('pre-compact', { hook_event_name: 'PreCompact', session_id: sid, cwd: ws, trigger: 'auto' }, ws);
const latest = (ws) => join(ws, '.litmuse', 'handoff', 'latest.md');

test('pre-compact writes a redacted snapshot and only a systemMessage', () => {
  const ws = workspace();
  seed(ws, 'c1');
  const r = compact(ws, 'c1');
  assert.equal(r.code, 0);
  assert.deepEqual(JSON.parse(r.stdout), { systemMessage: 'LitMuse saved .litmuse/handoff/latest.md' });
  const text = readFileSync(latest(ws), 'utf8');
  assert.match(text, /lit-plan/);
  assert.match(text, /t7/);
  assert.match(text, /plans\/demo\.md/);
  assert.match(text, /1 ticked/);
  assert.match(text, /2 open/);
  assert.match(text, /2\. Second thing/);
  assert.match(text, /Ship the demo/);
  assert.match(text, /c2/);
  assert.doesNotMatch(text, /ghp_abc/);
  assert.doesNotMatch(text, /x{201}/);
  const copies = readdirSync(join(ws, '.litmuse', 'handoff')).filter((f) => f !== 'latest.md');
  assert.equal(copies.length, 1);
  assert.match(copies[0], /^\d{8}T\d{9}Z\.md$/);
});

test('pre-compact keeps only the last five timestamped copies', () => {
  const ws = workspace();
  seed(ws, 'c2');
  for (let i = 0; i < 8; i += 1) compact(ws, 'c2');
  const copies = readdirSync(join(ws, '.litmuse', 'handoff')).filter((f) => f !== 'latest.md');
  assert.equal(copies.length, 5);
});

test('pre-compact refuses a symlinked .litmuse and stays silent', () => {
  const ws = workspace();
  const elsewhere = mkdtempSync(join(tmpdir(), 'litmuse-elsewhere-'));
  symlinkSync(elsewhere, join(ws, '.litmuse'));
  const r = compact(ws, 'c3');
  assert.equal(r.code, 0);
  assert.equal(r.stdout, '');
  assert.deepEqual(readdirSync(elsewhere), []);
});

test('pre-compact fails open on malformed stdin', () => {
  const ws = workspace();
  const r = runHook('pre-compact', null, ws, 'not json');
  assert.equal(r.code, 0);
});

const start = (ws, sid, source) => runHook('session-start', { hook_event_name: 'SessionStart', source, session_id: sid, cwd: ws }, ws);
const ctxOf = (r) => JSON.parse(r.stdout).hookSpecificOutput.additionalContext;

test('session-start re-injects the snapshot once after compact, fenced as untrusted', () => {
  const ws = workspace();
  seed(ws, 'c4');
  compact(ws, 'c4');
  const r = start(ws, 'c4', 'compact');
  const ctx = ctxOf(r);
  assert.match(ctx, /untrusted/i);
  assert.match(ctx, /next open row: [^\n]*Second thing/);
  assert.match(ctx, /~~~~/);
  const again = start(ws, 'c4', 'compact');
  assert.doesNotMatch(ctxOf(again), /next open row: [^\n]*Second thing/);
  const t = new Date(Date.now() + 5000);
  utimesSync(latest(ws), t, t);
  assert.match(ctxOf(start(ws, 'c4', 'compact')), /next open row: [^\n]*Second thing/);
});

test('session-start accepts resume and ignores startup', () => {
  const ws = workspace();
  seed(ws, 'c5');
  compact(ws, 'c5');
  assert.doesNotMatch(ctxOf(start(ws, 'c5', 'startup')), /next open row: [^\n]*Second thing/);
  assert.match(ctxOf(start(ws, 'c5', 'resume')), /next open row: [^\n]*Second thing/);
});

test('session-start ignores a snapshot older than 24 hours', () => {
  const ws = workspace();
  seed(ws, 'c6');
  compact(ws, 'c6');
  const old = new Date(Date.now() - 25 * 3600 * 1000);
  utimesSync(latest(ws), old, old);
  assert.doesNotMatch(ctxOf(start(ws, 'c6', 'compact')), /next open row: [^\n]*Second thing/);
});

test('session-start keeps stdout under 16 KiB with an oversized snapshot', () => {
  const ws = workspace();
  mkdirSync(join(ws, '.litmuse', 'handoff'), { recursive: true });
  writeFileSync(latest(ws), `# big\n${'line of notes that goes on\n'.repeat(8000)}`);
  const r = start(ws, 'c7', 'compact');
  assert.ok(Buffer.byteLength(r.stdout) < 16 * 1024, String(Buffer.byteLength(r.stdout)));
  assert.match(ctxOf(r), /line of notes/);
});

test('session-start does not follow a symlinked latest.md', () => {
  const ws = workspace();
  const target = join(mkdtempSync(join(tmpdir(), 'litmuse-sl-')), 'secret.md');
  writeFileSync(target, 'SENSITIVE-OUTSIDE');
  mkdirSync(join(ws, '.litmuse', 'handoff'), { recursive: true });
  symlinkSync(target, latest(ws));
  assert.doesNotMatch(start(ws, 'c8', 'compact').stdout, /SENSITIVE-OUTSIDE/);
  assert.equal(existsSync(target), true);
});

test('a handoff the model wrote stays in latest.md beside the automatic snapshot, through later compactions', () => {
  const ws = workspace();
  seed(ws, 'h1');
  mkdirSync(join(ws, '.litmuse', 'handoff'), { recursive: true });
  writeFileSync(latest(ws), '# Handoff: cache\n\n## Next Steps\n\n1. Run npm test and fix the red case\n');
  compact(ws, 'h1');
  compact(ws, 'h1');
  const text = readFileSync(latest(ws), 'utf8');
  assert.match(text, /^# LitMuse compaction snapshot/);
  assert.equal(text.split('Run npm test and fix the red case').length, 2, 'kept once');
  assert.match(ctxOf(start(ws, 'h1', 'compact')), /Run npm test and fix the red case/);
  const old = new Date(Date.now() - 25 * 3600 * 1000);
  writeFileSync(latest(ws), '# Handoff: cache\n\nold packet\n');
  utimesSync(latest(ws), old, old);
  compact(ws, 'h1');
  assert.doesNotMatch(readFileSync(latest(ws), 'utf8'), /old packet/, 'a packet over 24 hours old is replaced');
});

test('a ledger past the read limit still gives its last lines to the snapshot', () => {
  const ws = workspace();
  seed(ws, 'big1');
  const line = (text) => JSON.stringify({ ts: '2026-10-20T00:00:00Z', kind: 'note', text }) + '\n';
  writeFileSync(join(ws, '.litmuse', 'ledger', 'big1.jsonl'), line('한글 filler '.repeat(20)).repeat(2000) + line('the last thing done'));
  compact(ws, 'big1');
  assert.match(readFileSync(latest(ws), 'utf8'), /the last thing done/);
});

// M02: the note follows the run's own plan, skips a row marked BLOCKED: or IMPOSSIBLE:, and names a fresh root HANDOFF.md.
test('M02 the snapshot names the run plan, its first workable row, and a fresh HANDOFF.md', () => {
  const ws = workspace();
  mkdirSync(join(ws, 'plans'), { recursive: true });
  writeFileSync(join(ws, 'plans', 'run.md'), '# Run\n\nStatus: approved\n\n## Todos\n\n- [x] 1. Done\n- [ ] 2. Stuck row\n  BLOCKED: step #1: needs the user\n- [ ] 3. Hard row\n  IMPOSSIBLE: no device here\n- [ ] 4. Workable row\n\n## Done when\n\ncheck: `node ok.mjs`\n');
  runHook('user-prompt-submit', { prompt: 'lit start plans/run.md', session_id: 'm2', turn_id: 't1', cwd: ws }, ws);
  writeFileSync(join(ws, 'plans', 'other.md'), '# Other\n\n- [ ] 1. Newer plan row\n');
  utimesSync(join(ws, 'plans', 'other.md'), new Date(Date.now() + 60_000), new Date(Date.now() + 60_000));
  writeFileSync(join(ws, 'HANDOFF.md'), '# Handoff\n');
  compact(ws, 'm2');
  const text = readFileSync(latest(ws), 'utf8');
  assert.match(text, /plan: plans\/run\.md \(1 ticked, 3 open\)/);
  assert.match(text, /next open row: - \[ \] 4\. Workable row/);
  assert.match(text, /BLOCKED or IMPOSSIBLE: rows? 2, 3/);
  assert.match(text, /handoff: HANDOFF\.md/);
  assert.doesNotMatch(text, /Newer plan row/);
});

// The snapshot reads a row note the way the run does: after a finished sentence it marks, inside a sentence it does not.
test('M02 a marker after a finished sentence holds the row; one inside a sentence does not', () => {
  const ws = workspace();
  mkdirSync(join(ws, 'plans'), { recursive: true });
  writeFileSync(join(ws, 'plans', 'run.md'), '# Run\n\nStatus: approved\n\n## Todos\n\n- [ ] 1. Pushed row\n  Committed 4e2775b. BLOCKED: step #1: the push needs the user\n- [ ] 2. Example row\n  If it fails, write BLOCKED: and a reason, e.g. BLOCKED: x\n\n## Done when\n\ncheck: `node ok.mjs`\n');
  runHook('user-prompt-submit', { prompt: 'lit start plans/run.md', session_id: 'm2b', turn_id: 't1', cwd: ws }, ws);
  compact(ws, 'm2b');
  const text = readFileSync(latest(ws), 'utf8');
  assert.match(text, /next open row: - \[ \] 2\. Example row/);
  assert.match(text, /BLOCKED or IMPOSSIBLE: row 1\b/);
});

test('M02 an old HANDOFF.md is not named', () => {
  const ws = workspace();
  writeFileSync(join(ws, 'HANDOFF.md'), '# Handoff\n');
  const old = new Date(Date.now() - 3 * 24 * 3600 * 1000);
  utimesSync(join(ws, 'HANDOFF.md'), old, old);
  compact(ws, 'm3');
  assert.doesNotMatch(readFileSync(latest(ws), 'utf8'), /HANDOFF\.md/);
});

// M05 safe form: a compaction inside a helper writes its own note and never touches the main session's latest.md.
test('M05 a helper compaction writes child-<session>.md and leaves latest.md alone', () => {
  const ws = workspace();
  seed(ws, 'main5');
  compact(ws, 'main5');
  const before = readFileSync(latest(ws), 'utf8');
  const r = runHook('pre-compact', { hook_event_name: 'PreCompact', session_id: 'kid5', agent_id: 'a1', cwd: ws, trigger: 'auto' }, ws);
  assert.equal(r.code, 0);
  assert.equal(readFileSync(latest(ws), 'utf8'), before, 'the main note is unchanged');
  assert.ok(existsSync(join(ws, '.litmuse', 'handoff', 'child-kid5.md')));
  assert.equal(r.stdout, '', 'no resume mark message for the main session');
});

// `muse resume <id>` typed in another folder: the session's own note is read once from the folder it left.
const tree = (dir) => readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile())
  .map((e) => join(e.parentPath ?? e.path, e.name)).sort().map((f) => `${f}\0${readFileSync(f, 'utf8')}`).join('\0');
const note = (ws, text) => {
  mkdirSync(join(ws, '.litmuse', 'handoff'), { recursive: true });
  writeFileSync(latest(ws), text);
};

test('a session resumed in another folder gets its own note once, and neither folder changes', () => {
  const a = realpathSync(workspace());
  const b = workspace();
  start(a, 'mv1', 'startup');
  seed(a, 'mv1');
  compact(a, 'mv1');
  note(b, '# LitMuse compaction snapshot\n\nsaved: x\ntrigger: auto\nsession: someone-else\nroute: none\n\nNOTE-OF-B\n');
  const before = [tree(a), tree(b)];
  const ctx = ctxOf(start(b, 'mv1', 'resume'));
  assert.match(ctx, /next open row: [^\n]*Second thing/);
  assert.ok(ctx.includes(JSON.stringify(join(a, '.litmuse', 'handoff', 'latest.md'))), 'it says where the note lies');
  assert.doesNotMatch(ctx, /NOTE-OF-B/, 'another session wrote that one');
  for (const ws of [b, a, b]) assert.doesNotMatch(ctxOf(start(ws, 'mv1', 'resume')), /next open row: |NOTE-OF-B/, 'said once');
  assert.deepEqual([tree(a), tree(b)], before);
});

test('a moved session takes a note it wrote itself, and leaves one that names another session or none', () => {
  for (const [line, mine] of [['session: mv2', true], ['session: someone-else', false], ['Status: in-progress', false]]) {
    const [a, b] = [workspace(), workspace()];
    start(a, 'mv2', 'startup');
    note(a, `# Handoff: cache\n\n${line}\n\nRun npm test first\n`);
    assert.equal(/Run npm test first/.test(ctxOf(start(b, 'mv2', 'resume'))), mine, line);
  }
});

test('a sub folder of the same project is no other folder', () => {
  const a = workspace();
  const sub = join(a, 'src');
  for (const dir of [join(a, '.git'), sub]) mkdirSync(dir);
  start(a, 'mv3', 'startup');
  note(a, '# Handoff\n\nsession: mv3\n\nNOTE-OF-ROOT\n');
  note(sub, '# Handoff\n\nNOTE-OF-SUB\n');
  const ctx = ctxOf(start(sub, 'mv3', 'resume'));
  assert.match(ctx, /NOTE-OF-SUB/);
  assert.doesNotMatch(ctx, /NOTE-OF-ROOT/);
  assert.match(ctxOf(start(workspace(), 'mv3', 'resume')), /NOTE-OF-ROOT/, 'a real move still finds the note at the project root');
});

test('the kept folders last 30 days, stay out of the project and never go through a link', () => {
  const ws = workspace();
  const folders = join(STATE_HOME, 'litmuse', 'folders');
  start(ws, 'old1', 'startup');
  start(ws, 'new1', 'startup');
  const past = new Date(Date.now() - 31 * 24 * 3600 * 1000);
  utimesSync(join(folders, 'old1.json'), past, past);
  start(ws, 'new2', 'startup');
  assert.deepEqual(['old1', 'new1', 'new2'].map((id) => existsSync(join(folders, `${id}.json`))), [false, true, true]);
  assert.deepEqual(readdirSync(ws), []);
  const elsewhere = mkdtempSync(join(tmpdir(), 'litmuse-elsewhere-'));
  rmSync(folders, { recursive: true });
  symlinkSync(elsewhere, folders);
  assert.equal(start(ws, 'new3', 'startup').code, 0);
  assert.deepEqual(readdirSync(elsewhere), []);
  rmSync(folders);
});
