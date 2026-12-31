// Route table shared by the hooks (activation and session steering) and by the installer's
// enrollment checks. Every shipped skill appears in SKILL_ROUTES exactly once.

import { statusRoute } from './status-question.mjs';

export const SKILL_ROUTES = [
  { id: 'lit-loop', when: 'bare `lit`, or any multi-step task that needs criteria, tests and proof' },
  { id: 'litgoal', when: 'create, check or close a goal that must outlive this session' },
  { id: 'litwork', when: 'ship one change with proof: implement, fix, finish' },
  { id: 'lit-plan', when: 'plan before code; writes plans/<slug>.md only' },
  { id: 'lit-brainstorm', when: 'open ideation: diverge on options, then score a shortlist and hand off' },
  { id: 'ultra-brainstorm', when: 'wide ideation: hundreds of cheap idea agents, reducers and a judge, then you pick' },
  { id: 'deep-interview', when: 'the request is vague or broad and needs questions first' },
  { id: 'lit-crucible', when: 'pressure-test a brief for risks before planning' },
  { id: 'start-work', when: 'execute an approved plan row by row' },
  { id: 'lit-code', when: 'writing or changing code' },
  { id: 'debugging', when: 'a bug, failing test or unexpected behavior' },
  { id: 'refactor', when: 'restructure code while keeping behavior' },
  { id: 'lit-commit', when: 'commits, staging, rebase, blame, bisect, history questions' },
  { id: 'review-work', when: 'is this diff or branch correct, risky, safe to merge' },
  { id: 'visual-qa', when: 'check a built interface in a browser at several widths' },
  { id: 'comment-checker', when: 'audit code comments on a diff or files' },
  { id: 'lit-burnoff', when: 'strip AI-generated bloat across a scope of files' },
  { id: 'lit-burnoff-file', when: 'strip AI-generated residue from exactly one file' },
  { id: 'litresearch', when: 'research across sources, prior art, landscape questions' },
  { id: 'wikify', when: 'save or query findings in the task wiki under .litmuse/wiki' },
  { id: 'lit-comprehend', when: 'explain agent-written work to a person' },
  { id: 'lit-humanizer', when: 'polish Korean or English prose into the writer\'s voice' },
  { id: 'lit-handoff', when: 'before stopping or switching sessions' },
  { id: 'lit-hijack', when: 'port published know-how into your own skill, clean-room' },
  { id: 'lit-adhd', when: '`lit now`: where this session stands and what you do next; `detail` shows every session (read-only)' },
  { id: 'lit-init', when: 'orient in an unfamiliar repository; leaves AGENTS.md' },
  { id: 'frontend-ui-ux', when: 'build or restyle a user interface' },
  { id: 'readme-studio', when: 'write or refresh a README from repo facts' },
  { id: 'lit-docx', when: 'a Word document or DOCX/PDF to Markdown (needs Python)' },
  { id: 'lit-xlsx', when: 'an Excel workbook with live formulas (needs Python and LibreOffice)' },
  { id: 'lit-pptx', when: 'a slide deck (needs Python)' },
  { id: 'lit-scientific-visualization', when: 'a publication-ready figure from data' },
  { id: 'lit-diagram-drawer', when: 'an architecture, workflow or timeline diagram' },
  { id: 'lit-schematic', when: 'a P&ID, PFD, apparatus figure or isometric cutaway of real hardware' },
  { id: 'lit-typographic-motion', when: 'make a short film, kinetic type or lyric video, or a seamless README cover loop' },
  { id: 'autoresearch', when: 'a budgeted experiment loop against a metric' },
  { id: 'structural-search', when: 'find or rewrite code by syntax shape (ast-grep)' },
  { id: 'browser-drive', when: 'the answer only exists in a running web page' },
  { id: 'lit-team', when: 'coordinate two or more child agents behind one durable team packet' },
  { id: 'autoconference', when: 'a budgeted research conference: parallel researchers, review, synthesis' },
  { id: 'rules', when: 'which rules, AGENTS.md and skills Muse loads, and in what order' },
  { id: 'lsp', when: 'language diagnostics, definitions and references through checker CLIs' },
  { id: 'lsp-setup', when: 'set up and verify a language checker for this project' },
];

