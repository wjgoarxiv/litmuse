// Chooses what a `lit crucible` turn does, from the plans and the run on disk:
//   packet     nothing to judge, or the prompt carries a brief of its own
//   premortem  a plan that has no ticked row yet
//   mid-run    this session's run, or a plan that already has ticked rows
//   ask        more than one plan is open and the prompt does not say which
// Precedence: a plan path in the prompt, then the session's run, then the plan awaiting the user's yes, then the lone open plan.
// It only reads plan files.
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';

const MAX_PLAN_BYTES = 512 * 1024;
const PLAN_PATH = /(?<![\w./-])((?:\/?[\w.-]+\/)*plans\/[A-Za-z0-9_-][A-Za-z0-9._-]*\.md)(?![\w/-]|\.\w)/u;
const MAX_POINTING = 80;
const MAX_SCAN = 8000;
// Words that only point at the plan or the run, or ask about it. Whatever else is left in the prompt is a brief of its own.
const POINTING_EN = ['please', 'now', 'again', 'the', 'this', 'that', 'my', 'our', 'current', 'approved', 'active', 'running', 'on', 'for', 'of', 'at', 'so far', 'before we start',
  'plan', 'run', 'work', 'check', 'review', 'look', 'is', 'it', 'going', 'a', 'an', 'any', 'are', 'was', 'how', 'what', 'does', 'do', 'go', 'good', 'ok', 'okay', 'fine', 'ready',
  'sound', 'safe', 'still', 'right', 'looks', 'judge', 'inspect', 'verify', 'risks?', 'problems?', 'issues?', 'holes?', 'weakness(?:es)?', 'with', 'in', 'to', 'about', 'and', 'or', 'me',
  'can', 'could', 'you', 'its', 'continue', 'track', 'status', 'progress', 'there', 'wrong', 'will', 'might', 'fail', 'before', 'start', 'starting'];
const POINTING_KO = ['프리\\s?모템', '사전\\s?부검', '중간\\s?점검', '현재', '지금', '이번', '이대로', '계획', '플랜', '작업', '진행', '점검', '확인', '검토', '리뷰', '상황', '상태', '괜찮(?:아|은지|을까|나)?',
  '어때', '어떤지', '어떻게', '잘', '되고', '있(?:어|는지|나)?', '위험', '리스크', '문제점', '문제', '허점', '없(?:어|는지|나)?', '봐(?:줘)?', '알려줘', '찾아줘', '맞(?:아|는지)?', '계속',
  '시작', '해도', '해줘', '해주세요', '돼', '될까', '한번', '다시', '실행', '좀'];
