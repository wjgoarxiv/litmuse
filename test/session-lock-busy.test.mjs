import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import { answerPrompt, park, startRun } from '../plugin/hooks/lib/autopilot.mjs';
import { readSession, refreshSession, sessionPath, withSessionLock, writeSession } from '../plugin/hooks/lib/common.mjs';
// A second copy of the module holds no lock of its own, so it stands for another hook process.
import * as other from '../plugin/hooks/lib/common.mjs?other-hook';

// What happens when a lane cannot have the session lock at once: a parked step is never lost, whoever is slow.

function started(session) {
  const ws = realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-busy-')));
  mkdirSync(join(ws, 'plans'));
  writeFileSync(join(ws, 'plans', 'p.md'), '# Plan\n\nStatus: approved\n\n## Todos\n\n- [ ] 1. Build\n');
  const payload = { session_id: session, cwd: ws };
  writeSession(payload, { route: 'start-work', run: startRun(payload, null, 'plans/p.md', { approved: true }) });
  return { payload, file: sessionPath(ws, session) };
}
const step = (command, cwd) => ({ command, cwd, tier: 'X', reason: 'test' });
const saved = (file) => JSON.parse(readFileSync(file, 'utf8')).run;

test('two lanes that park while a live hook keeps the lock are both saved, under different ids', async () => {
  const { payload, file } = started('busy1');
  // This process is alive and never lets go.
  writeFileSync(`${file}.lock`, JSON.stringify({ pid: process.pid, at: Date.now(), nonce: 'stuck' }));
  const from = Date.now();
  await Promise.all(['one', 'two'].map((lane) => new Promise((done, fail) => {
    const worker = new Worker(new URL('./fixtures/park-lane.mjs', import.meta.url), { workerData: { payload, step: step(`git push origin ${lane}`, payload.cwd) } });
    worker.once('error', fail);
    worker.once('exit', done);
  })));
  assert.ok(Date.now() - from < 4000, 'no lane waits near the 5 s hook limit');
  const run = saved(file);
  assert.deepEqual(run.parked.map((s) => s.command).sort(), ['git push origin one', 'git push origin two']);
  assert.equal(new Set(run.parked.map((s) => s.id)).size, 2, 'each step has its own id');
});

test('a hook whose lock was taken over starts again on the new record and drops nothing', () => {
  const { payload, file } = started('busy2');
  const state = readSession(payload);
  let tries = 0;
  withSessionLock(payload, () => {
    refreshSession(payload, state);
    tries += 1;
    if (tries === 1) {
      // Meanwhile this hook was slow: its lock is taken over and another lane parks.
      unlinkSync(`${file}.lock`);
      const theirs = other.readSession(payload);
      theirs.run.seq += 1;
      theirs.run.parked.push({ id: `s${theirs.run.seq}`, command: 'theirs', cwd: payload.cwd, at: Date.now() });
      other.writeSession(payload, theirs);
    }
    state.run.seq += 1;
    state.run.parked.push({ id: `s${state.run.seq}`, command: 'mine', cwd: payload.cwd, at: Date.now() });
    writeSession(payload, state);
  });
  assert.deepEqual(saved(file).parked.map((s) => [s.id, s.command]), [['s1', 'theirs'], ['s2', 'mine']]);
  assert.ok(!existsSync(`${file}.lock`), 'no lock file is left behind');
});

test('a step that cannot be saved is refused and says so, and the record keeps what it had', () => {
  const { payload, file } = started('busy3');
  park(payload, readSession(payload), step('git push origin first', payload.cwd));
  // A folder where the lock goes can be neither created nor taken over.
  mkdirSync(`${file}.lock`);
  const before = readFileSync(file, 'utf8');
  const message = park(payload, readSession(payload), step('git push origin second', payload.cwd));
  assert.match(message, /refused this step and could not store it/);
  writeSession(payload, { ...readSession(payload), skillsLoaded: ['x'] });
  assert.equal(readFileSync(file, 'utf8'), before, 'a record with a run is never written without the lock');
});

test('a hook that loses its lock after its whole wait is used up still gets to write', () => {
  const { payload, file } = started('busy4');
  const state = readSession(payload);
  let tries = 0;
  withSessionLock(payload, () => {
    refreshSession(payload, state);
    tries += 1;
    if (tries === 1) {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 3100);
      unlinkSync(`${file}.lock`);
    }
    writeSession(payload, { ...state, skillsLoaded: ['kept'] });
  });
  assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')).skillsLoaded, ['kept']);
});

test('the extra wait after a lost lock ends before the 5 s hook limit', () => {
  const { payload, file } = started('busy6');
  const state = readSession(payload);
  const now = Date.now;
  let late = 0;
  let lostAt = 0;
  Date.now = () => now() + late;
  try {
    const answer = withSessionLock(payload, () => {
      refreshSession(payload, state);
      late = 4600; // this hook stalled; its lock was taken over and the next holder keeps it
      unlinkSync(`${file}.lock`);
      mkdirSync(`${file}.lock`);
      lostAt = now();
      writeSession(payload, state);
    }, () => 'busy');
    assert.equal(answer, 'busy');
    assert.ok(now() - lostAt < 700, 'no further second of waiting');
  } finally {
    Date.now = now;
  }
});

const hook = fileURLToPath(new URL('../plugin/hooks/user-prompt-submit.mjs', import.meta.url));
const say = (payload, prompt) => spawnSync(process.execPath, [hook], { input: JSON.stringify({ ...payload, prompt, turn_id: 't9' }), cwd: payload.cwd, encoding: 'utf8' }).stdout;

