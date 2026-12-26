// "현재 상황은?", "내가 뭐하면 돼?", "What's next?": does the WHOLE prompt ask where this session stands or what the user
// has to do? It is a closed grammar, never a word search: every sentence must be used up by the pieces below, and at least
// one piece must be a question. One word left over ("현재 상황 표를 README에 넣어줘") makes it a task. The raw prompt is
// read on purpose, because a quote mark, a backtick or a host tag is left over too and keeps relayed text silent.
const LONGEST = 160;

// In each alternation the longer ending comes first: a sticky match takes the first one that fits.
const MUST_DO = String.raw`(?:하면 ?(?:돼|되|될|됩|됨)|해야 ?(?:돼|되|될|됩|됨|해|하|할|함|합))`;
const ENDS = String.raw`(?:는 ?거야|는 ?거니|는 ?건가요?|는가|는 ?지|니까|나요?|까요?|려나|니다|요|니|냐|닝|지|죠)?`;
const WHAT = '(?:은|는|이)?(?: ?(?:뭐야|뭐지|뭐니|뭐예요|뭔가요|무엇인가요|있어|있나요?|있지|없어|없나요?|없지))?';
const STATE = '(?:상황|현황|상태)';

// `asks` marks words that are also a statement or a command ("기다려", "지금은"): they count only with a question mark or
// a request to tell or show.
const QUESTIONS = [
  [`(?:현 ?)?(?:전체(?:적인)? ?)?(?:진행 ?중인 ?)?(?:(?:진행|작업|진척) ?)?${STATE}(?:은|는|이|을|를)?(?: ?(?:어때|어떤가요?|어떻게 ?(?:돼|되나요?|됐어)|뭐야))?`],
  ['(?:진행 ?(?:률|율|도)|진척도)(?:은|는|이|을|를)?(?: ?(?:어때|뭐야))?'],
  [`(?:어떤|무슨) ?${STATE}(?:이야|이지|이에요|인가요?|이니)?`],
  ['(?:지금|현재)(?:은|는)', 'asks'],
  ['어디까지 ?(?:진행 ?)?(?:됐|되었|왔)(?:어요?|나요?|니|지|습니까)', 'asks'],
  ['(?:작업|진행|실행) ?중(?:이야|인가요?|이에요|이니)?', 'asks'],
  ['얼마나 ?(?:더 ?)?(?:남았|걸려|걸릴까|걸리)(?:어요?|나요?|니|지|요|죠)?', 'asks'],
  ['언제 ?(?:쯤 ?)?(?:다 ?)?끝(?:날까|나)(?:나요|요|니)?', 'asks'],
  [`(?:뭐를?|머|뭘|무엇을|무얼) ?${MUST_DO}${ENDS}`],
  [`(?:해야 ?(?:할|하는|될|되는)|할) ?(?:것|거|게|일)${WHAT}`, 'asks'],
  [`남은 ?(?:작업|할 ?일|일|것|거|건|게|단계)${WHAT}`, 'asks'],
  [`기다리면 ?(?:돼|되|될|됩)${ENDS}|기다려야 ?(?:해|돼|하나|되나)요?|기다릴까요?|기다려`, 'asks'],

  ["(?:(?:how|what)(?:'s| is) |(?:show|give|tell|check) (?:me )?)?(?:the |our )?(?:(?:current|overall|latest) )?(?:progress status|status|progress)(?: (?:update|so far))?"],
  ["how(?:'s| is) it (?:going|looking|now)"],
  ['where (?:are we|do we stand)'],
  ['eta'],
  ['how (?:much|long) (?:longer|(?:more )?time (?:is )?left|more|is left)', 'asks'],
  ['when (?:will|does) (?:it|this) (?:be (?:done|finished)|finish|end)', 'asks'],
  ['what (?:(?:should|can|must) i|do i (?:need|have) to) do(?: next)?'],
  ["what(?:'s| is) (?:next|left|remaining)(?: to do)?"],
  ['(?:should|do) i (?:just )?(?:(?:need|have) to )?wait', 'asks'],
];
const TELL = '(?:좀 ?)?(?:알려|보여|말해|설명해) ?(?:줘요?|주세요|줄래요?|봐)|(?:inform|tell|show) me';
// Who, when, in which language and in which form: free anywhere, never a question.
const AROUND = [
  '(?:지금|현재|이제)(?:은|는)?|now', '(?:그 ?)?다음(?:에는|에|은|엔)?', '내가|나는|난|제가|저는|전', '아직도?|앞으로|그냥|그럼|그러면|혹시|좀|다시',
  TELL, '(?:요약해|정리해) ?(?:줘요?|주세요|줄래요?)',
  '(?:아주 ?|더 ?|좀 ?)?(?:(?:알기|이해하기|보기) ?쉽게|쉽게|간단히|간단하게|간략히|간략하게|짧게|자세히|자세하게|한눈에)',
  '(?:한국말|한국어|한글|영어|우리말)(?:로)?', '(?:in )?(?:ko-kr|en-us|korean|english)(?: ?(?:으로|로))?', 'eli5(?: ?(?:으로|로))?',
  '(?:in )?(?:an? )?ascii(?: ?(?:형태|형식|그림|도표|format|art|chart))?(?: ?(?:으로|로))?', '(?:표|그림|도표)로',
  '(?:with )?(?:progress|gauge) ?bar(?: ?(?:으로|로|expression))?', 'please|plz|briefly|simply',
];
const piece = (source, kind) => ({ re: new RegExp(`(?:${source})`, 'uy'), kind });
const PIECES = [...QUESTIONS.map(([source, asks]) => piece(source, asks ?? 'sure')), ...AROUND.map((source) => piece(source, 'around'))];
const TELLS = new RegExp(TELL, 'u');
const ascii = (c) => /[a-z0-9]/u.test(c ?? '');

