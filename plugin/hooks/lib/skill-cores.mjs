// The working core of each LitMuse skill a `lit` skill plan can name as a companion: the few steps that decide the
// outcome, sent with the plan so the model has them without a read_skill call. The full skill stays the source for depth;
// a core never replaces it. Factual wording on purpose: out-of-band text that shouts reads like an injection.
// test/skill-cores.test.mjs pins both byte limits.
import { FILE_TOOLS, SHELL_TOOLS } from './policy.mjs';

export const CORE_MAX_BYTES = 900;
export const CORES_MAX_BYTES = 2400;

export const SKILL_CORES = Object.freeze({
  debugging: [
    '1. Reproduce the failure with the smallest command that shows it, and keep that command.',
    '2. Name at least three causes that could explain it, each with the observation that would tell them apart.',
    '3. Read runtime values (a print, the test output, a debugger) rather than reasoning from the code alone; drop each cause an observation rules out.',
    '4. A cause is confirmed when changing it turns the failure on and off.',
    '5. Add a test that fails before the fix, make the smallest fix, then run the reproduction and the nearby tests again.',
    '6. Remove every print and temporary file the hunt added.',
  ].join('\n'),
  refactor: [
    '1. Before moving code, run the tests that cover it; add a characterization test where the current output is not pinned.',
    '2. Public names, signatures and outputs stay the same; a caller outside the change does not notice it.',
    '3. Move in small steps (extract, rename, inline) and run the same tests after each one.',
    '4. Done means the tests that passed before still pass and the diff changes structure only.',
  ].join('\n'),
  'review-work': [
    '1. Read the whole diff and the code around it before judging.',
    '2. Five lanes: goal (what was asked, nothing more), qa (does the real surface work), quality (correct, tested, packaged), security, and context (the callers, history and docs it should respect).',
    '3. Findings come first, most severe first, each with file:line, what goes wrong and when.',
    '4. A finding is real only when the failing input or state can be named; otherwise it is a question.',
    '5. Fixes come after the findings, and only when asked.',
  ].join('\n'),
  litresearch: [
    '1. Split the question into a few sub-questions and note which source answers each (code, official docs, papers, the web).',
    '2. Primary sources first: official docs, source code at a pinned version, the paper itself.',
    '3. Follow each strong lead one step back to its origin; a claim seen only in a summary stays unverified.',
    '4. Check the claims sources disagree on before using them.',
    '5. The answer leads with the recommendation, then the evidence, with a link or file:line for each material claim.',
  ].join('\n'),
  'structural-search': [
    '1. Search by syntax (an ast-grep pattern through bash) where a text search would also hit comments, strings or look-alikes.',
    '2. Start with one exact pattern, check a few hits by hand, then widen it.',
    '3. For a rewrite, preview the matches before applying, then run the tests.',
  ].join('\n'),
  'lit-humanizer': [
    '1. The writer\'s meaning, facts, numbers, names and stated uncertainty stay exactly as given.',
    '2. Template scaffolding goes: status labels, stacked disclaimers, chatbot closers, filler transitions.',
    '3. Say what a thing is before its caveat, and give each caveat once.',
    '4. Keep the writer\'s register and language, and read the result for rhythm.',
  ].join('\n'),
  'lit-crucible': [
    '1. Before planning, restate the goal, scope, non-goals and the evidence that would prove it done.',
    '2. Look for the risks a first plan misses: data loss, hidden coupling, compatibility, rollback, security.',
    '3. Name for each risk the check that would catch it (a test, a dry run, a backup).',
    '4. Keep only constraints backed by a file, a command or the user\'s words, and carry them into the plan.',
  ].join('\n'),
});

// review-work comes after the change, so the first-write reminder never asks about it; its core still rides along.
const AFTER_THE_CHANGE = new Set(['review-work']);

/** The plan's cored companions in plan order, and the ones the decision line asks about. */
export function coredCompanions(plan) {
  const cored = (plan?.entries ?? []).slice(1).filter((e) => !e.moved && Object.hasOwn(SKILL_CORES, e.id)).map((e) => e.id);
  return { cored, decide: cored.filter((id) => !AFTER_THE_CHANGE.has(id)) };
}

const useLine = (ids) => `\`Skills: ${ids.map((id) => `${id} use`).join(' | ')}\``;

/** The cores block sent after the skill plan, or null when no companion has a core. Within CORES_MAX_BYTES of cores. */
export function coresBlock(plan) {
  const { cored, decide } = coredCompanions(plan);
  if (!cored.length) return null;
  const lines = [];
  // Muse hands the Stop hook only the closing reply, so the line is kept there too.
  if (decide.length) lines.push(`Before the first file change, write one line ${useLine(decide)} (or \`<id> skip: <reason>\` for one that does not fit). \`use\` means following its core below. Reading and checks may come first. Keep the same line in your closing reply; the turn-end check reads that reply.`);
  let used = 0;
  for (const id of cored) {
    const block = `Core of ${id}:\n${SKILL_CORES[id]}`;
    const size = Buffer.byteLength(block);
    if (used + size > CORES_MAX_BYTES) break;
    lines.push(block);
    used += size;
  }
  return lines.join('\n');
}