// The word after a leading `lit` picks a route; anything else falls back to lit-loop.
export const KEYWORD_ROUTES = {
  loop: 'lit-loop',
  plan: 'lit-plan',
  work: 'litwork',
  goal: 'litgoal',
  research: 'litresearch',
  review: 'review-work',
  start: 'start-work',
  handoff: 'lit-handoff',
  init: 'lit-init',
  'init-deep': 'lit-init',
  debug: 'debugging',
  interview: 'deep-interview',
  crucible: 'lit-crucible',
  commit: 'lit-commit',
  refactor: 'refactor',
  burnoff: 'lit-burnoff',
  'burnoff-file': 'lit-burnoff-file',
  brainstorm: 'lit-brainstorm',
  brainstorming: 'lit-brainstorm',
  ideation: 'lit-brainstorm',
  ideate: 'lit-brainstorm',
  idea: 'lit-brainstorm',
  ideas: 'lit-brainstorm',
  'ultra-brainstorm': 'ultra-brainstorm',
  ultra: 'ultra-brainstorm',
  team: 'lit-team',
  hijack: 'lit-hijack',
  hijacking: 'lit-hijack',
  '하이재킹': 'lit-hijack',
  '하이잭': 'lit-hijack',
  approve: 'start-work',
  deny: 'start-work',
  conference: 'autoconference',
  rules: 'rules',
  lsp: 'lsp',
  diagnostics: 'lsp',
  'lsp-setup': 'lsp-setup',
  motion: 'lit-typographic-motion',
  film: 'lit-typographic-motion',
  video: 'lit-typographic-motion',
  '영상': 'lit-typographic-motion',
  explain: 'lit-comprehend',
  humanize: 'lit-humanizer',
  korean: 'lit-humanizer',
  'korean-ai-slop-remover': 'lit-humanizer',
  '다듬어': 'lit-humanizer',
  '윤문': 'lit-humanizer',
};

const SKILL_IDS = new Set(SKILL_ROUTES.map((r) => r.id));

// `lit <task>` whose task asks to make a film goes to the motion skill: a film compound alone, or a bare video noun
// with a making verb. Editing or captioning footage, a video inside a page or deck, a thumbnail, a script, UI motion
// and video as a software feature stay where they were.
const FILM_COMPOUND = /모션\s?그래픽|타이포\s?모션|키네틱\s?타이포|가사\s?영상|오프닝\s?타이틀|타이틀\s?시퀀스|motion[- ]graphics?\b|kinetic[- ]typ(?:e|ography)\b|lyric video|title sequence|opening titles?\b|(?:motion|readme)[- ]cover|cover loop|커버\s?루프|모션\s?커버/i;
const VIDEO_NOUN = /영상|비디오|\bvideos?\b|\bclips?\b/i;
const MAKE_VERB = /만들|제작|뽑아|렌더|\b(?:make|create|produce|render|build|animate)\b/i;
const NOT_A_FILM = /자막|잘라|편집|썸네일|대본|요약|업로드|배경\s?영상|넣어|호버|안건|\b(?:trim|cut|captions?|subtitles?|embed|insert|thumbnail|script|summary|summari[sz]e|upload|background video|hover|motion tokens?|clip[- ]path|transcribe)\b/i;

export function motionIntent(task) {
  const text = String(task ?? '');
  if (NOT_A_FILM.test(text)) return false;
  return FILM_COMPOUND.test(text) || (VIDEO_NOUN.test(text) && MAKE_VERB.test(text));
}

