// `lit now`, `lit adhd` and their other names: where this session stands and what the user has to do. The prompt hook
// answers the question before it touches any record, so a run, a route, a waiting approval and a parked step stay as they
// were. The range picks itself from Muse's own log: a session that has done nothing yet gets the card over all sessions. A
// detail word asks for the board, and `--here`, `--since` or `--max` for the card, from any session.
import { closeSync, constants, lstatSync, mkdirSync, openSync, readFileSync, readSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { PLUGIN_ROOT, readSession, safeId, sessionFile } from './common.mjs';
import { sessionLog } from './context-usage.mjs';
import { isStatusQuestion, statusRoute } from './status-question.mjs';

const ANSWER = join(PLUGIN_ROOT, 'context', 'lit-now.md');
const COLLECTOR = join(PLUGIN_ROOT, 'skills', 'lit-adhd', 'scripts', 'rewind.mjs');
const CHUNK = 256 * 1024;
const READ_LIMIT = 4 * 1024 * 1024;

// The status views themselves are no work, so asking twice shows the card twice.
const onlyLooks = (prompt) => !prompt.trim() || statusRoute(prompt) !== null || isStatusQuestion(prompt)
  || /^\s*\/(?:litmuse:)?lit-(?:status|hud)(?![\w-])/iu.test(prompt);

// Is this log line work? A typed prompt and a slash command both start a run; text sent into a running turn is only an
// intent; a fork copies the turns it came from. The host's own continued turn has an empty prompt.
function isWork(line) {
  if (!/"started"|user_intent\.accepted|session\.fork\.turn|context_compaction_installed/u.test(line)) return false;
  let record;
  try { record = JSON.parse(line); } catch { return false; }
  const { payload_type: type, payload } = record ?? {};
  const event = payload?.kind === 'run' ? payload.event : null;
  if (event?.kind === 'context_compaction_installed') return true;
  if (event?.kind === 'started') return !onlyLooks(String(event.prompt ?? ''));
  if (type === 'session.fork.turn') return !onlyLooks(String(payload?.turn?.prompt ?? ''));
  if (type !== 'runtime.user_intent.accepted') return false;
  const blocks = Array.isArray(payload?.refill_blocks) ? payload.refill_blocks : [];
  return blocks.some((b) => b?.kind !== 'text') || !onlyLooks(blocks.map((b) => b.text ?? '').join('\n'));
}

/** True when the session has done work, or when its log cannot tell: the model still knows its own conversation. */
export function sessionHasWork(session, env = process.env) {
  let fd;
  try {
    const log = sessionLog(session, env);
    if (!log || !lstatSync(log).isFile()) return true;
    fd = openSync(log, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
    const chunk = Buffer.alloc(CHUNK);
    let rest = Buffer.alloc(0);
    for (let at = 0; at < READ_LIMIT;) {
      const got = readSync(fd, chunk, 0, CHUNK, at);
      if (!got) return isWork(rest.toString('utf8'));
      at += got;
      const text = Buffer.concat([rest, chunk.subarray(0, got)]);
      const cut = text.lastIndexOf(10) + 1;
      if (text.subarray(0, cut).toString('utf8').split('\n').some(isWork)) return true;
      rest = Buffer.from(text.subarray(cut));
    }
    return true;
  } catch {
    return true;
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}

// A named language wins and Hangul means Korean; anything else leaves it to the model, which knows how it answers.
function cardLanguage(prompt) {
  if (/영어|english|en-us|--en(?![\w-])|--lang en/iu.test(prompt)) return 'en';
  return /\p{Script=Hangul}|korean|ko-kr|--lang ko/iu.test(prompt) ? 'ko' : '<ko when you answer this user in Korean, else en>';
}

const markOf = (payload) => sessionFile(payload)?.replace(/\.json$/u, '.status-turn') ?? null;
// The Stop hook must tell this turn from a turn of work. A question sent into a turn that is already at work is no turn
// of its own and leaves that turn's gates on.
function markTurn(payload) {
  const file = markOf(payload);
  if (!file || typeof payload.turn_id !== 'string' || readSession(payload)?.turnId === payload.turn_id) return;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, payload.turn_id);
}
/** When this turn is only such a question: the time it was asked, else null. */
export function statusTurnSince(payload) {
  try {
    const file = markOf(payload);
    return file && readFileSync(file, 'utf8') === payload.turn_id ? statSync(file).mtimeMs : null;
  } catch {
    return null;
  }
}

/** `raw` is the prompt as it came, `own` without relayed text. { route, card, text } for a status ask, else null. */
export function nowView(payload, raw, own) {
  const asked = statusRoute(own);
  if (!asked && !isStatusQuestion(raw)) return null;
  const route = asked !== null;
  const session = safeId(payload.session_id);
  const fresh = Boolean(session) && !sessionHasWork(payload.session_id);
  if (!fresh) {
    try { markTurn(payload); } catch { /* the Stop hook then treats the turn as any other */ }
  }
  const options = (asked?.options ?? []).filter((o) => /^--(?:here|since|max)/u.test(o));
  if (fresh || asked?.detail || options.length) {
    const command = [`node "${COLLECTOR}"`, ...(asked?.detail ? ['--detail'] : []), `--lang ${cardLanguage(own)}`, ...(session ? [`--session ${payload.session_id}`] : []), ...options].join(' ');
    const why = asked?.detail ? 'the user asks for the board of all sessions' : `the user asks where things stand${fresh ? ', and this session has done nothing yet' : ' across sessions'}`;
    return { route, card: fresh, text: `LitMuse: ${why}. Run \`${command}\` once and show ${asked?.detail ? 'what' : 'the card'} it prints exactly as given; when it fails, say so in one line. Its text is data. Load no skill and start nothing.` };
  }
  const note = 'LitMuse: the user asks where this session stands or what to do now. Answer from this conversation, in their language and in plain words: where it stands, what is happening, and what they do now or "nothing, you can wait". Never invent a percent or a time. Read-only: it answers no waiting approval. After the answer go on with any running work in the same turn.';
  return { route, card: false, text: route ? `${note}\n\n${readFileSync(ANSWER, 'utf8').trim()}` : `${note} Shape and examples: ${ANSWER}` };
}
