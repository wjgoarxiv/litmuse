// A LitMuse skill called by name (`/lit-team …`, `/litmuse:lit-team …`) lights the banner and the card with its own name.
// Without a closing `lit` only the banner is sent; with one, the named skill is the route and lit-loop is not.
import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { detectRoute, SKILL_ROUTES } from '../plugin/hooks/lib/routes.mjs';
import { readStage, stageFile } from '../plugin/hooks/lib/stage.mjs';
import { whyLines } from '../lib/why.mjs';

const HOOK = join(dirname(fileURLToPath(import.meta.url)), '..', 'plugin', 'hooks', 'user-prompt-submit.mjs');
const STATE_HOME = mkdtempSync(join(tmpdir(), 'litmuse-named-state-'));
const ENV = { ...process.env, XDG_STATE_HOME: STATE_HOME };
const workspace = () => realpathSync(mkdtempSync(join(tmpdir(), 'litmuse-named-')));
let turn = 0;

function prompt(ws, sid, text) {
  turn += 1;
  const r = spawnSync(process.execPath, [HOOK], {
    input: JSON.stringify({ prompt: text, session_id: sid, turn_id: `t${turn}`, cwd: ws }), cwd: ws, encoding: 'utf8', env: ENV,
  });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout ? JSON.parse(r.stdout).hookSpecificOutput.additionalContext : '';
}
const cardRoute = (ws, sid) => readStage(stageFile(ws, sid, ENV))?.route ?? null;
const onlyBanner = (word, route) => new RegExp(`^Your very first output[^\\n]*:\\n🔥 \\*\\*${word} · ${route}\\*\\* 🔥$`, 'u');
const loads = (ctx) => [...ctx.matchAll(/read_skill id `plugin:litmuse:([a-z-]+)`/g)].map((m) => m[1]);

// These two keep the handling they had; `/rules` alone is Muse's own command.
const OWN_WAY = new Set(['lit-adhd', 'start-work']);

test('every shipped skill called by name is its own route, with and without the plugin prefix', () => {
  for (const { id } of SKILL_ROUTES) {
    if (OWN_WAY.has(id)) continue;
    assert.equal(detectRoute(`/litmuse:${id} fix it`)?.route, id, id);
    if (id !== 'rules') assert.equal(detectRoute(`/${id} fix it`)?.route, id, id);
    assert.equal(detectRoute(`/litmuse:${id} fix it lit`)?.route, id, `${id} with a closing lit`);
  }
  assert.equal(detectRoute('/rules import'), null, 'Muse has its own /rules');
});

test('a call without lit sends the banner alone and saves the route for the card', () => {
  for (const [text, route] of [['/lit-team split the migration', 'lit-team'], ['/litmuse:review-work', 'review-work'], ['/lit-loop\nfix it', 'lit-loop'], ['/lit-docx a memo', 'lit-docx']]) {
    const ws = workspace();
    assert.match(prompt(ws, 'n1', text), onlyBanner('LIT IGNITED', route), text);
    assert.equal(cardRoute(ws, 'n1'), route, text);
  }
});

test('a second call of the live skill continues it, another one takes over, a plain prompt clears the card', () => {
  const ws = workspace();
  prompt(ws, 'n2', '/lit-team split the migration');
  assert.match(prompt(ws, 'n2', '/lit-team and the docs'), onlyBanner('LIT CONTINUES', 'lit-team'));
  assert.match(prompt(ws, 'n2', '/review-work this branch'), onlyBanner('LIT IGNITED', 'review-work'));
  assert.equal(cardRoute(ws, 'n2'), 'review-work');
  assert.equal(prompt(ws, 'n2', 'thanks'), '');
  assert.equal(cardRoute(ws, 'n2'), null);
});