// Hardware wording (P&ID, PFD, cutaway, isometric, apparatus, and the Korean plant-drawing
// words) routes a `lit` prompt to lit-schematic. Software-architecture wording keeps its
// existing route: the guard below screens those prompts out.
const SCHEMATIC_WORD = /P&ID|P&I\b|PFD|BFD|schematic|cutaway|isometric|apparatus|Piping and Instrumentation|모식|장치도|공정도|계장도|배관계장/i;
const NOT_A_SCHEMATIC = /codebase|auth flow|boxes and arrows|software|entity-relationship|org chart|timeline|swimlane|sequence diagram/i;
function schematicIntent(task) {
  const t = String(task ?? '');
  if (NOT_A_SCHEMATIC.test(t)) return false;
  return SCHEMATIC_WORD.test(t);
}

// A deck asked for by slide wording routes a `lit` prompt to lit-pptx: a slide noun with a making
// verb, or a slide count beside a slide noun ("덱 10장", "a 10-slide deck") with no verb at all.
// Code documentation and photo retouching ("사진 10장 보정") stay where they were.
const SLIDE_NOUN = /\b(?:slides?|slide\s?deck|deck|presentation|pptx?|powerpoint|keynote)\b|발표|슬라이드|피피티|파워포인트|(?<![가-힣])덱(?![가-힣])|(?<![가-힣])덱을|(?<![가-힣])덱으로/i;
const MAKE_DECK = /\b(?:make|making|made|create|creating|write|writing|draft|drafting|prepare|preparing|build|building|generate|generating|produce|producing)\b|만들|만드|작성|써\s?줘|써\s?주|써서|써봐|쓰고|정리해|정리하|준비|초안|뽑아|짜\s?줘|구성해|표현해|표현하/i;
const SLIDE_COUNT = /\d+\s?장|\b\d+[\s-]?slides?\b/i;
const NOT_A_DECK = /readme|changelog|contributing|api\s?(?:문서|docs?\b|reference)|docstrings?|jsdoc|주석|\bdocs\/|\b(?:bug|test|coverage|error|crash|lint|issue|incident)\s+reports?\b|사진\s?\d+\s?장\s?보정|보정해|보정하/i;
function deckIntent(task) {
  const t = String(task ?? '');
  if (NOT_A_DECK.test(t)) return false;
  // A presentation asked for as a video is a film, not a deck.
  if (motionIntent(t)) return false;
  return SLIDE_NOUN.test(t) && (MAKE_DECK.test(t) || SLIDE_COUNT.test(t));
}

// An English request to build, restyle or review a page or site plans the frontend skill: a making verb beside an
// interface noun, or a page-like deliverable that opens the request with no verb ("landing page for my bakery"). Words
// that code uses as often (token, table, input, form, grid, tab, card, component, interface) count only in a compound
// that names an interface; test/routes.test.mjs holds recall >= 0.85 and near-miss false positives <= 0.10.
const UI_NOUN = new RegExp([
  String.raw`\bpages?\b(?!\s+(?:size|count|number|index|cache|fault|table|token|param\w*|limit|offset|cursor)s?\b)`,
  String.raw`(?<!\bcall[\s-])\bsites?\b`,
  String.raw`(?<!\b(?:memory|struct|data|disk|file|folder|directory|repo)\s)\blayouts?\b`,
  String.raw`\b(?:websites?|landing(?:\s?pages?)?|homepages?|screens?|portfolios?|dashboards?|checkouts?|onboardings?|wizards?|modals?|tooltips?|popovers?|navbars?|footers?|heros?|carousels?|galleries?|buttons?|dropdowns?|accordions?|themes?|wireframes?|mockups?|uis?|ux|user\s+interfaces?|frontends?|front[-\s]?ends?|css|stylesheets?|responsive|accessibility|a11y|viewports?|design[-\s]?systems?|design\s+tokens?|styleguides?)\b`,
  String.raw`\b(?:react|vue|svelte|ui)\s+(?:\w+\s+)?components?\b|\b(?:sign-?up|sign-?in|log-?in|contact|web|html)\s+forms?\b`,
].join('|'), 'i');
const UI_VERB = /\b(?:build|building|create|creating|make|makes|making|design|designing|redesign|redesigning|restyle|restyling|revamp|revamping|polish|polishing|harden|hardening|audit|auditing|review|reviewing|fix|fixing|improve|improving|modernize|modernizing|responsive|add|adding|update|updating|change|changing|style|styling|tidy|rework|redo|refresh|tweak|implement)\b/i;
const UI_DELIVERABLE = /^\s*(?!(?:why|what|how|where|when|who|which|is|are|does|do|can|explain|describe)\b)(?:[\w-]+\s+){0,3}(?:landing(?:\s?page)?|website|homepage|dashboard|mockup|wireframe)\b(?=\s+(?:for|of|with)\b|\s*$)/i;
function uiBuildIntent(task) {
  const text = String(task ?? '');
  return (UI_VERB.test(text) && UI_NOUN.test(text)) || UI_DELIVERABLE.test(text);
}

