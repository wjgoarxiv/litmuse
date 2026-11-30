import './home.mjs';
// The `go` record is one-shot: when several processes take it at the same moment, exactly one gets it. Reading a file and
// then deleting it does not decide that (several callers read it first), so the take claims it with a rename.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { putNextStep, takeNextStep } from '../plugin/hooks/lib/next-step.mjs';

const CLAIMER = fileURLToPath(new URL('./fixtures/next-step-claimer.mjs', import.meta.url));
const ROUNDS = 12;
const PROCS = 3;

const claimOnce = (cwd, session, start) => new Promise((resolve, reject) => {
  const child = spawn(process.execPath, [CLAIMER, cwd, session, String(start)], { stdio: ['ignore', 'pipe', 'inherit'] });
  let out = '';
  child.stdout.on('data', (chunk) => { out += chunk; });
  child.on('error', reject);
  child.on('close', () => resolve(out));
});

test('next-step record: several processes on a start barrier, exactly one takes it each round', async () => {
  const cwd = mkdtempSync(join(tmpdir(), 'lm-claim-'));
  try {
    mkdirSync(join(cwd, 'plans'));
    for (let round = 0; round < ROUNDS; round += 1) {
      const session = `claim-${round}`;
      assert.ok(putNextStep({ cwd, session_id: session }, 'plans/x.md'), 'the record is written');
      const start = Date.now() + 400;
      const outs = await Promise.all(Array.from({ length: PROCS }, () => claimOnce(cwd, session, start)));
      assert.equal(outs.filter((o) => o === '1').length, 1, `round ${round}: ${outs.join(',')} (1 = took the record)`);
    }
    const left = readdirSync(join(cwd, '.litmuse', 'adhd'));
    assert.deepEqual(left, [], 'no record and no claim file is left behind');
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

test('next-step record: a taken record is gone, a second take gets nothing', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'lm-claim-'));
  try {
    mkdirSync(join(cwd, 'plans'));
    putNextStep({ cwd, session_id: 's1' }, 'plans/x.md');
    assert.equal(takeNextStep({ cwd, session_id: 's1' })?.kind, 'start-plan');
    assert.equal(takeNextStep({ cwd, session_id: 's1' }), null);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
