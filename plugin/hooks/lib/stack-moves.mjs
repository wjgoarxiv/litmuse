// The hooks' observations that move the workflow stack's top frame (`move` events in workflow-stack.mjs), so the card's
// stage map leaves its entry stage with no help from the model. PostToolUse reads only the tool name, the paths it
// wrote and the shell command's shape: a lit-loop test written is RED, a source file written after it is GREEN, a test
// run after that is VERIFY; a lit-plan saved under plans/ finishes its frame; a ticked row of start-work's own plan
// moves the task count; a reviewer spawned during review-work marks its lane running. Best effort, like every stack write.
import { readFileSync, statSync } from 'node:fs';
import { relative, resolve, sep } from 'node:path';
import { blockedRows, safeId, workspaceOf } from './common.mjs';
import { FILE_TOOLS, SHELL_TOOLS } from './policy.mjs';
import { REVIEW_LANES, applyStackEvent, readStack, resolveProjectStateRoot, writeStack } from './workflow-stack.mjs';

const TEST_PATH = /(?:^|\/)(?:tests?|__tests__|spec)\/|\.(?:test|spec)\.[cm]?[jt]sx?$|(?:^|\/)test_[^/]+\.py$|_test\.(?:py|go)$/u;
const TEST_RUN = /(?:^|[\s;&|(])(?:npm\s+(?:run\s+)?test|pnpm\s+(?:run\s+)?test|yarn\s+test|bun\s+test|node\s+--test|npx\s+(?:vitest|jest)|vitest|jest|pytest|go\s+test|cargo\s+test)\b/u;
const PLAN_FILE = /^plans\/[A-Za-z0-9_-][A-Za-z0-9._-]*\.md$/u;
const STATE_PATH = /^(?:\.litmuse|plans|evidence)\//u;

// Every path the call wrote, relative to the project root, inside it.
function writtenPaths(tool, input, root) {
  const raw = ['path', 'file_path', 'target_path', 'file'].map((k) => input[k]).filter((v) => typeof v === 'string');
  if (tool === 'apply_patch') {
    const text = Object.values(input).filter((v) => typeof v === 'string').join('\n');
    for (const m of text.matchAll(/^\*\*\* (?:Add|Update) File:\s*(.+?)\s*$/gmu)) raw.push(m[1]);
  }
  return raw.map((p) => relative(root, resolve(root, p)).split(sep).join('/')).filter((p) => p && !p.startsWith('..'));
}

function planCount(root, plan) {
  try {
    const file = resolve(root, plan);
    if (statSync(file).size > 256 * 1024) return null;
    const text = readFileSync(file, 'utf8');
    const total = (text.match(/^- \[[ xX]\] /gmu) ?? []).length;
    return total ? { n: (text.match(/^- \[[xX]\] /gmu) ?? []).length, total, blocked: blockedRows(text).length } : null;
  } catch {
    return null;
  }
}

/** The `move` the call makes on the top frame, or null. */
export function moveFor(frame, tool, input, root) {
  if (!frame || frame.status !== 'active') return null;
  if (FILE_TOOLS.has(tool)) {
    const paths = writtenPaths(tool, input, root);
    if (frame.family === 'loop') {
      if ((frame.stage === 'PIN' || frame.stage === 'RECORD') && paths.some((p) => TEST_PATH.test(p))) return { family: 'loop', stage: 'RED' };
      if (frame.stage === 'RED' && paths.some((p) => !TEST_PATH.test(p) && !STATE_PATH.test(p))) return { family: 'loop', stage: 'GREEN' };
      return null;
    }
    if (frame.skill === 'lit-plan' && !frame.done) {
      const plan = paths.find((p) => PLAN_FILE.test(p));
      return plan ? { family: 'main', stage: 'plan', done: true, ref: { plan } } : null;
    }
    if (frame.family === 'main' && frame.stage === 'work' && frame.ref?.plan && paths.includes(frame.ref.plan)) {
      const count = planCount(root, frame.ref.plan);
      return count ? { family: 'main', stage: 'work', ...count, unit: 'task' } : null;
    }
    return null;
  }
  if (SHELL_TOOLS.has(tool) && frame.family === 'loop' && frame.stage === 'GREEN') {
    const command = input.command ?? input.cmd ?? input.script;
    return TEST_RUN.test(Array.isArray(command) ? command.join(' ') : String(command ?? '')) ? { family: 'loop', stage: 'VERIFY' } : null;
  }
  if (tool === 'subagent_spawn' && frame.family === 'main' && frame.stage === 'review') {
    const text = `${input.subagent_type ?? ''} ${input.objective ?? input.prompt ?? input.description ?? ''}`.toLowerCase();
    const names = (w) => new RegExp(`\\b${w}\\b`, 'u').test(text);
    // A lane named by its id wins over one only a word of it names (a security reviewer may still read "the diff").
    const lane = REVIEW_LANES.find(({ id }) => names(id)) ?? REVIEW_LANES.find(({ words }) => words.some(names));
    return lane && !['pass', 'fail'].includes(frame.verdicts?.[lane.id]) ? { family: 'main', stage: 'review', verdicts: { [lane.id]: 'running' } } : null;
  }
  return null;
}

/** PostToolUse: applies the call's move to this session's stack. */
export function observeMove(payload, tool, input) {
  if (!safeId(payload?.session_id)) return;
  try {
    const cwd = workspaceOf(payload);
    const stack = readStack(cwd, payload.session_id);
    const move = moveFor(stack.frames.at(-1), tool, input ?? {}, resolveProjectStateRoot(cwd));
    if (move) writeStack(cwd, payload.session_id, applyStackEvent(stack, { type: 'move', ...move }, new Date()).stack);
  } catch { /* the stack is best effort; the tool result stands */ }
}

/** A closed start-work run (complete or ended): its frame moves to `done`, so the card leaves the work stage. */
export function finishRunFrame(payload) {
  if (!safeId(payload?.session_id)) return;
  try {
    const cwd = workspaceOf(payload);
    const stack = readStack(cwd, payload.session_id);
    const frame = stack.frames.findLast((f) => f.skill === 'start-work' && f.family === 'main');
    if (!frame || frame.stage === 'done') return;
    Object.assign(frame, { stage: 'done', done: true, at: new Date().toISOString() });
    writeStack(cwd, payload.session_id, stack);
  } catch { /* the stack is best effort */ }
}
