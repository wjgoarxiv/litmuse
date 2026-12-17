// The orchestration ladder of a typed `lit` work prompt. Child agents pay off in a few shapes only: reading across many
// files (one read-only child keeps the main context small), separate units of work (one child each, its own worktree when
// it writes), many similar items (a workflow fan-out, asked first because it costs several times the tokens) and risky
// changes (one fresh reviewer before the end). Everything else stays single: coupled edits and small tasks lose time and
// money when split. The rung is read from the prompt words alone; test/orchestration-ladder.test.mjs holds every rung
// to recall >= 0.85 and near-miss false positives <= 0.10 on the dev half and the sealed held-out half.
export const RUNGS = Object.freeze(['single', 'explore', 'parallel', 'fan-out', 'review']);

// Work routes only: a review, research, plan or deliverable route has its own shape.
export const LADDER_ROUTES = Object.freeze(new Set(['lit-loop', 'litwork', 'debugging', 'refactor', 'structural-search']));

// "lit explain …", "what is …": an answer, not work.
const QUESTION = /^\s*lit\s+(?:what\s+(?:is|are|does)|explain|describe|why\b)|\bwhat\s+is\s+an?\b|설명해|뭐야|뭔지/iu;

// Security holes, migrations and data loss: a reviewer whatever else the prompt touches.
const STRONG_RISK = /\bmigrat\w*|\bsecurity\b|\bsecure\b|\binsecure\b|\bbypass\w*|\bvulnerab\w*|\binjection\b|\bcredential|\bencrypt\w*|\bwithout\s+losing\b|\bkeep\s+all\s+rows\b|\bdata\s+loss\b|마이그레이션|보안|우회|취약|암호화|데이터\s?손실/iu;
// Auth, password, token, login, payment and release work ("author" and "release the handle" are not): a reviewer only
// when the change is not a surface one.
const WEAK_RISK = /\bauth(?:n|z|entication|enticat\w*|ori[sz]ation|ori[sz]e[sd]?)?\b|\bpassword|\bexpir\w*\s+tokens?\b|\btoken\s+(?:check|comparison|expiry)|\breleases?\b(?!\s+(?:the|a|an|its|their|our|my|this|that|it|them)\b)|\bdeploy\w*|\blogin\b|\bsession\s+handling\b|인증|결제|배포/iu;

// A weak-risk word on a surface or text change (a release note, a login button, a typo on the password page) is no
// risky change: no reviewer for it. `색` inside 검색 or 색인 is no colour.
const SURFACE = /\b(?:notes?|docs?|documentation|readme|changelog|typos?|comments?|colou?rs?|buttons?|styles?|css|labels?|wording|icons?|rename)\b|오타|문서|주석|(?<![가-힣])색(?!인)|버튼|문구/iu;

// A year, or an HTTP status before pages or errors, is no count of items.
const COUNT = String.raw`(?!(?:19|20)\d\d\b)(?![45]\d\d\s+(?:pages?|errors?|responses?|status\w*|handlers?)\b)[1-9]\d{1,3}`;
const MANY = new RegExp(String.raw`\b(?:all\s+)?(?:${COUNT}|dozens\s+of|hundreds\s+of)\s+(?:\w+\s+){0,2}(?:files|pages|records|items|endpoints|tests|fixtures|modules|components)\b|\bdozens\s+of\b|\bhundreds\s+of\b|수십\s?개|수백\s?개`, 'iu');

const UNIT = String.raw`(?:packages?|services?|modules?|apps?|repos(?:itories)?|crates?|components|workspaces?)`;
// "when every app starts" or "where all imported modules reload" describes a bug, not units of work.
const NOT_CONDITION = String.raw`(?<!\b(?:when|whenever|where|if|while|after|before|once)\s+(?:\w+\s+){0,2})`;
const UNITS = new RegExp(String.raw`${NOT_CONDITION}\b(?:each|every|all)\s+(?:of\s+the\s+)?(?:\w+\s+){0,2}${UNIT}\b|\bin\s+parallel\b|\b(?:one|a)\s+(?:package|service|module)\s+at\s+a\s+time\b|\b[\w-]+,\s*[\w-]+,?\s+(?:and|&)\s+[\w-]+\s+${UNIT}\b|(?:각|모든)\s?(?:패키지|서비스|모듈)|병렬`, 'iu');

const REPO_WIDE = /\bfind\s+(?:all|every)\b|\blist\s+every\b|\bmap\s+(?:out\s+)?(?:how|which|where)\b|\btrace\s+how\b[^.?!]*\b(?:across|through)\b|\baudit\s+(?:the\s+)?(?:whole\s+)?(?:repo|repository|codebase|project)\b|\bacross\s+the\s+(?:repo|repository|codebase)\b|\bwhole\s+(?:repo|repository|codebase)\b|(?:코드베이스|저장소|레포)\s?전체/iu;

const CHANGE = /\b(?:fix|harden|migrate|encrypt|change|update|upgrade|split|rename|add|remove|delete|replace|rewrite|refactor|convert|implement)\b|고쳐|바꿔|수정|추가|삭제/iu;

/** The rung of one prompt: "single" unless a ladder signal fires. Precedence: review, fan-out, parallel, explore. */
export function routeRung(prompt) {
  if (typeof prompt !== 'string') return 'single';
  // A code span is material to work on, never a request.
  const text = prompt.replace(/`[^`]*`/gu, ' ');
  if (QUESTION.test(text)) return 'single';
  // Reading across the repo with no change asked is exploring, even when the subject is a risky one.
  const repoWide = REPO_WIDE.test(text);
  if (repoWide && !CHANGE.test(text)) return 'explore';
  if (STRONG_RISK.test(text) || (WEAK_RISK.test(text) && !SURFACE.test(text))) return 'review';
  if (MANY.test(text)) return 'fan-out';
  if (UNITS.test(text)) return 'parallel';
  return repoWide ? 'explore' : 'single';
}

const REQUEST = 'Typing `lit` is the user\'s request for this routing, subagents included.';
const LINES = {
  explore: `Route: explore. The task reads across many files. One read-only child does the reading (subagent_spawn with subagent_type \`litmuse/librarian-researcher\`) and returns a short list with file:line; the edits and the answer stay with you. ${REQUEST}`,
  parallel: `Route: parallel. The task names separate units. Shared pieces (a module the units all need) come first, done by you; then each independent unit goes to its own child (subagent_spawn, one per unit, worktree_isolation true when it writes files); then you merge each worktree with \`git -C <wt> diff | git apply --3way\` and run every unit's tests yourself. Units that edit the same files stay with you. ${REQUEST}`,
  'fan-out': `Route: fan-out. Many similar items. Ask the user once, in one line: \`Route: workflow, ~<n> agents, about <k>x the tokens of doing it alone. yes?\`, and call the workflow tool only on yes (at most 16 children at once); until then, and on no, work through the items yourself. ${REQUEST}`,
  review: `Route: review. The change is risky (data, security, auth or release). Before finishing, one fresh child reviewer (subagent_spawn with subagent_type \`litmuse/quality-reviewer\`, fork_context false) gets the task, the diff and the check commands, and reports only concrete failures with the input that shows them. Its brief sets a limit: about five minutes, the likeliest failures first, no exhaustive sweeps, then report what it has. Fix what it confirms, rerun the checks, then finish. ${REQUEST}`,
};

/** The Route line of a rung, or null for single. */
export const routeLine = (rung) => LINES[rung] ?? null;
