// lit-adhd, the skill behind `lit now` and its other names: every word reaches the same answer through the real hook,
// near-miss words do not, a question leaves the workflow stack alone, `go` reads this session's
// next-step record, and the skill is enrolled on every surface that lists skills.
import './home.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

import { detectRoute, SKILL_ROUTES } from '../plugin/hooks/lib/routes.mjs';
import { readManifest } from '../lib/bundle.mjs';
import { expectedSkillIds } from '../lib/doctor.mjs';
import { READ_ONLY_DISCIPLINES } from '../plugin/hooks/lib/workflow-stack.mjs';

const ROOT = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const HOOKS = join(ROOT, 'plugin', 'hooks', 'user-prompt-submit.mjs');
const SKILL = join(ROOT, 'plugin', 'skills', 'lit-adhd');

const project = () => {
  const ws = mkdtempSync(join(tmpdir(), 'litmuse-adhd-'));
  mkdirSync(join(ws, '.git'));
  const stateHome = mkdtempSync(join(tmpdir(), 'litmuse-adhd-state-'));
  return { ws, env: { ...process.env, XDG_STATE_HOME: stateHome }, stateHome };
};

const ignite = (where, prompt, sid = 'sess-adhd') => {
  const r = spawnSync(process.execPath, [HOOKS], {
    input: JSON.stringify({ hook_event_name: 'UserPromptSubmit', prompt, cwd: where.ws, session_id: sid, turn_id: 't1' }),
    cwd: where.ws,
    encoding: 'utf8',
    env: where.env,
  });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout ? JSON.parse(r.stdout).hookSpecificOutput.additionalContext : '';
};

// Each prompt in its own new session: Muse's log is there and holds nothing yet.
const inNew = (where, prompt, n) => {
  const sid = `01a2ab82-${n.toString(16).padStart(4, '0')}-7f81-966d-45aeab41b7dc`;
  const day = new Date(Number.parseInt(sid.slice(0, 8) + sid.slice(9, 13), 16)).toISOString().slice(0, 10).split('-');
  const store = join(where.stateHome, 'store');
  mkdirSync(join(store, ...day, sid), { recursive: true });
  writeFileSync(join(store, ...day, sid, 'session.jsonl'), '');
  return { sid, ctx: ignite({ ...where, env: { ...where.env, LITMUSE_SESSION_STORE: store } }, prompt, sid) };
};

test('every status word gives a new session the same card, down to the byte', () => {
  const where = project();
  try {
    const texts = new Set(['lit now', 'lit adhd', 'lit rewind', 'lit status', '$lit-adhd', '/lit-now', '/litmuse:lit-adhd', '/litmuse:lit-rewind'].map((prompt, n) => {
      const { sid, ctx } = inNew(where, prompt, n);
      assert.match(ctx, /LIT IGNITED · lit-now/u, prompt);
      assert.match(ctx, /node "[^"]*\/skills\/lit-adhd\/scripts\/rewind\.mjs" --lang /u, `the bundled collector, never a PATH bin: ${prompt}`);
      assert.match(ctx, /the card it prints exactly as given/u, prompt);
      assert.match(ctx, /Load no skill and start nothing/u, prompt);
      return ctx.replaceAll(sid, 'ID');
    }));
    assert.equal(texts.size, 1);
  } finally {
    rmSync(where.ws, { recursive: true, force: true });
    rmSync(where.stateHome, { recursive: true, force: true });
  }
});

test('near-miss words do not activate it, and the recap words are gone', () => {
  const where = project();
  try {
    for (const prompt of ['adhdx', 'rewinding the tape', 'adhd', 'lit adhder', 'lit rewinding', 'litrecap', 'lit-recap', '/litmuse:lit-recap', 'lit recap', 'lit adhd recap']) {
      const ctx = ignite(where, prompt);
      assert.doesNotMatch(ctx, /lit-adhd|lit-now|--recap/u, prompt);
    }
    assert.equal(detectRoute('lit recap')?.route, 'lit-loop', 'an ordinary task');
    assert.equal(detectRoute('lit-recap'), null);
  } finally {
    rmSync(where.ws, { recursive: true, force: true });
    rmSync(where.stateHome, { recursive: true, force: true });
  }
});

test('a brief in the middle of a loop leaves the workflow stack alone', () => {
  const where = project();
  try {
    ignite(where, 'lit loop fix the typo', 'sess-stack');
    const stackFile = join(where.ws, '.litmuse', 'workflow-stack', 'sess-stack.json');
    const before = JSON.parse(readFileSync(stackFile, 'utf8')).frames;
    assert.equal(before.at(-1).skill, 'lit-loop');
    ignite(where, 'lit adhd', 'sess-stack');
    assert.deepEqual(JSON.parse(readFileSync(stackFile, 'utf8')).frames, before);
    assert.ok(READ_ONLY_DISCIPLINES.includes('lit-adhd'), 'read-only discipline');
  } finally {
    rmSync(where.ws, { recursive: true, force: true });
    rmSync(where.stateHome, { recursive: true, force: true });
  }
});

test('approve and deny with no run open start nothing and say nothing is parked', () => {
  assert.equal(detectRoute('lit approve')?.route, 'start-work');
  assert.equal(detectRoute('lit deny')?.route, 'start-work');
  const where = project();
  try {
    const ctx = ignite(where, 'lit approve');
    assert.doesNotMatch(ctx, /LIT IGNITED/u, 'no start-work without go or yes');
    assert.match(ctx, /no start-work run is open in this session, so `lit approve` ran nothing: nothing is parked\./u);
  } finally {
    rmSync(where.ws, { recursive: true, force: true });
    rmSync(where.stateHome, { recursive: true, force: true });
  }
});

