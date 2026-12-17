// C12: `workflow-check` reports whether Muse is ready for the LitMuse workflows (the plugin installed and enabled, its
// hooks and its agents approved). It only reads: it runs `muse plugins inspect` and approves nothing. Muse has no native
// goal, so `goal=litgoal` says LitMuse keeps its own ledger. `workflow-stage <family> <stage>` lets the model refine
// the stage the card shows; it writes only family, stage, counts, unit and one verdict to this session's stack.
import { muse } from './muse.mjs';
import { approvalStates } from './approvals.mjs';
import { loadStage } from './stage-card.mjs';
import { LATEST_DOCTOR } from './update-check.mjs';
import { WORKFLOW_FAMILIES, applyStackEvent, normalizeStage, readStack, writeStack } from '../plugin/hooks/lib/workflow-stack.mjs';

export function workflowCheck(env) {
  const r = muse(env, ['plugins', 'inspect', 'litmuse', '--json']);
  const states = r.ok ? approvalStates(r.json) : [];
  const enabled = r.ok && r.json?.record?.enabled !== false;
  const all = (kind) => r.ok && states.filter((s) => s.kind === kind).every((s) => s.status === 'trusted_enabled');
  const gates = { plugin: enabled, hooks: enabled && all('hook'), agents: enabled && all('agent') };
  const missing = Object.keys(gates).filter((g) => !gates[g]);
  return { pass: missing.length === 0, gates, missing, goal: 'litgoal' };
}

export function workflowCheckCommand(env, flags, print) {
  const report = workflowCheck(env);
  if (flags.json) print(JSON.stringify(report, null, 2));
  else {
    print(report.pass ? 'WORKFLOW_CHECK_PASS' : 'WORKFLOW_CHECK_FAIL');
    for (const [name, ok] of Object.entries(report.gates)) print(`${name}=${ok ? 'pass' : 'fail'}`);
    print('goal=litgoal (Muse has no native goal; LitMuse keeps its own ledger)');
    if (report.missing.length) print(`missing=${report.missing.join(',')} (run: ${LATEST_DOCTOR})`);
  }
  return report.pass ? 0 : 1;
}

export function workflowStageCommand(args, { cwd, env, flags, print }) {
  const [family, stage] = args;
  if (!WORKFLOW_FAMILIES[family]) {
    print(`Unknown family "${family ?? ''}". Families: ${Object.keys(WORKFLOW_FAMILIES).join(', ')}`);
    return 64;
  }
  if (!normalizeStage(family, stage)) {
    print(`Unknown ${family} stage "${stage ?? ''}". Stages: ${WORKFLOW_FAMILIES[family].join(', ')}`);
    return 64;
  }
  const session = flags.session ?? loadStage({ cwd, env })?.session;
  if (!session) {
    print('No LitMuse session is known in this folder; pass --session <id>.');
    return 2;
  }
  const verdicts = {};
  if (flags.verdict) {
    const [name, state] = String(flags.verdict).split('=');
    verdicts[name] = state;
  }
  const count = (v) => (v === undefined ? undefined : Number(v));
  const event = { type: 'record', family, stage, n: count(flags.n), total: count(flags.total), unit: flags.unit, verdicts };
  writeStack(cwd, session, applyStackEvent(readStack(cwd, session), event, new Date()).stack);
  const frame = readStack(cwd, session).frames.at(-1);
  const counts = frame?.n !== undefined && frame?.total !== undefined ? ` ${frame.n}/${frame.total}` : '';
  print(`WORKFLOW_STAGE: ${family} ${frame?.stage ?? stage}${counts}`);
  return 0;
}