const POINTING = new RegExp(`\\$?\\/?(?:litmuse:)?lit-crucible\\b|\\bcrucible\\b|\\blit\\b|\\bpre-?mortem\\b|\\bmid-?run\\b|\\bcheck-?in\\b|\\b(?:${POINTING_EN.join('|')})\\b|(?<![가-힣])(?:(?:${POINTING_KO.join('|')})+(?:에서|[이가을를은는에서중도])?|에서|[이가을를은는에서중도])요?(?![가-힣])`, 'giu');
// What may stay around a path or a pointing word without being a brief: spacing, marks and the brackets people wrap a path in.
const NOISE = /[\s.!?…,:;~\-`'"“”‘’<>()[\]{}*@|/\\]+/gu;
const ROW = /^- \[([ xX])\] (?:\d+|F\d+)\. /gmu;

const pointsAtPlan = (task) => {
  const text = String(task ?? '');
  return text.length <= MAX_POINTING && text.replace(POINTING, ' ').replace(NOISE, '') === '';
};

// Reads one plan: `path` is tried from each folder in `bases` and must land inside `root`, the project.
const readPlan = (root, path, bases = [root]) => {
  for (const base of bases) {
    try {
      const top = realpathSync(root);
      const file = realpathSync(resolve(base, path));
      const inside = relative(top, file);
      if (inside.startsWith('..') || isAbsolute(inside)) continue;
      const stat = statSync(file);
      if (!stat.isFile() || stat.size > MAX_PLAN_BYTES) continue;
      const marks = [...readFileSync(file, 'utf8').matchAll(ROW)].map((m) => m[1]);
      const ticked = marks.filter((mark) => mark !== ' ').length;
      return { plan: inside.replaceAll('\\', '/'), mtimeMs: stat.mtimeMs, ticked, open: marks.length - ticked };
    } catch { /* not here: try the next folder */ }
  }
  return null;
};

const verdictMode = (found, running = false) => ({ mode: running || found.ticked > 0 ? 'mid-run' : 'premortem', running, ...found });

/**
 * `task` is the prompt after the route word; `cwd` the folder the prompt came from and `root` the project; `runPlan` this
 * session's active run plan and `asked` the plan waiting for the user's yes, both as `plans/<name>.md`; `openPlans(root)`
 * lists the plans with an open row, the list start-work works from, so a short hand-written checklist counts.
 */
export function crucibleMode({ task, cwd, root = cwd, runPlan = null, asked = null, openPlans }) {
  const text = String(task ?? '');
  const named = PLAN_PATH.exec(text.slice(0, MAX_SCAN))?.[1];
  if (named) {
    const found = readPlan(root, named, [...new Set([cwd, root])]);
    if (found && found.ticked + found.open > 0) return verdictMode(found, runPlan !== null && found.plan === runPlan);
    // A path that names nothing readable is said so; another plan never stands in for it.
    return pointsAtPlan(text.replace(named, ' ')) ? { mode: 'missing', plan: named } : { mode: 'packet' };
  }
  if (!pointsAtPlan(text)) return { mode: 'packet' };
  const running = runPlan ? readPlan(root, runPlan) : null;
  if (running) return verdictMode(running, true);
  const waiting = asked?.plan ? readPlan(root, asked.plan) : null;
  if (waiting && waiting.open > 0) return verdictMode(waiting);
  const open = openPlans(root).map((path) => readPlan(root, path)).filter((found) => found && found.open > 0).sort((a, b) => b.mtimeMs - a.mtimeMs);
  if (open.length === 0) return { mode: 'packet' };
  if (open.length === 1) return verdictMode(open[0]);
  const shown = open.slice(0, 3);
  return { mode: 'ask', plans: shown.map((one) => one.plan), more: open.length - shown.length };
}

/** What the banner calls the mode, or null for the packet. */
export const crucibleLabel = (found) => ({ premortem: 'plan premortem', 'mid-run': 'mid-run check', ask: 'which plan', missing: 'plan not found' })[found?.mode] ?? null;

/** The context line that carries the mode into the turn, or null for the packet. `ref` is the installed reference file. */
export function crucibleNote(found, ref) {
  if (found?.mode === 'premortem') {
    return `Crucible mode: plan premortem of ${found.plan} (no row is ticked). Read ${ref} first and answer in the format it gives. Until the answer is given, judge the plan only: write no plan file, start no run and no work; this is no lit-plan turn. If an approval question for this plan is still open, say at the end that \`yes\` starts the plan as it is now and that any edit you suggest needs its own answer.`;
  }
  if (found?.mode === 'mid-run') {
    return `Crucible mode: mid-run check of ${found.plan} (${found.running ? 'the run of this session' : 'some rows are ticked'}). Read ${ref} first. Answer with exactly one of CONTINUE, FIX or STOP, judged by a fresh read-only litmuse/lit-verifier agent that gets paths and raw git output, never your own summary; with no agent available, judge it yourself and say so. Until the verdict is given, change nothing; the check writes no new plan and ends no run. After CONTINUE, or a FIX you may apply, in this session's own run, carry on with the open row in the same turn.`;
  }
  if (found?.mode === 'missing') {
    return `Crucible mode: the plan the prompt names, ${found.plan}, was not found in this project or has no task rows. Say so in one line and ask for the right path; judge no other plan and write no plan file.`;
  }
  if (found?.mode === 'ask') {
    return `Crucible mode: several plans are open (${found.plans.join(', ')}${found.more ? ` and ${found.more} more` : ''}) and the prompt names none. Ask which one in one question and stop; \`lit crucible plans/<name>.md\` names it.`;
  }
  return null;
}