test('an approved step runs once at most, also when the run record cannot be saved', () => {
  const { payload, file } = started('busy7');
  const marks = join(payload.cwd, 'runs.txt');
  const runs = () => (existsSync(marks) ? readFileSync(marks, 'utf8').length : 0);
  // The step itself makes the record busy, so what it did cannot be saved after it.
  writeFileSync(join(payload.cwd, 'go.mjs'), `import { appendFileSync, mkdirSync } from 'node:fs';\nappendFileSync('runs.txt', 'x');\nmkdirSync(${JSON.stringify(`${file}.lock`)});\n`);
  park(payload, readSession(payload), step('node go.mjs', payload.cwd));
  say(payload, 'lit approve x'); // shows the list
  mkdirSync(`${file}.lock`);
  const refused = say(payload, 'lit approve x');
  assert.match(refused, /nothing ran/i);
  assert.match(refused, /every step is still parked/);
  assert.match(refused, /runs its \[B\] steps/);
  assert.doesNotMatch(refused, /off the list/);
  assert.equal(runs(), 0, 'no step runs while its record is busy');
  rmdirSync(`${file}.lock`);
  assert.match(say(payload, 'lit approve x'), /could not be saved/);
  assert.equal(runs(), 1);
  rmdirSync(`${file}.lock`);
  say(payload, 'lit approve x');
  say(payload, 'lit approve x');
  assert.equal(runs(), 1, 'neither the used list nor one drawn again runs the step again');
});

test('a step another lane parks while an approved one runs stays parked', () => {
  const { payload, file } = started('busy9');
  const lib = new URL('../plugin/hooks/lib/', import.meta.url).href;
  writeFileSync(join(payload.cwd, 'lane.mjs'), `import { park } from '${lib}autopilot.mjs';\nimport { readSession } from '${lib}common.mjs';\nconst payload = ${JSON.stringify(payload)};\npark(payload, readSession(payload), ${JSON.stringify(step('git push origin lane', payload.cwd))});\n`);
  park(payload, readSession(payload), step('node lane.mjs', payload.cwd));
  park(payload, readSession(payload), { ...step('node other.mjs', payload.cwd), tier: 'B' });
  answerPrompt({ ...payload, prompt: 'lit approve x' }, readSession(payload)); // shows the list
  assert.match(answerPrompt({ ...payload, prompt: 'lit approve x' }, readSession(payload)), /ran 1 of 1/);
  assert.deepEqual(saved(file).parked.map((s) => s.command), ['node other.mjs', 'git push origin lane']);
});

test('a call parked again while the same approved step runs and fails is listed once', () => {
  const { payload, file } = started('busy10');
  const lib = new URL('../plugin/hooks/lib/', import.meta.url).href;
  const same = step('node lane.mjs', payload.cwd);
  writeFileSync(join(payload.cwd, 'lane.mjs'), `import { park } from '${lib}autopilot.mjs';\nimport { readSession } from '${lib}common.mjs';\nconst payload = ${JSON.stringify(payload)};\npark(payload, readSession(payload), ${JSON.stringify(same)});\nprocess.exit(3);\n`);
  park(payload, readSession(payload), same);
  answerPrompt({ ...payload, prompt: 'lit approve x' }, readSession(payload)); // shows the list
  assert.match(answerPrompt({ ...payload, prompt: 'lit approve x' }, readSession(payload)), /exited 3/);
  assert.deepEqual(saved(file).parked.map((s) => s.command), ['node lane.mjs']);
});

test('an approved answer says so when the run record cannot be written', { skip: process.platform === 'win32' }, () => {
  const { payload, file } = started('busy11');
  const folder = dirname(file);
  const marks = join(payload.cwd, 'runs.txt');
  writeFileSync(join(payload.cwd, 'go.mjs'), `import { appendFileSync, chmodSync } from 'node:fs';\nappendFileSync('runs.txt', 'x');\nchmodSync(${JSON.stringify(folder)}, 0o500);\n`);
  park(payload, readSession(payload), step('node go.mjs', payload.cwd));
  say(payload, 'lit approve x'); // shows the list
  try {
    chmodSync(folder, 0o500);
    assert.match(say(payload, 'lit approve x'), /nothing ran/i);
    assert.ok(!existsSync(marks), 'no step runs while its record cannot be written');
    chmodSync(folder, 0o700);
    assert.match(say(payload, 'lit approve x'), /could not be saved/);
    assert.equal(readFileSync(marks, 'utf8'), 'x');
  } finally {
    chmodSync(folder, 0o700);
  }
  assert.deepEqual(saved(file).parked, [], 'the step that ran is off the list');
});

test('a pause that cannot be saved says so', () => {
  const { payload, file } = started('busy8');
  mkdirSync(`${file}.lock`);
  assert.match(say(payload, 'lit pause'), /could not be saved/);
  assert.ok(!saved(file).paused);
});

test('a cancel that cannot be saved says so instead of saying the run is over', () => {
  const { payload, file } = started('busy5');
  mkdirSync(`${file}.lock`);
  const cancel = () => say(payload, 'lit cancel');
  const refused = cancel();
  assert.match(refused, /could not cancel/);
  assert.doesNotMatch(refused, /its guard is off/);
  assert.equal(saved(file).status, 'active');
  rmdirSync(`${file}.lock`);
  assert.match(cancel(), /its guard is off/);
  assert.equal(saved(file).status, 'cancelled');
});
