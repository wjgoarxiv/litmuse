// The README is also the npm page. Someone who opens it for the first time reads it from the top, so these rules hold
// its order, its promises and its links in both languages.
import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { ROOT } from './helpers.mjs';
import { parse } from '../lib/flags.mjs';

const read = (file) => readFileSync(join(ROOT, file), 'utf8');
const BLOB = 'https://github.com/wjgoarxiv/litmuse/blob/main/';
const PAGES = [
  {
    file: 'README.md',
    reference: 'docs/reference.md',
    order: ['cover-motion.webp', '<h1 align="center">LitMuse</h1>', 'an add-on for Muse Code', '```bash\nnpx @litfamily/litmuse@latest install\n```', '**Look first:**', '**Take it out:**', 'at the question "Approvals"', 'Quit Muse and start it again', '**After an update you are asked again:**', '**Before.**', '**With `lit`.**', 'docs/assets/readme/demo.webp', '\n## Quick start', '\n## What it is good at', '\n## It also does this', '\n## Limits', '\n## Check, update, remove', '\n## Learn more'],
    enterMeansNo: /Enter means \*\*No\*\*/,
    conditions: ["Muse's own permission questions can still appear", 'work only with approved hooks', 'The saved copy needs Git'],
    independent: /independent community project and is not\s+affiliated with or endorsed by Meta/,
    moved: ['### Install questions', '**What to type for what you want.**', '| Approvals | No |', '| Extensions | No |', '`lit now detail`'],
  },
  {
    file: 'README_ko-KR.md',
    reference: 'docs/reference_ko-KR.md',
    order: ['cover-motion.webp', '<h1 align="center">LitMuse</h1>', 'Muse Code에 붙이는 추가 기능', '```bash\nnpx @litfamily/litmuse@latest install\n```', '**먼저 살펴보기:**', '**다시 빼기:**', '**"Approvals"(실행 허용) 질문에서', 'Muse를 종료했다가 다시 시작합니다', '**업데이트한 뒤에는 다시 묻습니다.**', '**쓰기 전에는**', '**`lit`을 붙이면**', 'docs/assets/readme/demo-ko.webp', '\n## 빠른 시작', '\n## 이런 점이 좋습니다', '\n## 이런 일도 합니다', '\n## 알아 둘 한계', '\n## 점검, 업데이트, 제거', '\n## 더 알아보기'],
    enterMeansNo: /Enter는 \*\*아니요\*\*/,
    conditions: ['Muse가 원래 묻는 권한 질문은 그대로 나올 수 있고', '훅을 승인해야 동작합니다', 'Git이 필요합니다'],
    independent: /독립 커뮤니티 프로젝트이며 Meta와 제휴하거나 Meta의 보증을\s+받은 프로젝트가 아닙니다/,
    moved: ['### 설치 질문', '**하고 싶은 일마다 입력할 말.**', '| Approvals (실행 허용) | 아니요 |', '| Extensions | 아니요 |', '`lit now 자세히`'],
  },
];

const withoutFences = (text) => text.replace(/^```.*?^```/gmsu, '');

function anchors(file) {
  const seen = new Map();
  const found = new Set();
  for (const [, title] of withoutFences(read(file)).matchAll(/^#{1,6}\s+(.+?)\s*$/gmu)) {
    const slug = title.replace(/\[([^\]]*)\]\([^)]*\)/gu, '$1').toLowerCase().replace(/[^\p{L}\p{N}_\- ]/gu, '').replaceAll(' ', '-');
    const count = seen.get(slug) ?? 0;
    seen.set(slug, count + 1);
    found.add(count ? `${slug}-${count}` : slug);
  }
  return found;
}

for (const page of PAGES) {
  const text = read(page.file);

  test(`${page.file}: what it is, install, approvals, before and after, film, first words, strengths, limits, in this order`, () => {
    let at = -1;
    for (const part of page.order) {
      const next = text.indexOf(part, at + 1);
      assert.ok(next > at, `${JSON.stringify(part)} is missing or stands too early`);
      at = next;
    }
  });

  test(`${page.file}: the conditions of a promise stand on the page`, () => {
    assert.match(text, page.enterMeansNo, 'Enter at Approvals means No');
    for (const condition of page.conditions) assert.ok(text.includes(condition), condition);
    assert.match(text, page.independent, 'independent of Meta');
    // Muse does not tell a hook which Tern pane it runs in, so LitMuse has no list there to promise.
    assert.doesNotMatch(text, /\bTern\b/u);
  });

  test(`${page.file}: tables have at most two columns, so they fit a phone`, () => {
    const rules = text.match(/^\|(?:\s*:?-+:?\s*\|)+\s*$/gmu) ?? [];
    assert.ok(rules.length >= 3, 'the page has its tables');
    for (const rule of rules) assert.ok(rule.split('|').length - 2 <= 2, rule);
  });

  test(`${page.file}: the program takes every LitMuse command on the page`, () => {
    const lines = [...text.matchAll(/npx @litfamily\/litmuse@latest ([^`\n<]+)/gu)].map((m) => m[1].trim());
    assert.ok(lines.length >= 8, `${lines.length} commands found`);
    const program = read('bin/litmuse.mjs');
    for (const line of lines) {
      const { command, problem } = parse(line.split(/\s+/u));
      assert.equal(problem, null, line);
      assert.ok(program.includes(`case '${command}':`) || program.includes(`command === '${command}'`), `${command} is a verb of the program`);
    }
  });

  test(`${page.file} and ${page.reference}: every link into this repository leads somewhere`, () => {
    for (const file of [page.file, page.reference]) {
      const links = [...withoutFences(read(file)).matchAll(/(?:href|src|srcset)="([^"]+)"|\]\(([^)\s]+)\)/gu)].map((m) => m[1] ?? m[2]);
      assert.ok(links.length > 20, `${file}: links found`);
      for (const link of links) {
        const own = link.startsWith(BLOB);
        if (!own && /^[a-z]+:/u.test(link)) continue;
        const [path, anchor] = (own ? link.slice(BLOB.length) : link).split('#');
        const target = path ? normalize(own ? path : join(dirname(file), path)) : file;
        assert.ok(existsSync(join(ROOT, target)), `${file}: ${link}`);
        if (anchor && statSync(join(ROOT, target)).isFile()) assert.ok(anchors(target).has(decodeURIComponent(anchor)), `${file}: ${link}`);
      }
    }
  });

  test(`${page.reference}: holds the install questions and the word list that left the README`, () => {
    const reference = read(page.reference);
    for (const part of page.moved) assert.ok(reference.includes(part), part);
  });
}
