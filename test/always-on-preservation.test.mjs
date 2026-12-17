import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from './helpers.mjs';
import { fold, sentencesOf } from './support/always-on.mjs';

// A rewrite of the always-on text never drops or narrows a clause unseen. test/fixtures/always-on-baseline.json holds
// every model-facing sentence of the released 0.1.29 text (session context, the SessionStart and prompt hooks, the run
// guard and its park and inbox text, the start-work and lit-plan skills), read by test/support/always-on.mjs. Each one
// stands verbatim in today's file, or a `mapped` entry names the clauses that now carry its whole meaning and the plan
// row that changed it on purpose. When this fails, restore the clause; never map it to something that says less.
const FIXTURE = JSON.parse(readFileSync(join(ROOT, 'test', 'fixtures', 'always-on-baseline.json'), 'utf8'));
const sha = (list) => createHash('sha256').update(list.join('\n')).digest('hex');

test('the baseline sentences are pinned by hash, and equal the release text when git history is here', () => {
  for (const must of ['plugin/context/session.md', 'plugin/hooks/session-start.mjs', 'plugin/hooks/lib/autopilot.mjs', 'plugin/skills/start-work/SKILL.md']) {
    assert.ok(FIXTURE.files[must], `${must} is pinned`);
  }
  for (const [file, { sha256, sentences }] of Object.entries(FIXTURE.files)) {
    assert.ok(sentences.length > 0, file);
    assert.equal(sha(sentences), sha256, `${file}: the baseline sentences were edited`);
    const base = spawnSync('git', ['-C', ROOT, 'show', `${FIXTURE.baseline}:${file}`], { encoding: 'utf8', maxBuffer: 64e6 });
    if (base.status === 0) assert.equal(sha(sentencesOf(file, base.stdout)), sha256, `${file}: the fixture is not the ${FIXTURE.release} text`);
  }
});

test('every baseline sentence stands verbatim, or every clause it is mapped to does', () => {
  const mapped = new Map(FIXTURE.mapped.map((m) => [`${m.file}\n${m.baseline}`, m]));
  const lost = [];
  for (const [file, { sentences }] of Object.entries(FIXTURE.files)) {
    const now = fold(readFileSync(join(ROOT, file), 'utf8'));
    for (const s of sentences) {
      if (now.includes(s)) continue;
      const m = mapped.get(`${file}\n${s}`);
      if (!m) { lost.push(`${file}: ${s}`); continue; }
      // A clause that moved out of the always-on text names the file that now carries it (`nowFile`).
      const carrier = m.nowFile ? fold(readFileSync(join(ROOT, m.nowFile), 'utf8')) : now;
      for (const clause of m.now) if (!carrier.includes(fold(clause))) lost.push(`${m.nowFile ?? file}: mapped clause gone: ${clause}`);
    }
  }
  assert.deepEqual(lost, []);
});

test('each mapping names a pinned sentence that changed, the clauses that carry it and the row that changed it', () => {
  for (const m of FIXTURE.mapped) {
    assert.ok(FIXTURE.files[m.file]?.sentences.includes(m.baseline), `${m.file}: ${m.baseline}`);
    assert.ok(!fold(readFileSync(join(ROOT, m.file), 'utf8')).includes(m.baseline), `still verbatim, drop the mapping: ${m.baseline}`);
    assert.ok(Array.isArray(m.now) && m.now.length > 0 && m.now.every((c) => typeof c === 'string' && c.trim()), m.baseline);
    assert.match(m.reason, /^rows? \d+/, m.baseline);
  }
});