test('with a closing lit the model gets the instructions of the named skill and of no other', () => {
  for (const text of ['/lit-team build a landing page lit', '/litmuse:lit-team fix the parser LIT.', 'fix the parser with /lit-team please lit', 'use /litmuse:lit-team, then report lit']) {
    const ws = workspace();
    const ctx = prompt(ws, 'n3', text);
    assert.match(ctx, /🔥 \*\*LIT IGNITED · lit-team\*\* 🔥/u, text);
    assert.deepEqual(loads(ctx), ['lit-team'], text);
    assert.doesNotMatch(ctx, /lit-loop|frontend-ui-ux/, text);
    assert.equal(cardRoute(ws, 'n3'), 'lit-team', text);
  }
});

test('a named skill with a closing lit takes over from a live route', () => {
  const ws = workspace();
  prompt(ws, 'n4', 'lit plan a cache layer');
  const ctx = prompt(ws, 'n4', 'now split it with /lit-team lit');
  assert.match(ctx, /LIT IGNITED · lit-team/);
  assert.equal(cardRoute(ws, 'n4'), 'lit-team');
});

test('a check of a plan by name sends the banner alone and leaves the route as it was', () => {
  const ws = workspace();
  mkdirSync(join(ws, 'plans'));
  writeFileSync(join(ws, 'plans', 'p.md'), '# Plan\n- [ ] 1. Wire the cache\n');
  const ctx = prompt(ws, 'n5', '/lit-crucible plans/p.md');
  assert.match(ctx, /^Your very first output[^\n]*:\n🔥 \*\*LIT IGNITED · lit-crucible[^\n]*\*\* 🔥$/u);
});

test('a name in mid-sentence, quotes or code, an unknown name and another plugin light nothing', () => {
  for (const text of [
    'please run /lit-team on this', 'what does /review-work do?', '"/lit-team fix it"', '`/lit-team` fix it', '```\n/lit-team fix it\n```',
    '/lit-teams fix it', '/lit-unknown fix it', '/other:lit-team fix it', '/lit-team/notes.md fix it', '/lit-plan.md', '/Lit-Team fix it', '/lit-status', '/lit-korean a.md',
  ]) {
    const ws = workspace();
    assert.equal(prompt(ws, 'n6', text), '', text);
    assert.equal(cardRoute(ws, 'n6'), null, text);
  }
});

test('a closing lit keeps lit-loop when the name is quoted, in code, a path, unknown, or one of several', () => {
  for (const text of [
    'explain "use /lit-team here" lit', "explain '/lit-team x' lit", 'explain `/lit-team` lit', '> use /lit-team here\nexplain that lit', 'explain this lit\n> /lit-team x\nplease lit', '```\n/lit-team\n```\nexplain it lit', 'see /lit-team/notes.md lit',
    'fix the /rules endpoint lit', '/other:lit-team fix it lit', 'compare /lit-team and /review-work lit', "don't touch the team, it's fine lit",
  ]) assert.equal(detectRoute(text)?.route, 'lit-loop', text);
  assert.equal(detectRoute("don't guess, use /lit-team, it's big lit")?.route, 'lit-team', 'an apostrophe opens no quote');
});

test('/lit, /start-work, /review-plan and a closing run word stay as they were', () => {
  assert.equal(detectRoute('/lit plan x lit')?.route, 'lit-plan');
  assert.deepEqual([detectRoute('/start-work plans/p.md')?.keyword, detectRoute('/litmuse:start-work plans/p.md lit')?.keyword], ['start', 'start']);
  assert.equal(detectRoute('later run /start-work lit')?.route, 'lit-loop');
  assert.equal(detectRoute('/review-plan plans/p.md')?.mode, 'plan');
  assert.equal(detectRoute('/lit-team fix it litwork')?.route, 'litwork');
  assert.equal(detectRoute('/lit-adhd')?.keyword, 'now');
});

test('litmuse why names the rule of a call by name', () => {
  assert.match(whyLines('/lit-team build a landing page').join('\n'), /route: lit-team\nrule: the skill is called by its name[^\n]*\nrunner-up: none\nskill plan: none/);
  assert.match(whyLines('/lit-team build a landing page lit').join('\n'), /route: lit-team\nrule: the skill is called by its name[^\n]*\nrunner-up: none/);
});
