import { lstatSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { sessionFile } from './common.mjs';

// A compaction is a crossing: PreCompact marks it next to the session's route state, and the first of SessionStart
// (source compact) or Stop takes the mark, so the resume line is said once per compaction. Muse gives a hook no way to
// start a model turn, so the line reaches the model in the context SessionStart adds, or in the continuation Stop
// gives the run anyway; a compaction while the session is idle waits for the user's next message.
const FRESH_MS = 24 * 3600 * 1000;
export const HANDOFF_PATH = '.litmuse/handoff/latest.md';

const markerOf = (payload) => sessionFile(payload)?.replace(/\.json$/, '.compacted') ?? null;

export function markCompaction(payload, now = Date.now()) {
  const file = markerOf(payload);
  if (!file) return;
  try {
    if (lstatSync(dirname(file)).isSymbolicLink()) return;
  } catch {
    // no session folder yet; mkdir makes a real one
  }
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, String(now));
}

/** Takes the compaction mark (it is removed either way); true when it was there and is under 24 hours old. */
export function takeCompaction(payload, now = Date.now()) {
  const file = markerOf(payload);
  if (!file) return false;
  let at;
  try {
    if (!lstatSync(file).isFile()) return false;
    at = Number(readFileSync(file, 'utf8'));
  } catch {
    return false;
  }
  rmSync(file, { force: true });
  return Number.isFinite(at) && now - at <= FRESH_MS;
}

/** The SessionStart line for the work a compaction interrupted. */
export function resumeLine(work) {
  const what = work.kind === 'run'
    ? `this session's start-work run of ${work.plan} is still active`
    : `this session's goal ${work.path} is still open (next criterion ${work.criterion})`;
  return `LitMuse resume: the context was just compacted and ${what}. Read ${HANDOFF_PATH} (the saved handoff), check it against the repository, then continue the current row without waiting for the user. This line comes once per compaction.`;
}

/** The lead a Stop continuation carries when SessionStart did not deliver the resume for this compaction. */
export const RESUME_LEAD = `LitMuse resume: the context was compacted since the last stop. Read ${HANDOFF_PATH} (the saved handoff) and check it against the repository first.`;