// `lit new …` and `lit restart …` start over; `lit continue` and `lit resume` pick the work up where it stands.
const RESTART_WORDS = new Set(['new', 'restart']);
const CONTINUE_WORDS = new Set(['continue', 'resume']);
const SEPARATORS = /^[\s:,.!?]+/;
// A route word is a word of its own: a `.` that goes on into an ASCII letter, digit, `_` or `-` (`review.md`, `plan.md`)
// joins a file name, and a `_` or `/` joins a name or a path, so none of them picks a route. Any other `.` is a full stop
// (`review.`, `lit...`, `lit review.고쳐줘`), as it was.
const firstWord = (s) => (/^((?:[^\s:,.!?]|\.(?=[A-Za-z0-9_-]))+)/.exec(s)?.[1] ?? '').toLowerCase();
const WORD_END = String.raw`(?=$|[\s:,!?]|\.(?![A-Za-z0-9_-]))`;
// `lit` as the object of a Korean modifier that says it was applied or switched on ("lit 바른게 좋네", "lit 켠 쪽",
// "lit 적용한 버전") names the product in conversation; it is not the activation word (backlog 9.174). Only these
// modifiers count, so an ordinary request after `lit` ("lit 수정한거 확인해줘") keeps the route.
const PRODUCT_TALK = /^(?:바른|발린|켠|켜진|깐|깔린|입힌|붙인|적용한|적용된|설치한|설치된|넣은)\s?(?:게|거|것|건|쪽|버전)(?=$|[\s.,!?ㅋㅎ이가은는을를도])/u;

// Activation is case-sensitive on purpose: `lit` or `LIT` activates, a sentence-initial "Lit" stays prose.
// The result also says how the prompt re-enters: `bare` (no task text), `resume` (continue word) and `restart`.
export function detectRoute(prompt) {
  if (typeof prompt !== 'string') return null;
  // One matcher for every status word, before the word table: a task that only begins with one stays a task.
  if (statusRoute(prompt)) return { route: 'lit-adhd', keyword: 'now', bare: false, resume: false, restart: false, trailing: false };
  return detectLeading(prompt) ?? detectNamed(prompt) ?? detectTrailing(prompt);
}

