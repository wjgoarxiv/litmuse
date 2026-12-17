import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT, sandbox } from './helpers.mjs';
import { parseFrontmatter } from '../lib/bundle.mjs';

// Every byte the model reads on each session or turn costs money and time, so LitMuse keeps that text short and moves
// detail into plugin/references/lit-route.md, which the short text names by its installed path (thin-shell row 9b).
const PLUGIN = join(ROOT, 'plugin');
const REF = 'plugin/references/lit-route.md';
const REF_TEXT = existsSync(join(ROOT, REF)) ? readFileSync(join(ROOT, REF), 'utf8') : '';
const fold = (s) => s.replace(/\s+/g, ' ').trim();
// Measured after row 9b (paths as placeholders): 4,277 / 1,378 / 4,736, total 10,391 B; about 5% headroom each.
const BUDGET = { sessionStart: 4500, firstLit: 1450, listings: 4950, total: 10900 };

function hookContext(name, payload, cwd) {
  const { env } = sandbox();
  env.XDG_STATE_HOME = join(env.HOME, '.state');
  const r = spawnSync(process.execPath, [join(PLUGIN, 'hooks', `${name}.mjs`)], { input: JSON.stringify(payload), cwd, env, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout).hookSpecificOutput.additionalContext;
}

// Paths become a placeholder, so the budget does not depend on where the checkout or the workspace sits.
const measured = (text, ws) => Buffer.byteLength(text.replaceAll(PLUGIN, '<plugin>').replaceAll(ws, '<ws>'));

function listingBytes() {
  let bytes = 0;
  for (const id of readdirSync(join(PLUGIN, 'skills'))) {
    bytes += Buffer.byteLength(id) + Buffer.byteLength(parseFrontmatter(readFileSync(join(PLUGIN, 'skills', id, 'SKILL.md'), 'utf8')).description);
  }
  for (const dir of ['agents', 'commands']) {
    for (const f of readdirSync(join(PLUGIN, dir)).filter((n) => n.endsWith('.md'))) {
      bytes += Buffer.byteLength(f.slice(0, -3)) + Buffer.byteLength(parseFrontmatter(readFileSync(join(PLUGIN, dir, f), 'utf8')).description);
    }
  }
  return bytes;
}

const firstContexts = () => {
  const ws = mkdtempSync(join(tmpdir(), 'litmuse-thin-'));
  const ss = hookContext('session-start', { hook_event_name: 'SessionStart', source: 'startup', session_id: 'thin-ss', cwd: ws }, ws);
  const lit = hookContext('user-prompt-submit', { hook_event_name: 'UserPromptSubmit', prompt: 'lit fix the typo in README.md', session_id: 'thin-u', turn_id: 't1', cwd: ws }, ws);
  return { ws, ss, lit };
};

test('always-on text stays inside its budget, and the kept lines are all there', () => {
  const { ws, ss, lit } = firstContexts();
  const sizes = { sessionStart: measured(ss, ws), firstLit: measured(lit, ws), listings: listingBytes() };
  sizes.total = sizes.sessionStart + sizes.firstLit + sizes.listings;
  const over = Object.entries(BUDGET).filter(([block, max]) => sizes[block] > max);
  assert.deepEqual(over, [], `measured ${JSON.stringify(sizes)}`);
  assert.match(ss, /A prompt that starts with `lit` \(or `LIT`\) activates a route\./, 'activation-word clause');
  assert.match(ss, /Report the result, any material risk, and any action the user must take\./, 'reader contract');
  assert.match(lit, /^Your very first output, before any tool call, remark or other text, is this exact line on its own line, once:\n🔥 \*\*LIT IGNITED · lit-loop\*\* 🔥$/mu, 'banner');
  assert.match(lit, /plugin:litmuse:lit-loop/, 'the skill id stays named');
});

test('lit-loop sends the small-task contract and points at the test-first rule', () => {
  const { lit } = firstContexts();
  const ref = join(PLUGIN, 'references', 'lit-route.md');
  assert.ok(lit.includes('A small task: do it directly, run its own check once, and load no other skill. Stop only when verified done or BLOCKED.'), lit);
  assert.ok(lit.includes(`Before multi-step work, a goal, a workflow or a subagent lane, read \`${ref}\`.`), lit);
  assert.doesNotMatch(lit, /RED->GREEN/, 'the test-first sentence is on demand');
  assert.ok(fold(REF_TEXT).includes('Define checkable success criteria before coding, use RED->GREEN tests, pair tests with real-surface evidence, checkpoint progress in the ledger, and stop only when verified done or BLOCKED.'));
});

test('each moved block: the short text names the references file by its installed path, and the file holds the text', () => {
  const { ss, lit } = firstContexts();
  const ref = join(PLUGIN, 'references', 'lit-route.md');
  assert.ok(ss.includes(ref), 'SessionStart names the references file');
  assert.ok(lit.includes(ref), 'the lit prompt names the references file');
  const moved = {
    'subagent lanes': 'LitMuse agents are spawned with `subagent_spawn` as `litmuse/<name>`: lit-planner, lit-executor, lit-verifier, qa-runner, quality-reviewer, librarian-researcher, and five Korean prose agents',
    're-entry': '`lit <other route>` switches with a full activation, a bare `lit` or `lit continue` resumes a started plan, and `lit new …` or `lit restart …` starts over.',
    'workspace state': 'Goals `.litmuse/goals/`, ledger `.litmuse/ledger/<session>.jsonl` (hooks append tool events while a route is active), evidence `.litmuse/evidence/<slug>/`, handoffs `.litmuse/handoff/latest.md`, wiki `.litmuse/wiki/`.',
    'personal context': 'Muse may also load personal rules and skills written for other coding tools (for example a user rules file or a personal skills folder).',
    'native goal': 'When it prints `No goal set: <reason>`, or no single check proves the objective, go on without a goal and keep the ledger authoritative.',
    'extensions shelf': 'each id loads a LitMuse stub that hands over to an installed copy or gives its one-skill install line, and builds nothing itself',
  };
  for (const [block, text] of Object.entries(moved)) {
    assert.ok(fold(REF_TEXT).includes(text), `${block}: whole in ${REF}`);
    assert.ok(!ss.includes(text) && !lit.includes(text), `${block}: left the always-on text`);
  }
});

test('the references file ships in the package', () => {
  const r = spawnSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.ok(JSON.parse(r.stdout)[0].files.some((f) => f.path === REF), REF);
});
