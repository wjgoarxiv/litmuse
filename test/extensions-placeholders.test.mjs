import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { sandbox, setMuseState } from './helpers.mjs';
import { survey, findings } from '../lib/extensions.mjs';

// D-EXT4: Muse prints `$CODEX_HOME/skills/<id>/SKILL.md` for a skill it reads from the Codex folder. It must resolve
// to that folder, and no other leading `$NAME` may be taken for a path under the workspace.
function listed(path, extraEnv = {}) {
  const { home, env } = sandbox();
  const ws = join(home, 'ws');
  mkdirSync(ws, { recursive: true });
  setMuseState(env, { extraSkills: [{ id: 'lit-pptx', name: 'lit-pptx', scope: 'user', activation: 'on', path }] });
  const sv = survey({ ...env, ...extraEnv }, { cwd: ws });
  return { home, ws, sv, row: sv.rows.find((r) => r.id === 'lit-pptx') };
}

test('$CODEX_HOME in a path Muse prints resolves to that folder, not to the workspace', () => {
  const { home, row } = listed('$CODEX_HOME/skills/lit-pptx/SKILL.md', { CODEX_HOME: '/elsewhere/codex' });
  assert.deepEqual(row.competing.map((c) => c.path), ['/elsewhere/codex/skills/lit-pptx']);
  assert.ok(!row.competing[0].path.startsWith(home));
});

test('without CODEX_HOME in the environment, $CODEX_HOME means ~/.codex', () => {
  const { home, row } = listed('$CODEX_HOME/skills/lit-pptx/SKILL.md');
  assert.deepEqual(row.competing.map((c) => c.path), [join(home, '.codex', 'skills', 'lit-pptx')]);
});

test('an unknown leading $NAME is never resolved against the workspace; it is reported', () => {
  const { sv, row } = listed('$MUSE_FUTURE_DIR/skills/lit-pptx/SKILL.md');
  assert.deepEqual(row.competing, []);
  assert.deepEqual(sv.unknown, [{ id: 'lit-pptx', path: '$MUSE_FUTURE_DIR/skills/lit-pptx/SKILL.md' }]);
  const text = findings(sv).map((f) => f.what).join('\n');
  assert.match(text, /\$MUSE_FUTURE_DIR\/skills\/lit-pptx\/SKILL\.md/);
  assert.match(text, /does not know/);
});