// The pieces of one sentence, the longest at each place, or null when a word is left over.
function piecesOf(words) {
  const kinds = [];
  for (let at = 0; at < words.length;) {
    if (words[at] === ' ') { at += 1; continue; }
    let end = at;
    let kind = null;
    for (const p of PIECES) {
      p.re.lastIndex = at;
      const to = at + (p.re.exec(words)?.[0].trimEnd().length ?? 0);
      if (to > end && !(ascii(words[to - 1]) && ascii(words[to]))) { end = to; kind = p.kind; }
    }
    if (!kind) return null;
    kinds.push(kind);
    at = end;
  }
  return kinds;
}

const sentencesOf = (text) => [...text.toLowerCase().normalize('NFC').replaceAll('’', "'").replace(/[ \t]+/gu, ' ').matchAll(/([^?？!.,…~\r\n]+)([?？!.,…~\r\n ]*)/gu)]
  .map(([, words, end]) => ({ words: words.trim(), asked: /[?？]/u.test(end) })).filter((s) => s.words);

/** True when the whole prompt, typed without `lit`, asks where things stand or what the user has to do. */
export function isStatusQuestion(prompt) {
  if (typeof prompt !== 'string' || prompt.length > LONGEST) return false;
  let found = false;
  for (const { words, asked } of sentencesOf(prompt)) {
    const kinds = piecesOf(words);
    if (!kinds) return false;
    if (kinds.includes('asks') && !kinds.includes('sure') && !asked && !TELLS.test(words)) return false;
    found ||= kinds.some((k) => k !== 'around');
  }
  return found;
}

// The status words after `lit`. `/lit-now` and `/lit-adhd` are typed text in the hook, also when the TUI expands them for
// the model; `LitMuse route request:` is the first line of the expanded `/lit`.
const ROUTE = /^\s*(?:\/(?:litmuse:)?lit[\s:,.!?]+|lit[\s:,.!?]+|LitMuse route request:\s*)(?:now|adhd|rewind|status|지금|현황|어디까지(?: ?(?:진행 ?)?(?:했|됐|되었|왔|갔)(?:어요?|나요?|니|지|더라|습니까)?)?)(?:은|는)?(?![\w-])([^\n]*)\s*$/iu;
// The skill or command by its own name: whatever follows, it is this answer.
const NAMED = /^\s*[/$]?(?:litmuse:)?(?:lit-(?:now|adhd|rewind)|LIT-(?:NOW|ADHD|REWIND))(?=$|[\s:,!?]|\.(?![A-Za-z0-9_-]))([^\n]*)/u;
const DETAIL = /--detail(?![\w-])|자세(?:히|하게)|상세(?:히|하게)?|세션별(?:로)?|(?<![\w-])(?:(?:in|with) )?details?(?![\w-])|(?<![\w-])per[ -]session(?![\w-])/giu;
const OPTION = /(?<!\S)--(?:here|en|since \d{1,4}[dhm]|max \d{1,2}|lang (?:ko|en))(?!\S)/gu;

/**
 * `lit now` and its other names (`lit adhd`, `lit 어디까지`, `/lit-now`, ...), alone or with nothing after them but a status
 * question, a language, a form, a detail word or the card's own options. { detail, options } for one of them, else null.
 */
export function statusRoute(prompt) {
  const text = typeof prompt === 'string' && prompt.startsWith('LitMuse route request:') ? prompt.split('\n')[0] : prompt;
  if (typeof text !== 'string') return null;
  const named = NAMED.exec(text)?.[1];
  const tail = named ?? (text.length > LONGEST ? undefined : ROUTE.exec(text)?.[1]);
  if (tail === undefined) return null;
  const options = tail.match(OPTION) ?? [];
  const words = tail.replace(OPTION, ' ');
  const rest = words.replace(DETAIL, ' ');
  if (named === undefined && !sentencesOf(rest).every((s) => piecesOf(s.words) !== null)) return null;
  return { detail: rest !== words, options };
}
