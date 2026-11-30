import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { parseRules, scanNegationClusters, scanText } from '../plugin/skills/lit-humanizer/scripts/core.mjs';
import { ROOT } from './helpers.mjs';

// The detector skips the product's own internal files (plans, evidence, state folders, handoffs). It must judge a file by
// its path from the project root down, so a project that merely lives under a folder with such a name is still scanned.
const TEXT = 'As an AI language model, I cannot browse.\n';
const NEGATIONS = 'This is not a plan, rather than a report, and it is not a draft.\n';
const rules = parseRules(readFileSync(join(ROOT, 'plugin', 'skills', 'lit-humanizer', 'rules.json'), 'utf8'));

function put(file, text = TEXT) {
  mkdirSync(join(file, '..'), { recursive: true });
  writeFileSync(file, text);
  return file;
}

// <tmp>/plans/.litscratch/evidence/proj holds a .git folder; a second tree under <tmp>/plans has none.
function trees() {
  const base = mkdtempSync(join(tmpdir(), 'litmuse-intpath-'));
  const proj = join(base, 'plans', '.litscratch', 'evidence', 'proj');
  mkdirSync(join(proj, '.git'), { recursive: true });
  return { base, proj, loose: join(base, 'plans', 'loose') };
}

test('a project under plans/.litscratch/evidence is scanned for docs/, while its own plans/ and state folder stay skipped', () => {
  const { base, proj } = trees();
  try {
    const docs = put(join(proj, 'docs', 'a.md'));
    assert.ok(scanText(TEXT, rules, docs).length > 0, 'docs/ is scanned');
    assert.ok(scanNegationClusters(NEGATIONS, put(join(proj, 'docs', 'n.md'), NEGATIONS)).length > 0, 'negation clusters in docs/ are found');
    for (const inner of [['plans', 'p.md'], ['evidence', 'e.md'], ['.litmuse', 'handoff', 'latest.md'], ['HANDOFF.md'], ['ledgers', 'l.md']]) {
      const file = put(join(proj, ...inner));
      assert.deepEqual(scanText(TEXT, rules, file), [], inner.join('/'));
      assert.deepEqual(scanNegationClusters(NEGATIONS, file), [], inner.join('/'));
    }
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('a loose file with no .git above it is judged by its whole path, as before', () => {
  const { base, loose } = trees();
  try {
    assert.deepEqual(scanText(TEXT, rules, put(join(loose, 'docs', 'a.md'))), [], 'under a plans folder with no project: skipped');
    const plain = mkdtempSync(join(tmpdir(), 'litmuse-intpath-plain-'));
    try {
      assert.ok(scanText(TEXT, rules, put(join(plain, 'docs', 'a.md'))).length > 0, 'an ordinary folder is scanned');
      assert.deepEqual(scanText(TEXT, rules, 'plans/x.md'), [], 'a relative plans/ path is skipped');
      assert.ok(scanText(TEXT, rules, 'docs/x.md').length > 0, 'a relative docs/ path is scanned');
      assert.ok(scanText(TEXT, rules).length > 0, 'stdin is scanned');
    } finally {
      rmSync(plain, { recursive: true, force: true });
    }
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('post-tool-use reports on prose written by absolute path inside a project that lives under a plans folder', () => {
  const { base, proj } = trees();
  const dataHome = mkdtempSync(join(tmpdir(), 'litmuse-intpath-state-'));
  try {
    const run = (path) => spawnSync(process.execPath, [join(ROOT, 'plugin', 'hooks', 'post-tool-use.mjs')], {
      input: JSON.stringify({ tool_name: 'write_file', tool_input: { path, content: TEXT }, session_id: 'ip1', cwd: proj }),
      cwd: proj, encoding: 'utf8', env: { ...process.env, XDG_STATE_HOME: dataHome },
    });
    const file = put(join(proj, 'docs', 'a.md'));
    assert.match(run(file).stdout, /en-ai-self-disclaimer/, 'absolute path, relative path and the report agree');
    assert.match(run('docs/a.md').stdout, /en-ai-self-disclaimer/);
    assert.equal(run(put(join(proj, 'plans', 'p.md'))).stdout, '', 'the project\'s own plans/ stays skipped');
  } finally {
    rmSync(base, { recursive: true, force: true });
    rmSync(dataHome, { recursive: true, force: true });
  }
});
