#!/usr/bin/env node
// litgoal.mjs: the writer for a litgoal record, so the model does not hand-edit the JSON for these verbs.
//
//   node litgoal.mjs create-goals <slug> --objective "<sentence>" --criterion "<text>"...
//   node litgoal.mjs steer <record> --kind <kind> --directive "<text>" --evidence <file> --rationale "<text>"
//   node litgoal.mjs status <record>
//   node litgoal.mjs record-evidence <record> <criterion> <file>... [--inputs <file>...]
//   node litgoal.mjs unknown add <record> --kind KK|KU|UK|UU --text "<question>" [--critical] [--probe "<command>" | --ask-user]
//   node litgoal.mjs unknown resolve <record> <id> --evidence <file>
//   node litgoal.mjs unknown list <record>
//   node litgoal.mjs native-worker --condition "<one line>" [--mode print|bg] [--name <n>] [--execute]
//
// X09: an open KU, UK or UU item needs a deterministic probe (or `--ask-user` when only the user can answer it); closing
// one needs an evidence file; an open critical item blocks completion (check-goal.mjs refuses a done record).
// X10: `--inputs` binds a pass to each file's SHA-256; a changed or missing input reads as stale and is no pass.
// X11: native-worker is a dry run unless `--execute`; it launches `muse exec "/goal <condition>"` with stdin closed.
// Exit codes: 0 ok, 1 refused, 2 usage, 64 refused worker condition.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, openSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { acquireOwnerLock, releaseOwnerLock } from '../../lit-team/scripts/owner-lock.mjs';
import { checkGoal, inputHash, staleInputs } from './check-goal.mjs';

const KINDS = new Set(['KK', 'KU', 'UK', 'UU']);
const out = (line) => process.stdout.write(`${line}\n`);
const err = (line) => process.stderr.write(`${line}\n`);

function flag(args, name) {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
}
function listAfter(args, name) {
  const i = args.indexOf(name);
  if (i < 0) return [];
  const rest = [];
  for (const a of args.slice(i + 1)) {
    if (a.startsWith('--')) break;
    rest.push(a);
  }
  return rest;
}

function load(path) {
  return JSON.parse(readFileSync(resolve(path), 'utf8'));
}
function save(path, record) {
  const file = resolve(path);
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, `${JSON.stringify({ ...record, updated: new Date().toISOString() }, null, 2)}\n`);
  renameSync(tmp, file);
}

// Lanes add evidence to one record at the same time. Each read, change and save is one turn under the record's lock, so
// no save writes over another one.
function locked(path, change) {
  const lock = `${resolve(path)}.lock`;
  const owner = acquireOwnerLock(lock, { timeoutMs: 5000 });
  try { return change(); } finally { releaseOwnerLock(lock, owner); }
}
/** `change` under the lock of a record that exists; a missing record is reported by its own read, with no lock made. */
const onRecord = (path, change) => (path && existsSync(resolve(path)) ? locked(path, change) : change());

function allAfter(args, name) {
  return args.flatMap((a, i) => (args[i - 1] === name ? [a] : []));
}

// C16: the record from a slug, an objective and its criteria, all open at attempt 1. An existing slug is never replaced.
function createGoals(args) {
  const [slug] = args;
  const objective = flag(args, '--objective');
  const criteria = allAfter(args, '--criterion').map((t) => t.trim()).filter(Boolean);
  if (!/^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/u.test(slug ?? '') || !objective?.trim() || !criteria.length) {
    err('usage: create-goals <slug: lowercase kebab-case, at most 40> --objective "<sentence>" --criterion "<text>"...');
    return 2;
  }
  const path = join(process.cwd(), '.litmuse', 'goals', `${slug}.json`);
  mkdirSync(dirname(path), { recursive: true });
  return locked(path, () => createRecord(path, slug, objective, criteria));
}

function createRecord(path, slug, objective, criteria) {
  if (existsSync(path)) { err(`refused: ${slug} already exists; update it with steer or record-evidence`); return 1; }
  save(path, {
    slug, objective: objective.trim(), non_goals: [],
    criteria: criteria.map((text, i) => ({ id: `c${i + 1}`, text, status: 'open', attempt: 1, evidence: [] })),
    status: 'active', session_id: null, native: { state: 'unavailable', synced: null },
    steering: [], blockers: [], unknowns: [], verdict: null,
  });
  out(`created .litmuse/goals/${slug}.json with ${criteria.length} criteria`);
  return 0;
}

const STEER_KINDS = new Set(['add_criterion', 'redirect', 'narrow_scope', 'reprioritize', 'annotate']);
const WEAKENS = /\b(?:skip|bypass|disable|drop|remove|delete|ignore)\b.*\b(?:tests?|checks?|gates?|criteri(?:on|a)|review|evidence)\b|\bmark (?:it |this |the goal )?(?:as )?(?:done|complete|passed?)\b/iu;

