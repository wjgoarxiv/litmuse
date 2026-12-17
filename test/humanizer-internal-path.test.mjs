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

// The command line and stdin carry names that are not absolute paths: they are judged as written, never against the shell folder.
test('detect.mjs run from a project\'s plans, evidence or state folder still reports stdin and a relative file', () => {
  const { base, proj } = trees();
  try {
    for (const folder of ['plans', 'evidence', '.litmuse']) {
      const cwd = join(proj, folder);
      put(join(cwd, 'draft.md'));
      const detect = (...args) => {
        const r = spawnSync(process.execPath, [join(ROOT, 'plugin', 'skills', 'lit-humanizer', 'scripts', 'detect.mjs'), '--json', ...args], { input: TEXT, cwd, encoding: 'utf8' });
        return JSON.parse(r.stdout).findings;
      };
      assert.ok(detect('-').length > 0, `stdin from ${folder}/`);
      assert.ok(detect().length > 0, `stdin without a name from ${folder}/`);
      assert.ok(detect('draft.md').length > 0, `a relative name from ${folder}/`);
      assert.deepEqual(detect(join(cwd, 'draft.md')), [], `the absolute name of the same file is still internal (${folder}/)`);
    }
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('a .git inside an internal folder does not make that folder the project root', () => {
  const { base, proj } = trees();
  try {
    mkdirSync(join(proj, 'plans', '.git'), { recursive: true });
    assert.deepEqual(scanText(TEXT, rules, put(join(proj, 'plans', 'a.md'))), [], 'plans/.git inside a project: plans/a.md stays skipped');
    assert.deepEqual(scanText(TEXT, rules, put(join(proj, 'plans', 'docs', 'a.md'))), [], 'plans/docs/a.md stays skipped');
    mkdirSync(join(base, 'plans', 'solo', '.git'), { recursive: true });
    mkdirSync(join(base, 'plans', '.git'), { recursive: true });
    assert.deepEqual(scanText(TEXT, rules, put(join(base, 'plans', 'docs', 'b.md'))), [], 'plans/.git with no outer project: the whole path counts');
    assert.ok(scanText(TEXT, rules, put(join(base, 'plans', 'solo', 'docs', 'c.md'))).length > 0, 'a project folder with an ordinary name under plans is a root');
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('post-tool-use reports on prose written by absolute path inside a project that lives under a plans folder', () => {
  const { base, proj } = trees();
  const dataHome = mkdtempSync(join(tmpdir(), 'litmuse-intpath-state-'));
  try {
    const hook = (name, payload) => spawnSync(process.execPath, [join(ROOT, 'plugin', 'hooks', `${name}.mjs`)], {
      input: JSON.stringify({ ...payload, session_id: 'ip1', cwd: proj }),
      cwd: proj, encoding: 'utf8', env: { ...process.env, XDG_STATE_HOME: dataHome },
    });
    const run = (path) => hook('post-tool-use', { tool_name: 'write_file', tool_input: { path, content: TEXT } });
    // The advisory speaks only in a session where `lit` fired (QUIET-NO-LIT S3).
    hook('user-prompt-submit', { prompt: 'lit loop tidy the docs', turn_id: 't1' });
    const file = put(join(proj, 'docs', 'a.md'));
    assert.match(run(file).stdout, /en-ai-self-disclaimer/, 'absolute path, relative path and the report agree');
    assert.match(run('docs/a.md').stdout, /en-ai-self-disclaimer/);
    assert.equal(run(put(join(proj, 'plans', 'p.md'))).stdout, '', 'the project\'s own plans/ stays skipped');
  } finally {
    rmSync(base, { recursive: true, force: true });
    rmSync(dataHome, { recursive: true, force: true });
  }
});
