import { run } from './lib/common.mjs';
import { isChildCompaction, writeSnapshot } from './lib/handoff-snapshot.mjs';
import { markCompaction } from './lib/resume.mjs';
import { dropProseMark } from './lib/lit-session.mjs';

// PreCompact can neither inject context nor block, so the hook writes what must survive compaction to disk;
// SessionStart re-injects it when the session resumes with source "compact". The compaction mark lets SessionStart or
// the next Stop tell an active run or goal, once, to read the handoff and continue.
run((payload) => {
  try { dropProseMark(payload); } catch { /* the rule then waits for a new session */ }
  if (!writeSnapshot(payload)) return;
  // A helper's compaction leaves the main session's note and its resume mark alone.
  if (isChildCompaction(payload)) return;
  try { markCompaction(payload); } catch { /* without the mark nothing resumes; the snapshot still stands */ }
  process.stdout.write(`${JSON.stringify({ systemMessage: 'LitMuse saved .litmuse/handoff/latest.md' })}\n`);
});