// A standalone `lit` or `LIT` as the last word of the prompt ("Hello! lit") activates lit-loop with the earlier text as
// the task, as it does in the sibling products. A closing run word (`lit-loop`, `litwork`, `lit-hijack`) runs that route
// the same way, as it would at the start; one closing `.`, `!` or `?` may follow it. Only a word of its own counts: a `lit` inside a word (literal, split), after a path or URL
// character (lit-plan.md, /x/lit/y), in quotes, in a code span or fence, or followed by more text does not.
const TRAILING_LIT = /(?:^|\s)(lit|LIT|lit-loop|LIT-LOOP|litwork|LITWORK|lit-hijack|LIT-HIJACK)[.!?]?\s*$/;
const withoutLast = (text) => text.replace(/\S+\s*$/u, '');
// The closing activation word in lower case and the prompt with its code taken out, or null.
function closingWord(prompt) {
  const withoutFences = prompt.replace(/```[\s\S]*?```/g, ' ');
  if (withoutFences.includes('```')) return null;
  const text = withoutFences.replace(/`[^`\n]*`/g, ' ');
  const word = TRAILING_LIT.exec(text)?.[1]?.toLowerCase();
  return word ? { word, text } : null;
}
function detectTrailing(prompt) {
  const word = closingWord(prompt)?.word;
  if (!word) return null;
  const task = withoutLast(prompt);
  if (word === 'lit') return { route: 'lit-loop', keyword: null, bare: false, resume: false, restart: false, trailing: true, task };
  return { route: word, keyword: word, bare: false, resume: false, restart: false, trailing: true, task };
}

// A skill called by its name: `/lit-team …` or `/litmuse:lit-team …` at the start, or one such name anywhere in a prompt
// that closes with `lit`. `named` marks the hit; without the closing `lit` the prompt hook sends the banner alone. Several
// names, or a name in quotes or code, leave a closing `lit` on lit-loop, and a closing run word (`litwork`) runs its own
// route. `/start-work` has its own start above, and a plain `/rules` is Muse's own command.
const CALL_AT_START = /^\/(litmuse:)?([a-z-]+)(?=$|\s)/;
const CALLS = /(?:^|\s)\/(litmuse:)?([a-z-]+)(?=[,.!?;:)]*(?:\s|$))/g;
const QUOTED = /^[ \t]*>[^\n]*|"[^"\n]*"|“[^”\n]*”|‘[^’\n]*’|(?<=^|[\s(])'[^'\n]*'(?=$|[\s,.!?;:)])/gmu;
const calledSkill = ([, prefix, id]) => (SKILL_IDS.has(id) && id !== 'start-work' && (prefix || id !== 'rules') ? id : null);
function detectNamed(prompt) {
  const closing = closingWord(prompt);
  if (closing && closing.word !== 'lit') return null;
  const hit = (route, task) => ({ route, keyword: null, bare: false, resume: false, restart: false, trailing: Boolean(closing), named: true, task: closing ? withoutLast(task) : task });
  const text = prompt.trimStart();
  const first = CALL_AT_START.exec(text);
  if (first) return calledSkill(first) && hit(calledSkill(first), text.slice(first[0].length).trimStart());
  if (!closing) return null;
  const names = new Set([...closing.text.replace(QUOTED, ' ').matchAll(CALLS)].map(calledSkill).filter(Boolean));
  return names.size === 1 ? hit([...names][0], prompt) : null;
}

function detectLeading(prompt) {
  let text = prompt.trimStart();
  if (text.startsWith('```')) return null;
  // `/lit <route> <task>` arrives as typed in headless runs; the expanded /lit template starts with a marker line.
  // `/start-work [plans/<f>.md]` (Muse's skill slash) is the same start as `lit start`, so the run record names its plan.
  const startSlash = /^\/(?:litmuse:)?start-work(?=$|\s)/.exec(text);
  if (startSlash) text = `lit start ${text.slice(startSlash[0].length).trimStart()}`;
  // `review-plan [plan]` and `/review-plan [plan]` are `lit review plan [plan]`: review-work with plan review forced.
  const reviewPlan = /^\/?(?:litmuse:)?review-plan(?=$|\s)/.exec(text);
  if (reviewPlan) text = `lit review plan ${text.slice(reviewPlan[0].length).trimStart()}`;
  const slash = /^\/(?:litmuse:)?lit(?=$|\s)/.exec(text);
  const marker = slash ? null : /^LitMuse route request:/.exec(text);
  if (slash) text = `lit ${text.slice(slash[0].length).trimStart()}`;
  else if (marker) text = `lit ${text.slice(marker[0].length).split('\n')[0].trim()}`;
  const m = new RegExp(String.raw`^([A-Za-z][A-Za-z-]*)${WORD_END}`).exec(text);
  if (!m) return null;
  const token = m[1];
  const lower = token.toLowerCase();
  if (token !== lower && token !== token.toUpperCase()) return null;
  if (lower === 'lit') {
    if (PRODUCT_TALK.test(text.slice(token.length).trimStart())) return null;
    let rest = text.slice(token.length).replace(SEPARATORS, '');
    let word = firstWord(rest);
    const restart = RESTART_WORDS.has(word);
    if (restart) {
      rest = rest.slice(word.length).replace(SEPARATORS, '');
      word = firstWord(rest);
    }
    const resume = !restart && CONTINUE_WORDS.has(word);
    const bare = !restart && (word === '' || (resume && rest.slice(word.length).trim() === ''));
    // X18: `lit workflow <task>` / `lit ultracode <task>` is a lit-loop that proposes a multi-agent run and waits.
    if (!restart && (word === 'workflow' || word === 'ultracode')) {
      return { route: 'lit-loop', keyword: word, bare: rest.slice(word.length).trim() === '', resume: false, restart: false, task: rest.slice(word.length).replace(SEPARATORS, ''), workflow: true };
    }
    const route = KEYWORD_ROUTES[word];
    const task = route ? rest.slice(word.length).replace(SEPARATORS, '') : rest;
    // A deck, film, interface or schematic task with no workflow word runs lit-loop; the skill plan adds the
    // deliverable skills as companions (ROUTE_INTENTS below), so they join the loop instead of replacing it.
    if (route === 'review-work' && firstWord(task) === 'plan') {
      return { route, keyword: word, bare, resume, restart, task: task.slice(4).replace(SEPARATORS, ''), mode: 'plan' };
    }
    return { route: route ?? 'lit-loop', keyword: route ? word : null, bare, resume, restart, task };
  }
  if (lower === 'ultra-brainstorm') return { route: 'ultra-brainstorm', keyword: null, bare: false, resume: false, restart: false, task: text.slice(token.length).replace(SEPARATORS, '') };
  if (lower.startsWith('lit') && SKILL_IDS.has(lower)) return { route: lower, keyword: null, bare: false, resume: false, restart: false };
  return null;
}

