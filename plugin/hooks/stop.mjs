import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { run, block, activeRoute, readSession, writeSession, workspaceOf, PLUGIN_ROOT } from './lib/common.mjs';
import { GOAL_STATUS, readGoalRecord, writeGoalRecord } from './lib/goal.mjs';
import { resolveProjectStateRoot } from './lib/workflow-stack.mjs';
import { continuationHold } from './lib/continuation.mjs';
import { putNextStep } from './lib/next-step.mjs';
import { markLiveness } from './lib/stage.mjs';

// The newest plan written since the route started, as `plans/<name>.md`, or null.
function planWrittenSince(cwd, since) {
  const dir = join(cwd, 'plans');
  if (!existsSync(dir)) return null;
  let best = null;
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.md')) continue;
    let mtime;
    try {
      mtime = statSync(join(dir, f)).mtimeMs;
    } catch {
      continue; // removed since the listing
    }
    if (mtime >= since && (!best || mtime > best.mtime)) best = { name: `plans/${f}`, mtime };
  }
  return best?.name ?? null;
}

const readText = (path) => {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return null;
  }
};

// A saved plan with a `## Done when` check needs its goal question before the turn ends: the consent record must name
// this plan and be newer than it. Returns the hold message, or null.
function goalQuestionMissing(cwd, saved) {
  const text = readText(join(cwd, saved));
  if (text === null || !/^##\s+Done when\s*$/imu.test(text) || /^goal:\s*never\s*$/mu.test(text)) return null;
  const consent = readGoalRecord(resolveProjectStateRoot(cwd), 'consent');
  if (consent && consent.plan === saved && Date.parse(consent.askedAt) >= statSync(join(cwd, saved)).mtimeMs - 1000) return null;
  return `LitMuse lit-plan gate: ${saved} has a \`## Done when\` block but no goal question yet. Run \`node ${join(PLUGIN_ROOT, 'skills', 'lit-plan', 'scripts', 'goal-propose.mjs')} ${saved}\` once and end the reply with what it prints (the approval question, then its answer guide), then end the turn.`;
}

// At turn end the goal LitMuse owns is checked the only way a 5 s hook can: when every row of its plan is ticked, the
// session is asked once to run the check and close the goal. Advisory; the model runs the check.
// Independent of the live route: the goal outlives the prompt that started it. Asked once per turn (owner.askedFor).
function ownedGoalReady(payload) {
  const cwd = workspaceOf(payload);
  const root = resolveProjectStateRoot(cwd);
  const owner = readGoalRecord(root, 'owner');
  const turn = payload.turn_id ?? 'turn';
  if (!owner || owner.closed || owner.sessionId !== (payload.session_id ?? null) || owner.askedFor === turn) return null;
  const text = readText(join(cwd, String(owner.plan ?? '')));
  if (text === null || /^- \[ \] (?:\d+|F\d+)\. /mu.test(text) || !/^- \[x\] /imu.test(text)) return null;
  writeGoalRecord(root, 'owner', { ...owner, askedFor: turn });
  return `LitMuse goal check [lit:${owner.id}]: every row of ${owner.plan} is ticked. Run \`${owner.check}\` once. When it exits 0, call update_goal with status complete and show: ${GOAL_STATUS.met(owner.id)}. When it fails, say which test failed and keep the goal open.`;
}

// The reply the turn ends on, when the Stop payload carries it. Which field Muse fills is a host probe still owed, so
// every known name is read; with none, the one block below is the whole check.
function replyText(payload) {
  return ['last_assistant_message', 'assistant_message', 'response', 'reply'].map((k) => payload[k]).find((v) => typeof v === 'string' && v.trim()) ?? '';
}

// A planned companion counts when one of its accepted read_skill ids was loaded or the reply has `SKIP <skill>: …`.
// Runs after the litgoal and lit-plan holds, never in a start-work run, blocks at most once per plan, and lets a turn
// that ends on a question pass (the plan carries to the answer).
function skillPlanHold(payload) {
  const state = readSession(payload);
  const plan = state?.skillPlan;
  if (!plan || !Array.isArray(plan.skills) || plan.heldAt || state.corrupt || state.run?.status === 'active') return;
  const reply = replyText(payload);
  if (/[?？]\s*$/u.test(reply)) return;
  const skipped = new Set([...reply.matchAll(/^\s*SKIP\s+(?:plugin:)?(?:litmuse:)?([A-Za-z0-9_-]+)\s*:/gmu)].map((m) => m[1]));
  const loaded = new Set(Array.isArray(state.skillsLoaded) ? state.skillsLoaded : []);
  const missing = plan.skills.filter((s) => !skipped.has(s.id) && !(s.accept ?? []).some((id) => loaded.has(id)));
  if (!missing.length) return;
  writeSession(payload, { ...state, skillPlan: { ...plan, heldAt: payload.turn_id ?? 'turn' } });
  const names = missing.map((s) => `\`${s.id}\` (read_skill \`${s.accept[0]}\`)`).join(', ');
  block(`LitMuse skill plan: ${missing.length === 1 ? 'this planned skill was' : 'these planned skills were'} neither loaded nor skipped: ${names}. Load each with read_skill and do its part, or write \`SKIP <skill>: <reason>\` on its own line in your reply, then end the turn. This check runs once.`);
}

const safely = (read) => {
  try {
    return read();
  } catch {
    return null;
  }
};

// The lit-plan gate holds a turn at most once, so a model that cannot write the plan still ends.
run((payload) => {
  markLiveness(payload, 'idle');
  const goalHold = safely(() => ownedGoalReady(payload));
  if (goalHold) block(goalHold);
  const skillCheck = () => safely(() => skillPlanHold(payload));
  const state = activeRoute(payload);
  if (!state) return skillCheck();
  const turn = payload.turn_id ?? state.turnId ?? 'turn';
  if (state.route !== 'lit-plan') {
    if (!continuationHold(payload, state)) skillCheck();
    return;
  }
  const saved = planWrittenSince(workspaceOf(payload), state.activatedAt ?? 0);
  // A saved plan arms a one-word `go` for this session; the skill's closing line says so.
  if (saved) {
    const ask = state.stopHeldFor === `goal:${turn}` ? null : safely(() => goalQuestionMissing(workspaceOf(payload), saved));
    if (ask) {
      writeSession(payload, { ...state, stopHeldFor: `goal:${turn}` });
      block(ask);
    }
    putNextStep(payload, saved);
    return skillCheck();
  }
  if (state.stopHeldFor === turn) return skillCheck();
  writeSession(payload, { ...state, stopHeldFor: turn });
  block('LitMuse lit-plan gate: this planning turn has no plan file yet. Write the plan to plans/<slug>.md (task rows as "- [ ] N. <title>"), then end the turn and point the user to /start-work.');
});
