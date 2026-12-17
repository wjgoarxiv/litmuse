import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePlan } from '../plugin/hooks/lib/autopilot.mjs';

// A `BLOCKED:` or `IMPOSSIBLE:` line under a row marks it when the line starts with the marker, or has it right after a
// finished sentence. A mention inside a sentence, in backticks, after an abbreviation or after a bare ")" does not.
const row = (body) => parsePlan(`# P\n\nStatus: approved\n\n## Todos\n\n- [ ] 1. Ship\n${body}\n- [ ] 2. Docs\n`).rows[0];

test('a marker that starts the line or follows a finished sentence marks the row', () => {
  for (const [body, kind, reason] of [
    ['  BLOCKED: needs a key', 'blocked', 'needs a key'],
    ['  - BLOCKED: needs a key', 'blocked', 'needs a key'],
    ['  * IMPOSSIBLE: no device', 'impossible', 'no device'],
    ['  Committed 4e2775b. BLOCKED: x', 'blocked', 'x'],
    ["  Committed abc123. BLOCKED: waiting on the user's key", 'blocked', "waiting on the user's key"],
    ['  Tried twice; IMPOSSIBLE: the host has no GPU', 'impossible', 'the host has no GPU'],
    ['  Ran it (see notes.) BLOCKED: step #2: needs the push', 'blocked', 'step #2: needs the push'],
    ['  Ran `npm test`. BLOCKED: `npm publish` needs a token', 'blocked', '`npm publish` needs a token'],
  ]) {
    assert.equal(row(body)[kind], reason, body);
  }
  assert.deepEqual(row('  Committed abc. BLOCKED: step #3: push').blockedNotes, ['step #3: push']);
});

test('a mention that is not a marker leaves the row open', () => {
  for (const body of [
    '  If it fails, write BLOCKED: and a reason',
    '  Failure branch: BLOCKED: the reason',
    '  Write `BLOCKED: x` under the row',
    '  Done. Then `BLOCKED: x` stays a mention',
    '  Use a marker, e.g. BLOCKED: x',
    '  Use a marker, i.e. BLOCKED: x',
    '  Markers etc. BLOCKED: x',
    '  See cf. BLOCKED: x',
    '  This vs. BLOCKED: x',
    '  (notes) IMPOSSIBLE: x',
  ]) {
    const r = row(body);
    assert.equal(r.blocked, null, body);
    assert.equal(r.impossible, null, body);
  }
});
