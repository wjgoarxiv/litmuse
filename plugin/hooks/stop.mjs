import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { run, block, activeRoute, readSession, writeSession, workspaceOf, PLUGIN_ROOT } from './lib/common.mjs';
import { GOAL_STATUS, readGoalRecord, writeGoalRecord } from './lib/goal.mjs';
import { resolveProjectStateRoot } from './lib/workflow-stack.mjs';
import { continuationHold } from './lib/continuation.mjs';
import { putNextStep } from './lib/next-step.mjs';
import { markLiveness, recordWaiting } from './lib/stage.mjs';
import { RESUME_LEAD, takeCompaction } from './lib/resume.mjs';
import { decidedSkills } from './lib/skill-cores.mjs';
import { autoHandoffDue } from './lib/auto-handoff.mjs';
import { codeEditedSince, probeStop, receiptStop } from './lib/receipts.mjs';
import { statusTurnSince } from './lib/now-view.mjs';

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

// At turn end the goal LitMuse owns is checked without running anything here: when every row of its plan is ticked, the
// session is asked once to run the check and close the goal. Advisory; the model runs the check.
// Independent of the live route: the goal outlives the prompt that started it. Asked once per turn (owner.askedFor).
function ownedGoalReady(payload) {
  const cwd = workspaceOf(payload);
  const root = resolveProjectStateRoot(cwd);
  if (readSession(payload)?.pauseTyped === true) return null;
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

const endsOnQuestion = (reply) => /[?？][\s*_]*$/u.test(reply);

// A lit-loop's goal question counts as asked once a closing reply showed its line (the `[lit:<id>]` tag is in it); only
// then does the prompt hook read a `yes` as its answer. With no reply text in the payload the asked question stands.
// A plan's question stands too, unless the reply shows neither the question nor the word `yes`: a `yes` typed after such
// a reply answers something else. A later reply that shows it opens it again.
function markLoopQuestion(payload) {
  const root = resolveProjectStateRoot(workspaceOf(payload));
  const consent = readGoalRecord(root, 'consent');
  if (!consent || consent.answeredAt || consent.shown === true || consent.sessionId !== (payload.session_id ?? null)) return;
  const reply = replyText(payload);
  if (consent.kind !== 'loop') {
    if (reply) writeGoalRecord(root, 'consent', { ...consent, shown: /Approve plan|\byes\b/iu.test(reply) });
    return;
  }
  if (!reply || reply.includes(`[lit:${consent.id}]`)) writeGoalRecord(root, 'consent', { ...consent, shown: true });
}

// A planned companion counts when one of its accepted read_skill ids was loaded or the reply has `SKIP <skill>: …`.
// Runs after the litgoal and lit-plan holds, never in a start-work run, blocks at most once per plan, and lets a turn
// that ends on a question pass (the plan carries to the answer).
function skillPlanHold(payload) {
  const state = readSession(payload);
  const plan = state?.skillPlan;
  if (!plan || !Array.isArray(plan.skills) || plan.heldAt || plan.skipTurn === (payload.turn_id ?? 'turn') || state.pauseTyped === true || state.corrupt || state.run?.status === 'active') return;
  const reply = replyText(payload);
  if (endsOnQuestion(reply)) return;
  const skipped = new Set([...reply.matchAll(/^\s*SKIP\s+(?:plugin:)?(?:litmuse:)?([A-Za-z0-9_-]+)\s*:/gmu)].map((m) => m[1]));
  // A `Skills: <id> use | <id> skip: <reason>` decision line settles its companions the same way; `use` only a cored one.
  for (const id of decidedSkills(reply, Array.isArray(plan.decide) ? plan.decide : [])) skipped.add(id);
  // A cored companion the first-write reminder named is not asked for again: the plan block carried its core, and
  // loading the whole skill after the work is done only costs a turn.
  if (plan.writeReminded && Array.isArray(plan.decide)) for (const id of plan.decide) skipped.add(id);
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

// A turn that only answered `lit now` or a plain status question. One that went on to write code or a plan is a turn of work.
function onlyStatus(payload) {
  const since = statusTurnSince(payload);
  return since !== null && !codeEditedSince(payload, since) && !planWrittenSince(workspaceOf(payload), since);
}

// The lit-plan gate holds a turn at most once, so a model that cannot write the plan still ends.
run((payload) => {
  // The liveness mark is written last, after every other record this hook writes, and says what the hook decided: a Stop that
  // blocks (exit 2) sends the session on working (`alive`); any other end leaves it `idle`. Exit hooks run on process.exit too.
  process.on('exit', (code) => markLiveness(payload, code === 2 ? 'alive' : 'idle'));
  if (/^\s*WAITING-ON-USER\s*:/mu.test(replyText(payload))) safely(() => recordWaiting(payload, true));
  // Every stop takes the compaction mark, so a later run never inherits an old compaction.
  const compacted = safely(() => takeCompaction(payload)) === true;
  // Its reply is no answer to an older question, so no gate of that work reads it; a running plan or goal still goes on.
  const status = safely(() => onlyStatus(payload)) === true;
  if (!status) safely(() => markLoopQuestion(payload));
  const handoff = safely(() => autoHandoffDue(payload, { running: readSession(payload)?.run?.status === 'active' }));
  if (handoff) block(handoff);
  if (status) {
    const live = activeRoute(payload);
    if (live && live.route !== 'lit-plan') continuationHold(payload, live, { compacted });
    return;
  }
  const goalHold = safely(() => ownedGoalReady(payload));
  if (goalHold) block(compacted ? `${RESUME_LEAD} ${goalHold}` : goalHold);
  // Q01/Q02 receipts, then the Q03 interface probe: each holds at most twice per prompt and never on unreadable state.
  const notes = [];
  for (const gate of [receiptStop, probeStop]) {
    const r = safely(() => {
      const s = readSession(payload);
      const planned = Array.isArray(s?.skillPlan?.skills) ? s.skillPlan.skills.map((k) => k.id) : [];
      return gate(payload, { route: s?.run?.status === 'active' ? 'start-work' : s?.route ?? null, prompt: s?.turnId ?? null, planned, reply: replyText(payload) });
    });
    if (r?.block) block(r.block);
    if (r?.note) notes.push(r.note);
  }
  if (notes.length) process.stdout.write(`${JSON.stringify({ systemMessage: notes.join(' ') })}\n`);
  const skillCheck = () => safely(() => skillPlanHold(payload));
  const state = activeRoute(payload);
  if (!state) return skillCheck();
  const turn = payload.turn_id ?? state.turnId ?? 'turn';
  if (state.route !== 'lit-plan') {
    if (!continuationHold(payload, state, { compacted })) skillCheck();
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
  // A planning turn that stops to ask the user something has no plan to write yet.
  if (state.stopHeldFor === turn || endsOnQuestion(replyText(payload))) return skillCheck();
  writeSession(payload, { ...state, stopHeldFor: turn });
  block(`LitMuse lit-plan gate: this planning turn has no plan file yet. Write the plan to plans/<slug>.md (task rows as "- [ ] N. <title>"), run \`node ${join(PLUGIN_ROOT, 'skills', 'lit-plan', 'scripts', 'goal-propose.mjs')} plans/<slug>.md\` once, and end the reply with the approval question and answer guide it prints.`);
});
