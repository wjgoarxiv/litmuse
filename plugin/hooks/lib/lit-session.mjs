import { existsSync, lstatSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { PLUGIN_ROOT, sessionFile } from './common.mjs';

// A session where the user never typed `lit` stays quiet: the prose rule and the humanizer's post-edit advisory belong
// to a session where `lit` fired. The route journal beside the session record (writeSession) is the record of that:
// a line with a route was written by a `lit` activation.
export function litFired(payload) {
  const file = sessionFile(payload);
  if (!file) return false;
  try {
    return readFileSync(file.replace(/\.json$/, '.journal'), 'utf8').split('\n').some((line) => {
      try { return Boolean(JSON.parse(line).route); } catch { return false; }
    });
  } catch {
    return false;
  }
}

const proseMark = (payload) => sessionFile(payload)?.replace(/\.json$/, '.prose') ?? null;

/** The writing rule for the first `lit` prompt of a session, and for the next one after a compaction; else null. */
export function takeProseRule(payload) {
  const mark = proseMark(payload);
  if (mark && existsSync(mark)) return null;
  const rule = readFileSync(join(PLUGIN_ROOT, 'context', 'writing-prose.md'), 'utf8').trim();
  try {
    if (mark && !lstatSync(dirname(mark)).isSymbolicLink()) writeFileSync(mark, String(Date.now()));
  } catch {
    // without the mark the rule comes again with the next `lit` prompt; that is harmless
  }
  return rule;
}

/** PreCompact: the compacted history loses the rule, so the next `lit` prompt carries it again. */
export function dropProseMark(payload) {
  const mark = proseMark(payload);
  if (mark) rmSync(mark, { force: true });
}
