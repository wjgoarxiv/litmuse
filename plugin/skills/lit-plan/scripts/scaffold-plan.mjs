#!/usr/bin/env node
// The lit-plan draft generator: `node scaffold-plan.mjs <slug> [--reset [--force]]` writes `plans/<slug>.md` from
// templates/plan.md, run once per plan, before the planner fills it in.
// - A plain re-run over its own untouched output is a no-op success ("unchanged").
// - A plan that differs from what the generator last wrote (or that it never wrote) is hand-edited: a plain run and
//   `--reset` refuse it; only `--reset --force` replaces it.
// - One writer per slug: `plans/.<slug>.lock` is taken exclusively; a lock under 2 minutes old reports busy (exit 3).
// The record of the last generated text lives in `.litmuse/plan-scaffold/<slug>.json`.
// Exit codes: 0 written or unchanged, 1 refused, 2 bad arguments, 3 busy.
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const LOCK_MS = 2 * 60 * 1000;
const args = process.argv.slice(2);
const slug = args.find((a) => !a.startsWith('--'));
const reset = args.includes('--reset');
const force = args.includes('--force');
let held = null; // the lock this run took; process.exit skips `finally`, so every exit lets it go here
const fail = (code, message) => {
  process.stderr.write(`${message}\n`);
  if (held) rmSync(held, { force: true });
  process.exit(code);
};

if (!slug || !/^[a-z0-9][a-z0-9-]{0,39}$/u.test(slug) || args.some((a) => a.startsWith('--') && !['--reset', '--force'].includes(a)) || (force && !reset)) {
  fail(2, 'Usage: scaffold-plan.mjs <slug> [--reset [--force]]  (slug: lowercase kebab-case, at most 40 characters)');
}

const cwd = process.cwd();
const plan = join(cwd, 'plans', `${slug}.md`);
const record = join(cwd, '.litmuse', 'plan-scaffold', `${slug}.json`);
const lock = join(cwd, 'plans', `.${slug}.lock`);
const hash = (text) => createHash('sha256').update(text).digest('hex');
const text = readFileSync(join(HERE, '..', 'templates', 'plan.md'), 'utf8').replaceAll('{{slug}}', slug);

mkdirSync(dirname(plan), { recursive: true });
try {
  writeFileSync(lock, String(Date.now()), { flag: 'wx' });
} catch {
  let age = 0;
  try { age = Date.now() - statSync(lock).mtimeMs; } catch { age = LOCK_MS; }
  if (age < LOCK_MS) fail(3, `scaffold-plan: plans/${slug}.md is busy (another session is writing it); try again in a moment.`);
  rmSync(lock, { force: true });
  try { writeFileSync(lock, String(Date.now()), { flag: 'wx' }); } catch { fail(3, `scaffold-plan: plans/${slug}.md is busy.`); }
}
held = lock;

try {
  if (existsSync(plan)) {
    if (lstatSync(plan).isSymbolicLink()) fail(1, `scaffold-plan: plans/${slug}.md is a link; refused.`);
    const now = readFileSync(plan, 'utf8');
    let last = null;
    try { last = JSON.parse(readFileSync(record, 'utf8')).hash; } catch { last = null; }
    const untouched = last === hash(now);
    if (untouched && now === text) {
      process.stdout.write(`plans/${slug}.md unchanged (the generator's own draft).\n`);
      rmSync(lock, { force: true });
      process.exit(0);
    }
    if (!untouched && !force) fail(1, `scaffold-plan: plans/${slug}.md is hand-edited; nothing changed. Edit it in place, or replace it with --reset --force.`);
    if (untouched && !reset) fail(1, `scaffold-plan: plans/${slug}.md already exists from an older template; replace it with --reset.`);
  }
  const tmp = `${plan}.${process.pid}.tmp`;
  writeFileSync(tmp, text);
  renameSync(tmp, plan);
  mkdirSync(dirname(record), { recursive: true });
  writeFileSync(record, JSON.stringify({ hash: hash(text), at: new Date().toISOString() }));
  process.stdout.write(`Wrote plans/${slug}.md from the plan template. Fill it in place with edit_file; run check-plan.mjs --check on it before asking for approval.\n`);
} finally {
  rmSync(lock, { force: true });
}
