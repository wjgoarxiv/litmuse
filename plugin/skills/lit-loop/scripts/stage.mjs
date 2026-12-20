#!/usr/bin/env node
// `node <skill-dir>/scripts/stage.mjs <STAGE> [--session <id>]`: moves the lit-loop frame of this session to the named
// stage (PIN, RED, GREEN, VERIFY, REVIEW or RECORD), so the status card shows the steps the hooks cannot see: REVIEW
// when a review starts and RECORD when the criterion is recorded. It writes only the stage into this session's
// workflow stack under .litmuse/, like `litmuse workflow-stage loop <STAGE>`, and works from the plugin alone.
import { safeId } from '../../../hooks/lib/common.mjs';
import { WORKFLOW_FAMILIES, applyStackEvent, normalizeStage, readStack, resolveProjectStateRoot, writeStack } from '../../../hooks/lib/workflow-stack.mjs';
import { latestFile, readStage, workspaceHash } from '../../../hooks/lib/stage.mjs';

const args = process.argv.slice(2);
const at = args.indexOf('--session');
const stage = normalizeStage('loop', args.find((arg, i) => !arg.startsWith('--') && (at === -1 || i !== at + 1)));
if (!stage) {
  console.log(`Unknown loop stage. Stages: ${WORKFLOW_FAMILIES.loop.join(', ')}`);
  process.exit(64);
}
const cwd = process.cwd();
// Without --session: the newest session of this folder (or of its project root), as the status card finds it.
const newest = () => {
  const pointer = readStage(latestFile()) ?? {};
  return [cwd, resolveProjectStateRoot(cwd)].map((dir) => pointer[workspaceHash(dir)]?.session).find(Boolean);
};
const session = safeId(at === -1 ? newest() : args[at + 1]);
if (!session) {
  console.log('No LitMuse session is known in this folder; pass --session <id> (the id is in the activation context).');
  process.exit(2);
}
// Only a lit-loop frame moves: a start-work run or any other frame on top is left as it is.
const stack = readStack(cwd, session);
if (stack.frames.at(-1)?.family !== 'loop') {
  console.log('No lit-loop step is live in this session; nothing changed.');
  process.exit(0);
}
writeStack(cwd, session, applyStackEvent(stack, { type: 'record', family: 'loop', stage }, new Date()).stack);
console.log(`WORKFLOW_STAGE: loop ${readStack(cwd, session).frames.at(-1)?.stage ?? stage}`);
