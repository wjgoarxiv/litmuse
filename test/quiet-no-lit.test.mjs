import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT } from './helpers.mjs';

// QUIET-NO-LIT S3: a session where the user never typed `lit` gets no prose rule. The writing rule rides on the first
// `lit` prompt of a session (and on the next one after a compaction), and the humanizer's post-edit advisory speaks
// only in a session where `lit` fired.
const PROSE = /Keep the writer's facts, numbers, names, quotations and uncertainty\./;
const SLOP = 'As an AI language model, I cannot browse.\n';

function setup() {
  const ws = realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-quiet-')));
  const env = { ...process.env, XDG_STATE_HOME: realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-quiet-state-'))) };
  const hook = (name, payload) => {
    const r = spawnSync(process.execPath, [join(ROOT, 'plugin', 'hooks', `${name}.mjs`)], {
      input: JSON.stringify({ cwd: ws, ...payload }), cwd: ws, encoding: 'utf8', env, timeout: 30_000,
    });
    assert.equal(r.status, 0, r.stderr);
    return r.stdout;
  };
  const context = (out) => (out ? JSON.parse(out).hookSpecificOutput?.additionalContext ?? '' : '');
  return { ws, hook, context };
}

test('QUIET-NO-LIT S3 session start carries no prose rule', () => {
  const { hook, context } = setup();
  const ctx = context(hook('session-start', { hook_event_name: 'SessionStart', source: 'startup', session_id: 'q1' }));
  assert.match(ctx, /LitMuse routes/);
  assert.doesNotMatch(ctx, PROSE);
});

test('QUIET-NO-LIT S3 the prose rule arrives once with the first lit prompt, and again after a compaction', () => {
  const { hook, context } = setup();
  const prompt = (text) => context(hook('user-prompt-submit', { prompt: text, session_id: 'q2', turn_id: text }));
  assert.doesNotMatch(prompt('fix the failing parser test'), PROSE, 'a plain prompt gets none');
  const first = prompt('lit loop fix the parser');
  assert.match(first, /LIT IGNITED/);
  assert.match(first, PROSE, 'the first lit prompt carries it');
  assert.match(first, /refused by the write guard; restate the rule in positive form\./);
  assert.doesNotMatch(prompt('lit loop'), PROSE, 'a continue in the same session does not repeat it');
  assert.doesNotMatch(prompt('lit plan the next step'), PROSE, 'nor does a switch to another route');
  hook('pre-compact', { hook_event_name: 'PreCompact', session_id: 'q2' });
  assert.match(prompt('lit loop'), PROSE, 'after a compaction the next lit prompt carries it again');
});

test('QUIET-NO-LIT S3 the humanizer post-edit advisory speaks only after lit fired in the session', () => {
  const { ws, hook } = setup();
  mkdirSync(join(ws, 'docs'));
  writeFileSync(join(ws, 'docs', 'a.md'), SLOP);
  const edit = { tool_name: 'write_file', tool_input: { path: 'docs/a.md', content: SLOP }, session_id: 'q3' };
  assert.equal(hook('post-tool-use', edit), '', 'no lit in this session: no advisory');
  assert.equal(hook('post-tool-use', { ...edit, session_id: undefined }), '', 'no session id: no advisory');
  hook('user-prompt-submit', { prompt: 'lit loop tidy the docs', session_id: 'q3', turn_id: 't1' });
  assert.match(hook('post-tool-use', edit), /en-ai-self-disclaimer/, 'a lit session still gets it');
  hook('user-prompt-submit', { prompt: 'thanks', session_id: 'q3', turn_id: 't2' });
  assert.match(hook('post-tool-use', edit), /en-ai-self-disclaimer/, 'and keeps it after the route clears');
});
