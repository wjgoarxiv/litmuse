// The sentence reader behind test/always-on-preservation.test.mjs and its fixture. Markdown is read as units (a
// paragraph, a list item, a table row or a heading) cut into sentences; hook code is read as its string literals
// outside whole-line comments, cut at every `${…}`. Whitespace is folded, so a rewrap never counts as a change.
export const fold = (s) => s.replace(/\s+/g, ' ').trim();

const LITERAL = /'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g;
const CODE_LIKE = /=>|\breturn\b|\bconst\b|\bfunction\b|\bimport\b|\bif \(|\)\s*\{|\}\s*\)|\)\s*;|;\s*$/;

export function sentencesOf(path, text) {
  if (path.endsWith('.md')) {
    const units = [];
    let unit = '';
    for (const line of text.split('\n')) {
      if (!line.trim()) { units.push(unit); unit = ''; continue; }
      if (/^\s*(?:[-*] |\d+\. |\||#|```)/.test(line)) { units.push(unit); unit = line; continue; }
      unit += ` ${line}`;
    }
    units.push(unit);
    const out = units.map(fold).filter(Boolean)
      .flatMap((u) => u.split(/(?<=[.!?:])\s+(?=[A-Z`(*"'[])/u)).map(fold).filter((s) => s.length >= 12);
    return [...new Set(out)];
  }
  // Line by line, so a quote inside a regex or a trailing comment cannot shift the pairing past its own line.
  const lines = text.split('\n').filter((l) => !/^\s*(?:\/\/|\/\*|\*)/.test(l)).map((l) => l.replace(/\s\/\/\s.*$/, ''));
  const out = [];
  for (const m of lines.flatMap((l) => [...l.matchAll(LITERAL)])) {
    for (const piece of (m[1] ?? m[2] ?? m[3] ?? '').split(/\$\{[^}]*\}/)) {
      const s = fold(piece);
      if (s.length >= 24 && s.includes(' ') && /[a-z]{3}/.test(s) && !CODE_LIKE.test(s)) out.push(s);
    }
  }
  return [...new Set(out)];
}
