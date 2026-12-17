import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parsePlan } from './autopilot.mjs';
import { resolveProjectStateRoot } from './workflow-stack.mjs';

// X23: SessionStart names the newest valid plan (from the project root, also when the session starts in a nested
// folder): a regular `plans/<slug>.md` file, no link, under the size cap, with numbered rows and one still open. A session
// that already runs a plan hears nothing about another one. Any read failure gives no notice.
const PLAN_BYTES = 256 * 1024;
export function newestPlanNotice(cwd, run) {
  const root = resolveProjectStateRoot(cwd);
  const dir = join(root, 'plans');
  let best = null;
  for (const name of readdirSync(dir)) {
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]*\.md$/u.test(name)) continue;
    try {
      const st = lstatSync(join(dir, name));
      if (!st.isFile() || st.size > PLAN_BYTES || (best && st.mtimeMs <= best.mtime)) continue;
      const { rows } = parsePlan(readFileSync(join(dir, name), 'utf8'));
      const open = rows.filter((r) => !r.done);
      if (open.length) best = { name: `plans/${name}`, mtime: st.mtimeMs, rows, next: open.find((r) => !r.blocked && !r.impossible) };
    } catch { /* unreadable: skipped */ }
  }
  if (!best) return null;
  if (run?.status === 'active' && typeof run.plan === 'string' && run.plan !== best.name) return null;
  const open = best.rows.filter((r) => !r.done).length;
  const next = best.next ? `; next "${best.next.id}. ${best.next.title.slice(0, 80)}"` : '';
  return `Newest plan: ${best.name} (${open} of ${best.rows.length} rows open${next}). Read it when the user says to go on; start it only through start-work.`;
}