// `Skills: debugging use | refactor skip: <reason>`, one entry per companion, with or without Markdown emphasis.
const DECISION_LINE = /^[ \t]*[`*_]{0,3}Skills:[`*_]{0,3}[ \t]*(.+)$/gmu;
const DECISION_ENTRY = /^[`*_]{0,3}(?:plugin:)?(?:litmuse:)?([a-z][a-z0-9-]{0,63})[`*_]{0,3}[ \t]+(use|skip)\b/u;

/**
 * Skill ids a reply settled with a `Skills:` line. `skip` settles any id; `use` means following the core in the plan
 * block, so it settles only an id in `cored` (the plan's `decide` list), and a coreless companion still needs read_skill.
 */
export function decidedSkills(text, cored = []) {
  const withCore = new Set(cored);
  const out = new Set();
  for (const line of String(text ?? '').matchAll(DECISION_LINE)) {
    for (const entry of line[1].split('|')) {
      const found = DECISION_ENTRY.exec(entry.trim());
      if (found && (found[2] === 'skip' || withCore.has(found[1]))) out.add(found[1]);
    }
  }
  return out;
}

// What counts as a file change. LitMuse's own notes under .litmuse/ (the ledger the activation asks for) do not.
const OWN_NOTES = /^(?:\.\/)?\.litmuse(?:\/|$)/u;
const EDITING_SHELL = /(?:^|[\s;&|(])(?:sed\s+-i|perl\s+-[a-z]*i|tee\b|mv\b|cp\b|rm\b|patch\b|git\s+(?:apply|checkout\s+--|restore)\b)|>{1,2}\s*[^\s&>]/u;

function fileTargets(input) {
  const out = ['path', 'file_path', 'target_path', 'file'].map((k) => input?.[k]).filter((v) => typeof v === 'string');
  for (const v of Object.values(input ?? {})) {
    if (typeof v !== 'string') continue;
    for (const m of v.matchAll(/^\*\*\* (?:Add File|Update File|Delete File|Move to):\s*(.+?)\s*$/gmu)) out.push(m[1]);
  }
  return out;
}

function shellText(tool, input) {
  if (tool === 'bash_input') return String(input?.input ?? input?.text ?? input?.chars ?? '');
  const command = input?.command ?? input?.cmd ?? input?.script;
  return Array.isArray(command) ? command.join(' ') : String(command ?? '');
}

/** True when a call may change files: a file tool aimed outside .litmuse/, or an editing shell command. */
export function writesFiles(tool, input) {
  if (FILE_TOOLS.has(tool)) {
    const targets = fileTargets(input);
    return !targets.length || targets.some((t) => !OWN_NOTES.test(t));
  }
  if (!SHELL_TOOLS.has(tool)) return false;
  // Quoted text is data: `grep "=>"` or `--format="%h -> %s"` writes nothing.
  const command = shellText(tool, input)
    .replace(/'[^']*'|"(?:\\.|[^"\\])*"/gu, "''")
    .replace(/[12]?>\s*\/dev\/null|2>&1/gu, ' ')
    .replace(/(?:>{1,2}|\btee\s+(?:-a\s+)?)\s*(?:\.\/)?\.litmuse\/\S*/gu, ' ');
  return EDITING_SHELL.test(command);
}

/**
 * The first-write reminder, read in PostToolUse: the first file change of a planned turn has run, and a companion the
 * decision line asks about has no read_skill yet. Once per plan; never in a start-work run (its own guard holds those
 * turns). Returns `{ text, state }` with the state to save, or null. A hook cannot read the reply mid-turn, so the text
 * allows for a line already written.
 */
export function firstWriteReminder(state, tool, input) {
  const plan = state?.skillPlan;
  if (!state || state.corrupt || !state.route || state.run?.status === 'active') return null;
  if (!plan || !Array.isArray(plan.decide) || !plan.decide.length || plan.heldAt || plan.writeReminded) return null;
  if (!writesFiles(tool, input)) return null;
  const loaded = new Set(Array.isArray(state.skillsLoaded) ? state.skillsLoaded : []);
  const accepts = new Map((plan.skills ?? []).map((s) => [s.id, s.accept ?? []]));
  const open = plan.decide.filter((id) => !(accepts.get(id) ?? []).some((a) => loaded.has(a)));
  if (!open.length) return null;
  const text = `LitMuse skill plan: this first file change went through, but ${open.join(', ')} ${open.length === 1 ? 'is' : 'are'} not decided yet unless your reply already says so. Before the next change, write one line ${useLine(open)} (or \`<id> skip: <reason>\`) and follow its core in the plan block; read_skill \`plugin:litmuse:<id>\` has the full skill when its part needs more.`;
  return { text, state: { ...state, skillPlan: { ...plan, writeReminded: true } } };
}
