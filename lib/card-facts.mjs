// What the framed card shows beyond the status record: the planned skills, the git branch, the tool that ran last
// and how full the context is. All of it is read from records that already exist (LitMuse's own stage record
// and ledger, Muse's session log and model catalog, .git/HEAD); anything missing stays null and is left out.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { loadStage, walkOnce } from './stage-card.mjs';
import { STACK_DROP_MS, readStack } from '../plugin/hooks/lib/workflow-stack.mjs';
import { contextNow, contextWindow, sessionLog, sessionMeta, tailLines, TAIL_BYTES, turnUsage } from '../plugin/hooks/lib/context-usage.mjs';
import { readAutoHandoff } from '../plugin/hooks/lib/auto-handoff.mjs';

const RAN_LATELY_MS = 15 * 60 * 1000;

// The last tool call that ended. The ledger is written after each call, so a call still running is not in it.
function lastTool(ledger, now) {
  const last = ledger.findLast((entry) => /^PostToolUse/.test(entry.event ?? '') && typeof entry.tool === 'string');
  const ms = last ? now - Date.parse(last.ts) : NaN;
  return ms <= RAN_LATELY_MS ? { name: last.tool, ms, ok: last.ok !== false } : null;
}

export function gitBranch(cwd) {
  try {
    const dir = walkOnce(`git\0${cwd}`, () => {
      for (let at = resolve(cwd); ; at = dirname(at)) {
        if (existsSync(join(at, '.git'))) return at;
        if (at === dirname(at)) return null;
      }
    });
    if (!dir) return null;
    const git = join(dir, '.git');
    const link = statSync(git).isFile() ? /^gitdir: (.+)$/m.exec(readFileSync(git, 'utf8'))?.[1].trim() : git;
    const head = readFileSync(join(isAbsolute(link) ? link : resolve(dir, link), 'HEAD'), 'utf8').slice(0, 300).trim();
    return /^ref: refs\/heads\/(.+)$/.exec(head)?.[1] ?? (/^[0-9a-f]{7,}$/i.test(head) ? head.slice(0, 7) : null);
  } catch {
    return null;
  }
}

export function cardFacts({ cwd = process.cwd(), card, env = process.env, now = Date.now() }) {
  const rec = loadStage({ cwd, session: card.session ?? undefined, env });
  const log = card.session ? sessionLog(card.session, env) : null;
  const logLines = log ? tailLines(log, TAIL_BYTES) : [];
  const meta = logLines.length ? sessionMeta(logLines) : { model: null, effort: null, lastPrompt: null };
  const id = String(card.session ?? '').replace(/[^A-Za-z0-9_-]/g, '_');
  const ledger = id ? tailLines(join(rec?.cwd ?? cwd, '.litmuse', 'ledger', `${id}.jsonl`), 16 * 1024) : [];
  const planned = Array.isArray(rec?.skills) ? rec.skills.map(String) : [];
  return {
    frames: card.session ? readStack(cwd, card.session).frames.filter((f) => f.stage && now - Date.parse(f.at) <= STACK_DROP_MS) : [],
    skills: card.active ? [...new Set([card.route, ...planned])] : [],
    tool: card.active ? lastTool(ledger, now) : null,
    ctx: logLines.length ? contextNow(logLines, env) : null,
    window: logLines.length ? contextWindow(env) : null,
    branch: gitBranch(cwd),
    model: meta.model ? { name: meta.model, effort: meta.effort } : null,
    lastPrompt: meta.lastPrompt,
    turn: logLines.length ? turnUsage(logLines) : null,
    handoff: readAutoHandoff({ cwd }, env),
  };
}