// X16: the frontend skill's mode from the wording. Build is the default; audit only reads unless a fix is asked in the
// same prompt; polish keeps the layout, so wording that asks for a new layout or a rebuild is a build; a negated harden
// is not a harden. The mode words say nothing about the object, so a prompt with no interface noun has no mode.
const AUDIT_WORD = /\b(?:audit|auditing|review|reviewing|inspect|check)\b|점검|검토|감사/iu;
const FIX_WORD = /\b(?:fix|fixing|repair|change|update|apply|edit)\b|고쳐|수정/iu;
const POLISH_WORD = /\b(?:polish|polishing|tidy|refine|tweak)\b|다듬/iu;
const REBUILD_WORD = /\bnew\s+layout\b|\b(?:rebuild|redesign|restructure|from\s+scratch)\b|레이아웃을?\s*새로|새\s*레이아웃/iu;
const HARDEN_WORD = /\b(?:harden|hardening)\b|견고하게|방어/iu;
const NOT_HARDEN = /\b(?:don'?t|do\s+not|no\s+need\s+to|without|never)\s+(?:\w+\s+)?harden/iu;
export const asksFix = (text) => FIX_WORD.test(String(text ?? ''));
export function interfaceMode(task) {
  const text = String(task ?? '').replace(/```[\s\S]*?```|`[^`\n]*`/g, ' ').replace(/[-_]/g, ' ').toLowerCase();
  if (!UI_NOUN.test(text) && !UI_DELIVERABLE.test(text)) return null;
  if (AUDIT_WORD.test(text) && !FIX_WORD.test(text)) return 'audit';
  if (HARDEN_WORD.test(text) && !NOT_HARDEN.test(text)) return 'harden';
  if (POLISH_WORD.test(text) && !REBUILD_WORD.test(text)) return 'polish';
  return 'build';
}

// The route detectors, for the skill plan's companion list (skill-plan.mjs).
export const ROUTE_INTENTS = Object.freeze({ schematic: schematicIntent, deck: deckIntent, motion: motionIntent, ui: uiBuildIntent });