test('go spellings route through the hook without touching lit-loop', () => {
  for (const spelling of ['go', 'lit go', 'ㄱㄱ', '고', '진행']) {
    const where = project();
    try {
      const ctx = ignite(where, spelling);
      assert.match(ctx, /LitMuse go: no plan is waiting/u, spelling);
    } finally {
      rmSync(where.ws, { recursive: true, force: true });
      rmSync(where.stateHome, { recursive: true, force: true });
    }
  }
});

test('lit-adhd is enrolled on every surface that lists skills', () => {
  assert.ok(readManifest().capabilities.skills.some((skill) => skill.id === 'lit-adhd'), 'manifest');
  assert.ok(SKILL_ROUTES.some((route) => route.id === 'lit-adhd'), 'route table');
  assert.ok([...expectedSkillIds()].includes('plugin:litmuse:lit-adhd'), 'doctor listing');
  assert.equal(detectRoute('lit rewind --here')?.route, 'lit-adhd', 'alias routes');
  for (const path of ['SKILL.md', 'references/status-taxonomy.md', 'references/card-examples.md', 'scripts/rewind.mjs']) {
    assert.ok(existsSync(join(SKILL, path)), `${path} ships`);
  }
});

test('the skill body carries its contracts and one list of words', () => {
  const text = readFileSync(join(SKILL, 'SKILL.md'), 'utf8');
  assert.ok(text.split(/\s+/u).length >= 1000, 'dense body');
  for (const heading of ['## When this applies', '## Inputs and state', '## Procedure', '## Muse tools and approvals', '## Evidence', '## Stop and report', '## Pitfalls']) {
    assert.ok(text.includes(heading), heading);
  }
  for (const rule of [/▉▉▉░░ 3\/5/u, /remaining items?/iu, /never `?`/u, /… \d+ steps/u]) {
    assert.match(text, rule, 'gauge rule');
  }
  for (const heading of ['## 🎯 지금 할 일', '## 📊 한눈에 보기', '## 🏁 마일스톤', '## ✅ 최근 끝낸 일', '## ⬜ 남은 일', '## 🔔 잊지 말 것', '## 🎯 Do this now', "## 🔔 Don't forget"]) {
    assert.ok(text.includes(heading), `board section ${heading}`);
  }
  assert.match(text, /### The verdict card \(a new session\)/u, 'the card belongs to a new session');
  assert.match(text, /### Detail view \(`detail`\): the KPI board/u, 'the board is on request');
  assert.match(text, /Show its stdout as the reply, exactly as printed/u, 'shown as given');
  for (const ref of ['references/status-taxonomy.md', 'references/card-examples.md']) {
    assert.ok(text.includes(ref), ref);
    assert.ok(existsSync(join(SKILL, ref)), ref);
  }
  const description = /^description: "(.*)"$/mu.exec(text)[1];
  assert.ok(Buffer.byteLength(description) <= 110, `catalog description ${Buffer.byteLength(description)} B fits the budget`);
  assert.doesNotMatch(text, /recap|journey/iu, 'the recap view is gone');
  for (const word of ['lit now', 'lit 지금', 'lit 현황', 'lit 어디까지', 'lit status', 'lit adhd', 'lit rewind']) assert.ok(text.includes(`\`${word}\``), word);
});

test('the collector runs from the package bin and the skill fallback runs the same code', () => {
  const where = project();
  try {
    mkdirSync(join(where.ws, 'plans'));
    writeFileSync(join(where.ws, 'plans', 'a.md'), '# A\n- [ ] 1. Do the one thing\n');
    const bin = spawnSync(process.execPath, [join(ROOT, 'bin', 'litmuse.mjs'), 'rewind', '--json', '--here'], {
      cwd: where.ws,
      encoding: 'utf8',
      env: { ...process.env, LITMUSE_SESSION_STORE: join(where.ws, 'no-store'), HERDR_ENV: '' },
    });
    assert.equal(bin.status, 0, bin.stderr);
    const brief = JSON.parse(bin.stdout);
    assert.equal(brief.sources.transcripts, 'unknown');
    assert.equal(brief.sources.plans, 'ok');
    assert.equal(brief.next.kind, 'start-plan');
    const fallback = spawnSync(process.execPath, [join(SKILL, 'scripts', 'rewind.mjs'), '--json', '--here'], {
      cwd: where.ws,
      encoding: 'utf8',
      env: { ...process.env, LITMUSE_SESSION_STORE: join(where.ws, 'no-store'), HERDR_ENV: '' },
    });
    assert.equal(fallback.status, 0, fallback.stderr);
    assert.equal(JSON.parse(fallback.stdout).next.kind, 'start-plan');
    const board = spawnSync(process.execPath, [join(SKILL, 'scripts', 'rewind.mjs'), '--here', '--lang', 'ko', '--detail'], {
      cwd: where.ws,
      encoding: 'utf8',
      env: { ...process.env, LITMUSE_SESSION_STORE: join(where.ws, 'no-store'), HERDR_ENV: '' },
    });
    assert.equal(board.status, 0, board.stderr);
    assert.match(board.stdout, /^## 🎯 지금 할 일\n\*\*A 시작하기\*\* — .+\n👉 입력: `go`\n/u, 'the fallback prints the board');
    for (const flag of ['--bogus', '--recap', '--moved', '--format']) {
      const bad = spawnSync(process.execPath, [join(ROOT, 'bin', 'litmuse.mjs'), 'rewind', flag], { cwd: where.ws, encoding: 'utf8' });
      assert.equal(bad.status, 64, flag);
    }
  } finally {
    rmSync(where.ws, { recursive: true, force: true });
    rmSync(where.stateHome, { recursive: true, force: true });
  }
});