// C16: a structured steering decision. Free text, a missing evidence file or rationale, and a directive that would
// weaken completion are refused; only add_criterion changes the criteria, and only by adding one.
function steer(args) {
  const [path, ...rest] = args;
  const kind = flag(rest, '--kind');
  const directive = flag(rest, '--directive')?.trim();
  const evidence = flag(rest, '--evidence');
  const rationale = flag(rest, '--rationale')?.trim();
  if (!path || !STEER_KINDS.has(kind) || !directive) {
    err(`usage: steer <record> --kind ${[...STEER_KINDS].join('|')} --directive "<text>" --evidence <file> --rationale "<text>"`);
    return 2;
  }
  if (!evidence || !existsSync(resolve(evidence)) || !rationale) { err('refused: steering needs --evidence <existing file> and --rationale "<why>"'); return 1; }
  if (WEAKENS.test(directive)) { err('refused: this directive would weaken completion; a goal only gains work through steering'); return 1; }
  const record = load(path);
  const at = new Date().toISOString();
  if (kind === 'add_criterion') {
    record.criteria = Array.isArray(record.criteria) ? record.criteria : [];
    const next = Math.max(0, ...record.criteria.map((c) => Number(String(c.id).slice(1)) || 0)) + 1;
    record.criteria.push({ id: `c${next}`, text: directive, status: 'open', attempt: 1, evidence: [] });
  }
  record.steering = [...(Array.isArray(record.steering) ? record.steering : []), { kind, directive, evidence, rationale, at }];
  save(path, record);
  out(`steering recorded: ${kind}: ${directive}`);
  return 0;
}

function status(path) {
  const record = load(path);
  const result = checkGoal(record, process.cwd());
  const stale = staleInputs(record, process.cwd());
  const pass = result.rows.filter((r) => r.status === 'pass' && r.backed && !stale[r.id]).length;
  out(`${record.slug}: ${record.status}, ${pass}/${result.rows.length} pass`);
  for (const r of result.rows) {
    const word = stale[r.id] ? `stale (${stale[r.id].join(', ')} changed)` : r.status === 'pass' && !r.backed ? 'pass, not backed' : r.status;
    out(`  ${r.id} ${word}`);
  }
  const open = (record.unknowns ?? []).filter((u) => u.status === 'open');
  for (const u of open) out(`  ${u.id} ${u.kind}${u.critical ? ' critical' : ''} open: ${u.text}${u.askUser ? ' (ask the user)' : ''}`);
  if (open.length && open.every((u) => u.askUser) && result.rows.every((r) => r.status === 'pass')) out('  needs_user_decision: only questions for the user remain; ask them and stop.');
  const last = (record.steering ?? []).at(-1);
  if (last) out(`  last steering: ${typeof last === 'string' ? last : last.kind && last.directive ? `${last.kind}: ${last.directive}` : JSON.stringify(last)}`);
  return 0;
}

function recordEvidence(args) {
  const [path, id, ...rest] = args;
  const files = rest.filter((a, i) => !a.startsWith('--') && !rest.slice(0, i).includes('--inputs'));
  const inputs = listAfter(rest, '--inputs');
  if (!path || !/^c\d+$/u.test(id ?? '') || !files.length) { err('usage: record-evidence <record> <criterion> <file>... [--inputs <file>...]'); return 2; }
  const missing = [...files, ...inputs].filter((f) => !existsSync(resolve(f)));
  if (missing.length) { err(`refused: no such file: ${missing.join(', ')}`); return 1; }
  const record = load(path);
  const c = (record.criteria ?? []).find((x) => x.id === id);
  if (!c) { err(`refused: no criterion ${id}`); return 1; }
  c.evidence = [...new Set([...(c.evidence ?? []), ...files])];
  c.inputs = inputs.map((f) => ({ path: f, sha256: inputHash(resolve(f)) }));
  const probe = checkGoal({ ...record, status: 'active' }, process.cwd()).rows.find((r) => r.id === id);
  c.status = probe?.backed ? 'pass' : c.status === 'pass' ? 'open' : c.status;
  save(path, record);
  out(`${id}: ${c.status}${probe?.backed ? '' : ` (${probe?.gaps.join('; ')})`}`);
  return 0;
}

