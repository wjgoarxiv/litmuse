// X28 Evidence view (`litmuse evidence [--tab criteria|lanes|gates] [--json]`): read-only three-tab view built from the
// same state files the card reads (goals, stage lanes, receipt/probe/plan/autoloop gates). Never writes, spawns or fetches.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { buildCard, fmtDuration, fmtQuiet } from './stage-card.mjs';
import { sessionPath } from '../plugin/hooks/lib/common.mjs';
import { receiptSettings } from '../plugin/hooks/lib/receipts.mjs';
import { resolveProjectStateRoot } from '../plugin/hooks/lib/workflow-stack.mjs';
import { tailLines } from '../plugin/hooks/lib/context-usage.mjs';
import { AUTOLOOP_MAX, readAutoloop } from '../plugin/hooks/lib/continuation.mjs';

export const EVIDENCE_TABS = Object.freeze(['criteria', 'lanes', 'gates']);

function readActiveGoal(cwd) {
  try {
    const dir = join(cwd, '.litmuse', 'goals');
    let best = null;
    for (const name of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
      try {
        const g = JSON.parse(readFileSync(join(dir, name), 'utf8'));
        const m = statSync(join(dir, name)).mtimeMs;
        if (g && g.status === 'active' && (!best || m > best.m)) best = { g, m, name };
      } catch { /* skip unreadable goal */ }
    }
    return best ? { ...best.g, autoloop: readAutoloop(dir, best.name, best.g.objective) } : null;
  } catch {
    return null;
  }
}

function readLatestReceiptEntry(cwd, session) {
  try {
    const dir = join(cwd, '.litmuse', 'receipts');
    const safe = session ? String(session).replace(/[^A-Za-z0-9_-]/g, '_') : null;
    const files = safe && existsSync(join(dir, `${safe}.jsonl`))
      ? [`${safe}.jsonl`]
      : existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.jsonl')) : [];
    let latest = null;
    for (const name of files) {
      const lines = tailLines(join(dir, name), 16 * 1024);
      const last = lines.at(-1);
      if (last && (!latest || String(last.ts ?? '') > String(latest.ts ?? ''))) latest = last;
    }
    return latest;
  } catch {
    return null;
  }
}

function readProbe(cwd, session, env) {
  if (!session) return null;
  try {
    const file = sessionPath(cwd, session, env)?.replace(/\.json$/, '.receipts.json');
    if (!file || !existsSync(file)) return null;
    const data = JSON.parse(readFileSync(file, 'utf8'));
    if (!Number.isInteger(data?.uiEdit) || data.uiEdit <= 0) return null;
    return (data.probeOkUi ?? -1) >= data.uiEdit ? 'passed' : 'waiting';
  } catch {
    return null;
  }
}

export function buildEvidence({ cwd = process.cwd(), env = process.env, now = Date.now() } = {}) {
  const root = resolveProjectStateRoot(cwd);
  const goal = readActiveGoal(root);
  const criteria = Array.isArray(goal?.criteria)
    ? goal.criteria.map((c) => ({
      id: String(c.id ?? ''),
      text: String(c.text ?? ''),
      status: String(c.status ?? 'open'),
      evidence: c.evidence ?? null,
    }))
    : [];
  const card = buildCard({ cwd: root, env, now });
  const lanes = (card.lanes ?? []).map((l) => ({
    id: l.id,
    type: String(l.type ?? '').replace(/^litmuse\//, ''),
    status: l.status,
    elapsedMs: l.elapsedMs,
    quietMs: l.quietMs ?? 0,
    stalled: Boolean(l.stalled),
  }));
  const settings = receiptSettings(env);
  const lastReceipt = readLatestReceiptEntry(root, card.session);
  const gates = {
    receipt: { mode: settings.gate, verifyNudge: settings.nudge, last: lastReceipt },
    probe: readProbe(root, card.session, env),
    plan: card.plan ? { file: card.plan.file, done: card.plan.done, total: card.plan.total, allOpenBlocked: Boolean(card.plan.allOpenBlocked) } : null,
    autoloop: goal ? { slug: goal.slug ?? null, ...(goal.autoloop ?? { n: 0, max: AUTOLOOP_MAX, leftMin: null }) } : null,
  };
  return { goal: goal ? { slug: goal.slug ?? null, objective: goal.objective ?? '' } : null, criteria, lanes, gates };
}

const shown = (text, max = 160) => {
  if (typeof text !== 'string' || !text) return '';
  const clean = text.replace(/[\u0000-\u001f\u007f-\u009f]/gu, ' ').replace(/\s+/gu, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
};

export function evidenceLines(data, { tab = null } = {}) {
  const show = (name) => !tab || tab === name;
  const out = [];
  if (show('criteria')) {
    const title = data.goal ? shown(data.goal.objective) || shown(data.goal.slug) : '';
    out.push(`Criteria and evidence${title ? ` (${title})` : ''}:`);
    if (!data.criteria.length) out.push('  (empty)');
    for (const c of data.criteria) {
      const evidence = shown(c.evidence, 120);
      out.push(`  ${shown(c.id, 40)}  ${shown(c.status, 40)}  ${shown(c.text)}${evidence ? `  [${evidence}]` : ''}`);
    }
  }
  if (show('lanes')) {
    out.push('Lanes:');
    if (!data.lanes.length) out.push('  (empty)');
    for (const l of data.lanes) {
      const state = l.stalled ? `${fmtQuiet(l.quietMs || l.elapsedMs)} (wake it?)` : `${shown(l.status, 40)} ${fmtDuration(l.elapsedMs)}`;
      out.push(`  ${shown(l.type, 80)}  ${state}`);
    }
  }
  if (show('gates')) {
    out.push('Gates:');
    const r = data.gates.receipt;
    const settled = Boolean(r.last) || data.gates.probe || data.gates.plan || data.gates.autoloop;
    if (!settled) {
      out.push('  (empty)');
    } else {
      const detail = r.last?.message ?? (r.last?.check ? `code changed after the last passing check; run ${r.last.check}` : r.last?.gate);
      const last = detail ? ` — ${shown(detail)}` : '';
      out.push(`  receipt: ${shown(r.mode, 40)} (verifyNudge=${r.verifyNudge ? 'on' : 'off'})${last}`);
      out.push(`  interface probe: ${shown(data.gates.probe ?? 'none', 40)}`);
      out.push(`  plan: ${data.gates.plan ? `${shown(data.gates.plan.file, 200)} (${data.gates.plan.done}/${data.gates.plan.total})` : 'none'}`);
      out.push(`  autoloop: ${data.gates.autoloop ? `${shown(data.gates.autoloop.slug, 80) || 'active'} (${data.gates.autoloop.n}/${data.gates.autoloop.max}${data.gates.autoloop.leftMin == null ? '' : `, ${data.gates.autoloop.leftMin} min left`})` : 'none'}`);
    }
  }
  return out;
}

export function evidenceCommand({ cwd = process.cwd(), env = process.env, flags = {}, print = console.log } = {}) {
  const tab = flags.tab ? String(flags.tab).toLowerCase() : null;
  if (tab && !EVIDENCE_TABS.includes(tab)) {
    print(`--tab takes one of: ${EVIDENCE_TABS.join(', ')}`);
    return 64;
  }
  const data = buildEvidence({ cwd, env });
  if (flags.json) print(JSON.stringify(data, null, 2));
  else for (const line of evidenceLines(data, { tab })) print(line);
  return 0;
}