function unknown(args) {
  const [verb, path, ...rest] = args;
  if (!path) { err('usage: unknown add|resolve|list <record> ...'); return 2; }
  const record = load(path);
  record.unknowns = Array.isArray(record.unknowns) ? record.unknowns : [];
  if (verb === 'list') {
    for (const u of record.unknowns) out(`${u.id} ${u.kind}${u.critical ? ' critical' : ''} ${u.status}: ${u.text}`);
    return 0;
  }
  if (verb === 'add') {
    const kind = flag(rest, '--kind');
    const text = flag(rest, '--text');
    const probe = flag(rest, '--probe');
    const askUser = rest.includes('--ask-user');
    if (!KINDS.has(kind) || !text?.trim()) { err('usage: unknown add <record> --kind KK|KU|UK|UU --text "<question>" [--critical] [--probe "<command>" | --ask-user]'); return 2; }
    if (kind !== 'KK' && !probe?.trim() && !askUser) { err(`refused: an open ${kind} item needs --probe "<command that answers it>" (or --ask-user when only the user can answer it)`); return 1; }
    const id = `u${record.unknowns.length + 1}`;
    record.unknowns.push({ id, kind, text: text.trim(), critical: rest.includes('--critical'), ...(probe ? { probe } : {}), ...(askUser ? { askUser: true } : {}), status: kind === 'KK' ? 'resolved' : 'open' });
    save(path, record);
    out(`${id} added`);
    return 0;
  }
  if (verb === 'resolve') {
    const [id] = rest;
    const evidence = flag(rest, '--evidence');
    const u = record.unknowns.find((x) => x.id === id);
    if (!u) { err(`refused: no unknown ${id}`); return 1; }
    if (!evidence || !existsSync(resolve(evidence))) { err('refused: closing an unknown needs --evidence <file that answers it>'); return 1; }
    Object.assign(u, { status: 'resolved', evidence });
    save(path, record);
    out(`${id} resolved`);
    return 0;
  }
  err('usage: unknown add|resolve|list <record> ...');
  return 2;
}

// Secret-like text never rides into a worker prompt.
const SECRET = /(?:api[_-]?key|secret|token|password|passwd|bearer|private[_-]?key)\s*[:=]|\b(?:sk|ghp|gho|xox[abp]|AKIA)[-_A-Za-z0-9]{8,}|-----BEGIN/iu;
function nativeWorker(args) {
  const condition = flag(args, '--condition');
  const mode = flag(args, '--mode') ?? 'print';
  const name = flag(args, '--name');
  const refuse = (why) => { err(`refused: ${why}`); return 64; };
  if (typeof condition !== 'string' || !condition.trim()) return refuse('--condition is empty');
  if (/[\r\n]/u.test(condition)) return refuse('the condition must be one line');
  if (/^\s*\//u.test(condition)) return refuse('the condition may not start with a slash command');
  if (SECRET.test(condition)) return refuse('the condition carries secret-like text');
  if (!['print', 'bg'].includes(mode)) return refuse('--mode is print or bg');
  if (mode === 'bg' && !/^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/u.test(name ?? '')) return refuse('--name is required for --mode bg (letters, digits, - and _)');
  const bin = (process.env.LITMUSE_MUSE_BIN ?? 'muse').split(' ');
  const argv = [...bin.slice(1), 'exec', '--trust-workspace', `/goal ${condition.trim()}`];
  const shown = `muse exec --trust-workspace ${JSON.stringify(`/goal ${condition.trim()}`)}`;
  if (!args.includes('--execute')) {
    out(`DRY_RUN: would launch native /goal worker (${mode}).`);
    out(`  ${shown}${mode === 'bg' ? `  (detached; output in .litmuse/workers/${name}.log)` : ''}`);
    out('  Add --execute to launch it.');
    return 0;
  }
  if (mode === 'bg') {
    const log = join(process.cwd(), '.litmuse', 'workers', `${name}.log`);
    mkdirSync(dirname(log), { recursive: true });
    const fd = openSync(log, 'a');
    const child = spawn(bin[0], argv, { cwd: process.cwd(), detached: true, stdio: ['ignore', fd, fd] });
    child.unref();
    out(`Native /goal worker launched (bg): ${name}, output in .litmuse/workers/${name}.log.`);
    return 0;
  }
  const r = spawnSync(bin[0], argv, { cwd: process.cwd(), stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });
  if (r.status === 0) {
    out('Native /goal worker launched (print).');
    if (r.stdout) out(r.stdout.trimEnd());
    return 0;
  }
  out(`Native /goal worker failed (print), exit ${r.status ?? 'none'}.`);
  return r.status || 1;
}

export function main(argv = process.argv.slice(2)) {
  const [verb, ...rest] = argv;
  try {
    if (verb === 'create-goals') return createGoals(rest);
    if (verb === 'steer') return onRecord(rest[0], () => steer(rest));
    if (verb === 'status' && rest[0]) return status(rest[0]);
    if (verb === 'record-evidence') return onRecord(rest[0], () => recordEvidence(rest));
    if (verb === 'unknown') return onRecord(rest[1], () => unknown(rest));
    if (verb === 'native-worker') return nativeWorker(rest);
  } catch (e) {
    err(`litgoal: ${e.message}`);
    return 1;
  }
  err('usage: litgoal.mjs create-goals|steer|status|record-evidence|unknown|native-worker ...');
  return 2;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main();
