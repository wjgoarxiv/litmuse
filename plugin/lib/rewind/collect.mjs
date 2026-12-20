// The lit-adhd record collector behind `litmuse rewind`. It reads what is on disk for every
// worktree of this repo (Muse transcripts, the litgoal records, plan rows, handoff headings, git
// log, workflow stacks and the session's stage record, and herdr when HERDR_ENV=1) and returns one
// redacted, capped JSON brief. A source that is not there reads `unknown`; nothing is inferred.
// It writes one file only: this session's next-step record for `go`.
import { execFileSync } from 'node:child_process';
import { closeSync, constants, fstatSync, lstatSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, renameSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';

import { parsePlanTaskRows } from '../plan-task-rows.mjs';
import { rowNote, sessionPath } from '../../hooks/lib/common.mjs';
import { PULSE_UNKNOWN, aggregateProgress, clipToWidth, displayWidth, progressOf } from './gauge.mjs';
import { buildBoard } from './board.mjs';
import { buildJourney, colourDepthOf, droppedStatusOf, parseHandoffJourney, parseNorthStar, renderJourney, renderJourneyMarkdown, summaryKoOf } from './journey.mjs';
import { nextCursor, renderVerdict } from './verdict.mjs';
import { chooseNextStep, writeNextStep } from './next-step.mjs';
import { makeRedactor } from './redact.mjs';
import { findTranscripts, makeBudget, readTranscriptLines, sessionRecord } from './transcripts.mjs';
import { rainbowLine } from './rainbow.mjs';
import { projectKey, resolveProjectStateRoot } from '../../hooks/lib/workflow-stack.mjs';
import { readLiveness } from '../../hooks/lib/stage.mjs';

const SMALL_FILE_BYTES = 1024 * 1024;
const HERDR_TIMEOUT_MS = 2000;
const GIT_TIMEOUT_MS = 5000;
const DEFAULT_SINCE = '7d';
const DEFAULT_MAX = 12;
const NAME_MAX = 90;
const PLAN_LIMIT = 8;

/** `7d`, `12h`, `30m` in milliseconds, or null. */
export const parseSince = (text) => {
  const match = /^(\d{1,4})([dhm])$/u.exec(String(text ?? ''));
  if (!match) return null;
  return Number(match[1]) * { d: 86_400_000, h: 3_600_000, m: 60_000 }[match[2]];
};

const readSmallFile = (path, budget) => {
  let fd;
  try {
    if (!lstatSync(path).isFile()) return null;
    fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
    const { size } = fstatSync(fd);
    const length = Math.min(size, SMALL_FILE_BYTES, budget.limit - budget.used);
    if (length < size) budget.exhausted = budget.exhausted || length < Math.min(size, SMALL_FILE_BYTES);
    const buffer = Buffer.alloc(Math.max(0, length));
    const read = length > 0 ? readSync(fd, buffer, 0, length, 0) : 0;
    budget.used += read;
    return buffer.subarray(0, read).toString('utf8');
  } catch {
    return null;
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
};
const readJson = (path, budget) => {
  const text = readSmallFile(path, budget);
  if (text === null) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};
const entries = (directory) => {
  try {
    return readdirSync(directory, { withFileTypes: true });
  } catch {
    return null;
  }
};

const defaultExec = (file, args, options) => execFileSync(file, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], ...options });

const worktreesOf = (cwd, exec) => {
  try {
    const out = exec('git', ['worktree', 'list', '--porcelain'], { cwd, timeout: GIT_TIMEOUT_MS });
    const paths = out.split('\n').filter((line) => line.startsWith('worktree ')).map((line) => line.slice(9).trim()).filter(Boolean);
    return paths.length ? paths : null;
  } catch {
    return null;
  }
};

// A plan scaffold nobody filled in: a row that is still a `<placeholder>`, or every row the same.
// A `<version>` inside inline code is the plan's own text, not a placeholder.
const isTemplate = (rows) => rows.some((row) => /<[^<>]{1,40}>/u.test(row.text.replace(/`[^`]*`/gu, ''))) || (rows.length > 1 && new Set(rows.map((row) => row.text.trim())).size === 1);
const mtimeOf = (path) => {
  try {
    return lstatSync(path).mtimeMs;
  } catch {
    return null;
  }
};

// Every plan with real rows, finished ones included (a finished plan is done work, not a missing
// one). A plan the read budget can no longer cover whole is counted in `skipped`, never half-read.
const plansIn = (root, budget, redact, local, skipped) => {
  const list = entries(join(root, 'plans'));
  if (!list) return null;
  return list.filter((entry) => entry.isFile() && entry.name.endsWith('.md')).sort((a, b) => a.name.localeCompare(b.name)).flatMap((entry) => {
    const path = join(root, 'plans', entry.name);
    let size = 0;
    try {
      size = lstatSync(path).size;
    } catch {
      return [];
    }
    if (budget.limit - budget.used < Math.min(size, SMALL_FILE_BYTES)) {
      budget.exhausted = true;
      skipped.count += 1;
      return [];
    }
    const text = readSmallFile(path, budget);
    if (text === null) return [];
    const rows = parsePlanTaskRows(text);
    if (!rows.length || isTemplate(rows)) return [];
    const open = rows.filter((row) => !row.checked);
    const done = rows.length - open.length;
    const heading = /^# +(.+?)\s*#*\s*$/mu.exec(text)?.[1];
    // Only rows marked `IMPOSSIBLE:` left open: nothing the user can answer moves this plan.
    const impossible = open.map((row) => impossibleNoteOf(text, rows, row));
    const impossibleOnly = open.length > 0 && impossible.every(Boolean);
    const summaryKo = summaryKoOf(text);
    // A plan whose `Status:` line says it was dropped is history, not open work.
    const dropped = droppedStatusOf(text);
    const northStar = parseNorthStar(text, rows);
    return [{
      worktree: redact(root),
      plan: `plans/${entry.name}`,
      title: heading ? clipToWidth(redact(heading), 60) : null,
      local,
      changedMs: mtimeOf(path),
      rows: rows.map((row) => ({ checked: row.checked, title: clipToWidth(redact(row.text), NAME_MAX) })),
      current: open.length ? clipToWidth(redact(open[0].text), NAME_MAX) : null,
      progress: progressOf(done, rows.length, open.map((row) => clipToWidth(redact(row.text), NAME_MAX))),
      summaryKo: summaryKo ? clipToWidth(redact(summaryKo), NAME_MAX) : null,
      ...(dropped ? { dropped } : {}),
      ...(impossibleOnly ? { impossibleOnly, impossible: clipToWidth(redact(impossible[0]), NAME_MAX) } : {}),
      ...(northStar ? { northStar: redactNorthStar(northStar, redact) } : {}),
    }];
  });
};

// The `IMPOSSIBLE:` reason under an open plan row (the lines between it and the next row or heading), else null.
const impossibleNoteOf = (text, rows, row) => {
  const lines = text.split(/\r?\n/u);
  const next = rows.find((item) => item.index > row.index)?.index ?? lines.length;
  for (let index = row.index + 1; index < next && !/^#{1,6}\s/u.test(lines[index]); index += 1) {
    const note = rowNote(lines[index]);
    if (note?.kind === 'IMPOSSIBLE') return note.reason;
  }
  return null;
};

const redactNorthStar = (star, redact) => ({
  heading: clipToWidth(redact(star.heading), NAME_MAX),
  measures: star.measures.map((measure) => ({ ...measure, name: clipToWidth(redact(measure.name), 40), bar: clipToWidth(redact(measure.bar), 40) })),
  notes: star.notes.map((note) => ({ ...note, text: clipToWidth(redact(note.text), 60) })),
});

const goalsOf = (root, budget, redact) => {
  const dir = join(root, '.litmuse', 'goals');
  const list = entries(dir);
  if (!list) return null;
  return list.filter((entry) => entry.isFile() && entry.name.endsWith('.json')).sort((a, b) => a.name.localeCompare(b.name)).flatMap((entry) => {
    const goal = readJson(join(dir, entry.name), budget);
    if (!goal || !Array.isArray(goal.criteria)) return [];
    const passed = goal.criteria.filter((criterion) => criterion?.status === 'pass');
    const remaining = goal.criteria.filter((criterion) => criterion?.status !== 'pass').map((criterion) => clipToWidth(redact(String(criterion?.text ?? criterion?.id ?? 'unknown')), NAME_MAX));
    return [{
      worktree: redact(root),
      file: entry.name,
      changedMs: mtimeOf(join(dir, entry.name)),
      status: typeof goal.status === 'string' ? goal.status : 'unknown',
      objective: clipToWidth(redact(String(goal.objective ?? 'unknown').split('\n')[0]), 120),
      progress: progressOf(passed.length, goal.criteria.length, remaining),
    }];
  });
};

// An item someone already marked finished: a check mark, a ticked box, struck-through text, or the
// words DONE / SHIPPED in capitals (a lowercase "done" inside a sentence is not a marker).
const FINISHED_ITEM = /✅|✓|✔|^\[[xX]\]|~~.+~~|\bDONE\b|\bSHIPPED\b/u;

// The first open item under a `## Next` or `## Next Steps` heading, list marker and open box
// removed, or null. Finished items are skipped, so the brief never offers a step already done.
const nextItemOf = (text) => {
  const lines = text.split('\n');
  const at = lines.findIndex((line) => /^#{1,3} Next(?: Steps)?\s*$/iu.test(line.trim()));
  if (at < 0) return null;
  for (const line of lines.slice(at + 1)) {
    if (/^#{1,6} /u.test(line)) return null;
    const item = line.replace(/^\s*(?:[-*+]|\d+[.)])\s+/u, '').trim();
    if (!item || FINISHED_ITEM.test(item)) continue;
    return item.replace(/^\[ \]\s*/u, '');
  }
  return null;
};

// Handoff headings from the first 40 lines; for this worktree's own files only, the Next item too.
// `dedicated` marks `.litmuse/handoff/latest.md`, the file this package writes itself.
const handoffsOf = (root, budget, redact, local) => {
  const files = (entries(root) ?? [])
    .filter((entry) => entry.isFile() && /^HANDOFF.*\.md$/u.test(entry.name))
    .map((entry) => join(root, entry.name));
  const latest = join(root, '.litmuse', 'handoff', 'latest.md');
  if (existsSync(latest)) files.push(latest);
  return files.map((path) => {
    const text = readSmallFile(path, budget) ?? '';
    const headings = text.split('\n').slice(0, 40).filter((line) => /^#{1,3} /u.test(line)).map((line) => clipToWidth(redact(line), 100));
    const next = local ? nextItemOf(text) : null;
    return { worktree: redact(root), file: basename(path), headings, local, dedicated: path === latest, changedMs: mtimeOf(path), next: next ? clipToWidth(redact(next), 100) : null };
  });
};

const commitsOf = (root, sinceMs, now, exec, redact) => {
  try {
    const since = new Date(now - sinceMs).toISOString();
    const branch = exec('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: root, timeout: GIT_TIMEOUT_MS }).trim();
    const out = exec('git', ['log', `--since=${since}`, '--max-count=20', '--format=%H%x09%cI%x09%s'], { cwd: root, timeout: GIT_TIMEOUT_MS });
    return out.split('\n').filter(Boolean).map((line) => {
      const [hash, at, ...subject] = line.split('\t');
      return { worktree: redact(root), branch: redact(branch), hash: hash.slice(0, 7), at, atMs: Date.parse(at), subject: clipToWidth(redact(subject.join('\t')), 100) };
    });
  } catch {
    return null;
  }
};

// Work not yet saved anywhere else: changed files (`git status --porcelain`, without taking the index
// lock) and commits ahead of the upstream. Either reads null when git cannot answer; nothing is guessed.
const PORCELAIN_ROW = /^[ MADRCUT?!]{2} \S/u;
const worktreeStateOf = (root, exec, redact) => {
  const run = (args) => {
    try {
      return exec('git', args, { cwd: root, timeout: GIT_TIMEOUT_MS });
    } catch {
      return null;
    }
  };
  const status = run(['--no-optional-locks', 'status', '--porcelain']);
  const ahead = run(['rev-list', '--count', '@{upstream}..HEAD']);
  return {
    worktree: redact(root),
    uncommitted: typeof status === 'string' ? status.split('\n').filter((row) => PORCELAIN_ROW.test(row)).length : null,
    unpushed: typeof ahead === 'string' && /^\d+\s*$/u.test(ahead) ? Number(ahead.trim()) : null,
  };
};

const stacksOf = (root, budget, redact) => {
  const directory = join(root, '.litmuse', 'workflow-stack');
  const list = entries(directory);
  if (!list) return null;
  return list.filter((entry) => entry.isFile() && entry.name.endsWith('.json')).flatMap((entry) => {
    const stack = readJson(join(directory, entry.name), budget);
    if (!stack || !Array.isArray(stack.frames)) return [];
    return stack.frames.slice(0, 3).map((frame) => ({
      worktree: redact(root),
      sessionId: typeof stack.sessionId === 'string' ? stack.sessionId : null,
      id8: typeof stack.sessionId === 'string' ? stack.sessionId.slice(0, 8) : 'unknown',
      skill: typeof frame.skill === 'string' ? frame.skill : 'unknown',
      stage: typeof frame.stage === 'string' ? frame.stage : 'unknown',
      role: frame.role === 'spine' ? 'spine' : 'side',
      status: frame.status === 'paused' ? 'paused' : 'active',
      at: typeof frame.at === 'string' ? frame.at : 'unknown',
      progress: progressOf(frame.n, frame.total, Array.isArray(frame.remaining) ? frame.remaining.map((name) => clipToWidth(redact(String(name)), NAME_MAX)) : undefined),
    }));
  });
};

// This host has no start-work lifecycle state: the stage records say it. This session's record
// says whether a start-work run is the live route and which plan it carries; any session's record
// whose plan is fully ticked is a completed run (`complete`, with the plan's change time). Only a
// start-work route stores a plan on the record, so a plan there means a run. Boundaries are not
// tracked here, so a paused boundary never comes from this source.
const PLAN_NAME = /^plans\/[A-Za-z0-9._-]+\.md$/u;
const stageDirOf = (env) => join(env.XDG_STATE_HOME || join(env.HOME || homedir(), '.local', 'state'), 'litmuse', 'stage');
const STAGE_RECORDS_MAX = 200;

// Only an old record carries no plan; for it, a folder with no open plan is the guess that the run finished.
const anyOpenPlan = (root, budget) => (entries(join(root, 'plans')) ?? [])
  .filter((item) => item.isFile() && PLAN_NAME.test(`plans/${item.name}`))
  .some((item) => parsePlanTaskRows(readSmallFile(join(root, 'plans', item.name), budget) ?? '').some((row) => !row.checked));

const runOf = (root, record, sessionId, budget, redact) => {
  const plan = typeof record.plan === 'string' && PLAN_NAME.test(record.plan) ? record.plan : null;
  const planText = plan ? readSmallFile(join(root, plan), budget) : null;
  const rows = planText === null ? [] : parsePlanTaskRows(planText);
  const open = rows.filter((row) => !row.checked);
  const id = typeof record.session === 'string' ? record.session : sessionId ?? null;
  const finished = plan ? rows.length > 0 && !open.length : !anyOpenPlan(root, budget);
  return {
    worktree: redact(root),
    workId: `stage-${id ?? 'unknown'}`,
    plan: plan ?? 'unknown',
    status: finished ? 'complete' : 'active',
    sessionId: id,
    id8: typeof id === 'string' ? id.slice(0, 8) : 'unknown',
    completedMs: rows.length && !open.length ? mtimeOf(join(root, plan)) : null,
    progress: rows.length
      ? progressOf(rows.length - open.length, rows.length, open.map((row) => clipToWidth(redact(row.text), NAME_MAX)))
      : progressOf(null, null),
  };
};

// Another session's run counts while its record still names start-work, its session has not ended,
// and it started inside the window: it holds the plan, so this session is never offered `go` on it.
const startWorkOf = (root, budget, redact, env, sessionId, liveness, sinceMs, now) => {
  const dir = stageDirOf(env);
  const own = sessionId ? readJson(join(dir, `${String(sessionId).replace(/[^A-Za-z0-9_-]/gu, '_').slice(0, 128)}.json`), budget) : null;
  const runs = own && own.route === 'start-work' ? [runOf(root, own, sessionId, budget, redact)] : [];
  const list = entries(dir);
  const here = projectKey(root);
  for (const entry of (list ?? []).filter((item) => item.isFile() && item.name.endsWith('.json') && item.name !== 'latest.json').slice(0, STAGE_RECORDS_MAX)) {
    const record = readJson(join(dir, entry.name), budget);
    if (!record || typeof record.session !== 'string' || typeof record.cwd !== 'string' || !PLAN_NAME.test(String(record.plan))) continue;
    if (record.session === sessionId || projectKey(record.cwd) !== here) continue;
    const run = runOf(root, record, null, budget, redact);
    if (runs.some((item) => item.workId === run.workId)) continue;
    const started = Number(record.activatedAt);
    const running = run.status === 'active' && record.route === 'start-work' && liveness.get(record.session)?.state !== 'ended'
      && (!Number.isFinite(started) || now - started <= sinceMs);
    if (run.status === 'complete' || running) runs.push(run);
  }
  return runs.length || own ? runs : null;
};

// This workspace's start-work run records (`$XDG_STATE_HOME/litmuse/sessions/<workspace>/<session>.json`), read as they lie:
// status, plan, how many parked steps still wait (a step nobody asked for in 12 hours is gone), and when the file changed.
// The journey map takes parked steps and a cancelled run from here; nothing is written.
const PARKED_STEP_TTL_MS = 12 * 60 * 60 * 1000;
const SESSION_RUNS_MAX = 60;
const sessionRunsOf = (start, env, budget, now) => {
  const probe = sessionPath(start, 'probe', env);
  const list = probe ? entries(dirname(probe)) : null;
  if (!list) return null;
  return list.filter((entry) => entry.isFile() && entry.name.endsWith('.json')).slice(0, SESSION_RUNS_MAX).flatMap((entry) => {
    const path = join(dirname(probe), entry.name);
    const run = readJson(path, budget)?.run;
    const plan = typeof run?.plan === 'string' && PLAN_NAME.test(`plans/${basename(run.plan)}`) ? `plans/${basename(run.plan)}` : null;
    const atMs = mtimeOf(path);
    if (!plan || typeof run.status !== 'string' || atMs === null) return [];
    const parked = Array.isArray(run.parked) ? run.parked.filter((step) => !step?.held && !(Number(step?.seen ?? step?.at) < now - PARKED_STEP_TTL_MS)).length : 0;
    return [{ plan, status: run.status, parked, atMs }];
  });
};

// Unpushed commits: every worktree read above, plus each worktree folder the HANDOFF names (`.worktrees/<dir>` holding its own
// `.git`), so a folder that is not a git repo still sees its lanes' commits. `rev-list` only, never `status`: no index lock.
const WORKTREE_MENTION = /(?<![A-Za-z0-9_/-])(\.?worktrees\/[A-Za-z0-9_-][A-Za-z0-9._-]{0,79})/gu;
const PUSH_MENTIONS_MAX = 24;
const pushesOf = (start, worktreeState, handoffText, exec, redact) => {
  const seen = new Set();
  const out = [];
  for (const item of worktreeState) {
    const name = clipToWidth(redact(basename(String(item.worktree))), 40);
    seen.add(name);
    if (item.unpushed > 0) out.push({ name, ahead: item.unpushed });
  }
  const mentions = handoffText ? [...new Set([...handoffText.matchAll(WORKTREE_MENTION)].map((match) => match[1].replace(/\.+$/u, '')))].slice(0, PUSH_MENTIONS_MAX) : [];
  for (const mention of mentions) {
    const tree = join(start, mention);
    const name = clipToWidth(redact(basename(tree)), 40);
    if (seen.has(name)) continue;
    seen.add(name);
    if (!lstatOk(join(tree, '.git'))) continue;
    try {
      const ahead = Number.parseInt(exec('git', ['rev-list', '--count', '@{upstream}..HEAD'], { cwd: tree, timeout: GIT_TIMEOUT_MS }).trim(), 10);
      if (ahead > 0) out.push({ name, ahead });
    } catch { /* no upstream, or not a repository: nothing is claimed */ }
  }
  return out;
};
const lstatOk = (path) => {
  try {
    lstatSync(path);
    return true;
  } catch {
    return false;
  }
};

// The HANDOFF parts the journey reads, redacted; a lane's report is only checked for existence.
const reportExists = (path) => {
  try {
    return lstatSync(path).isFile();
  } catch {
    return false;
  }
};
const redactHandoff = (handoff, redact, start, home) => ({
  title: handoff.title ? clipToWidth(redact(handoff.title), 160) : null,
  steps: handoff.steps.map((step) => ({ ...step, text: clipToWidth(redact(step.text), 160) })),
  lanes: handoff.lanes.map((lane) => {
    const path = lane.report ? (lane.report.startsWith('~/') ? join(home, lane.report.slice(2)) : isAbsolute(lane.report) ? lane.report : join(start, lane.report)) : null;
    return { id: clipToWidth(redact(lane.id), 8), work: clipToWidth(redact(lane.work), 40), report: path ? reportExists(path) : null };
  }),
});

// `herdr agent list` prints one JSON document; anything else reads `unknown`. `agents` is the short
// redacted listing the brief shows; `raw` stays inside the collector for counting lanes.
const herdrOf = (env, exec, redact) => {
  const unknown = { status: 'unknown', agents: [], raw: [] };
  if (env.HERDR_ENV !== '1') return unknown;
  try {
    const parsed = JSON.parse(exec('herdr', ['agent', 'list'], { timeout: HERDR_TIMEOUT_MS }));
    const list = parsed?.result?.agents;
    if (!Array.isArray(list)) return unknown;
    const raw = list.filter((item) => item && typeof item === 'object').slice(0, 50);
    const text = (value) => (typeof value === 'string' ? value : 'unknown');
    return {
      status: 'ok',
      agents: raw.slice(0, 20).map((item) => clipToWidth(redact(`${text(item.pane_id)} ${text(item.agent)} ${text(item.agent_status)}`), 120)),
      raw,
    };
  } catch {
    return unknown;
  }
};

// Lanes: other work in this repo that `go` must not race. A live other session (active or waiting on
// the user), and under herdr an agent that is working or blocked in this herdr workspace or inside
// one of the read folders, own pane skipped. An agent whose session is already a lane counts once.
const LANE_SESSION = new Set(['active', 'waiting-on-user']);
const LANE_AGENT = new Set(['working', 'blocked']);
const inside = (path, roots) => typeof path === 'string' && path !== '' && roots.some((root) => {
  const at = resolve(path);
  const base = resolve(root);
  return at === base || at.startsWith(`${base}/`);
});
const lanesOf = (sessions, herdr, sessionId, roots, env) => {
  const lanes = sessions
    .filter((session) => session.sessionId !== sessionId && LANE_SESSION.has(session.status))
    .map((session) => ({ id: session.sessionId, id8: session.id8, waiting: session.status === 'waiting-on-user', worktree: session.worktree }));
  const counted = new Set(lanes.map((lane) => lane.id));
  for (const item of herdr.raw ?? []) {
    if (!LANE_AGENT.has(item.agent_status)) continue;
    if (env.HERDR_PANE_ID && item.pane_id === env.HERDR_PANE_ID) continue;
    // Only an agent working inside this repo races `go`; sharing the herdr workspace is not enough (a machine-wide
    // workspace holds agents of other repos).
    const here = inside(item.cwd, roots) || inside(item.foreground_cwd, roots);
    if (!here) continue;
    const session = typeof item.agent_session?.value === 'string' ? item.agent_session.value : null;
    if (session && (session === sessionId || counted.has(session))) continue;
    if (session) counted.add(session);
    const pane = typeof item.pane_id === 'string' ? item.pane_id.slice(0, 32) : 'unknown';
    const text = (value) => (typeof value === 'string' ? value : null);
    lanes.push({ id: session ?? pane, id8: pane, waiting: item.agent_status === 'blocked', worktree: 'unknown', agent: { name: text(item.agent), title: text(item.terminal_title_stripped) } });
  }
  return lanes;
};

const sessionStoreDir = (env) => {
  if (env.LITMUSE_SESSION_STORE) return env.LITMUSE_SESSION_STORE;
  const dataHome = env.XDG_DATA_HOME || join(env.HOME || homedir(), '.local', 'share');
  return join(dataHome, 'muse', 'sessions');
};

const known = (list) => (list === null ? 'unknown' : 'ok');
const statusRank = { 'waiting-on-user': 0, active: 1, idle: 2, done: 3, ended: 4, unknown: 5 };
// A host may log a line or two after the Stop hook or the last plan tick; this much lag still counts.
const SETTLE_SLACK_MS = 30_000;

/**
 * Collects the brief. Options: `cwd`, `here` (cwd only), `since` (`7d`), `max` (12), `sessionId`
 * (this session, for the next step and waiting state), `env`, `now`, `exec` (git/herdr runner).
 */
export const collectRewind = ({
  cwd = process.cwd(),
  here = false,
  since = DEFAULT_SINCE,
  max = DEFAULT_MAX,
  sessionId = null,
  env = process.env,
  now = Date.now(),
  exec = defaultExec,
  record = true,
  lang = 'en',
} = {}) => {
  const home = env.HOME || homedir();
  const redact = makeRedactor({ env, home });
  const budget = makeBudget();
  const sinceMs = parseSince(since) ?? parseSince(DEFAULT_SINCE);
  const limit = Number.isInteger(max) && max > 0 ? Math.min(max, 50) : DEFAULT_MAX;
  const start = resolve(cwd);
  const stateRoot = resolveProjectStateRoot(start);
  const listed = here ? null : worktreesOf(start, exec);
  const roots = [...new Set([start, ...(here ? [] : listed ?? [stateRoot])])];

  // The small records come first, then transcripts: a busy session store must never crowd the
  // plans out of the shared read budget.
  const isLocal = (root) => resolve(root) === stateRoot || resolve(root) === start;
  const collectEach = (read) => {
    const results = roots.map(read);
    return results.every((value) => value === null) ? null : results.flatMap((value) => value ?? []);
  };
  const skippedPlans = { count: 0 };
  const plans = collectEach((root) => plansIn(root, budget, redact, isLocal(root), skippedPlans));
  const litgoal = collectEach((root) => {
    const goals = goalsOf(root, budget, redact);
    return goals ? goals.map((goal) => ({ ...goal, local: isLocal(root) })) : null;
  });
  const handoffs = roots.flatMap((root) => handoffsOf(root, budget, redact, isLocal(root)));
  const workflows = collectEach((root) => stacksOf(root, budget, redact));
  // The hooks' liveness records: Stop marks a session idle, SessionEnd marks it ended.
  const liveness = new Map(readLiveness(env).map((item) => [item.session, item]));
  const startWorkRuns = collectEach((root) => startWorkOf(root, budget, redact, env, sessionId, liveness, sinceMs, now));
  const startWork = startWorkRuns && startWorkRuns.filter((run, index) => startWorkRuns.findIndex((item) => item.workId === run.workId) === index);
  const commits = collectEach((root) => commitsOf(root, sinceMs, now, exec, redact));
  const herdr = herdrOf(env, exec, redact);

  const transcripts = findTranscripts(sessionStoreDir(env), roots);
  const sessions = [];
  // What the verdict card's coverage line reports: session logs changed inside the window that this run did not read.
  const notRead = { budget: 0, limit: 0, unreadable: 0 };
  for (const file of transcripts.files) {
    let changed = null;
    try {
      changed = lstatSync(file.path).mtimeMs;
    } catch { /* gone since the listing */ }
    if (changed !== null && now - changed > sinceMs) continue;
    if (sessions.length >= limit) {
      notRead.limit += 1;
      continue;
    }
    if (budget.exhausted) {
      notRead.budget += 1;
      continue;
    }
    const lines = readTranscriptLines(file.path, budget);
    if (!lines) notRead.unreadable += 1;
    const session = lines ? sessionRecord(file.sessionId, lines, { redact, now }) : null;
    if (!session || (session.lastMs !== null && now - session.lastMs > sinceMs)) continue;
    if (here && session.cwd && resolve(session.cwd) !== start) continue;
    sessions.push(session);
  }

  // A session waits on the user when it asked something, or holds a paused frame or a boundary.
  // Another session that is otherwise active reads `done` when its start-work run completed after its
  // last log line, and `idle` when its last hook event is a Stop no older than that line.
  for (const session of sessions) {
    const live = liveness.get(session.sessionId);
    const finished = (startWork ?? []).find((item) => item.status === 'complete' && item.sessionId === session.sessionId);
    const self = Boolean(sessionId) && session.sessionId === sessionId;
    if (!self && session.status === 'active' && session.lastMs !== null) {
      if (finished && finished.completedMs !== null && finished.completedMs >= session.lastMs - SETTLE_SLACK_MS) {
        session.status = 'done';
        session.finishedPlan = finished.plan;
      } else if (live?.state === 'idle' && Date.parse(live.at) >= session.lastMs - SETTLE_SLACK_MS) {
        session.status = 'idle';
      }
    }
    if (!self && live?.state === 'ended' && session.status !== 'waiting-on-user') session.status = 'ended';
  }
  for (const session of sessions) {
    const frames = (workflows ?? []).filter((frame) => frame.sessionId === session.sessionId);
    const top = frames.at(-1);
    const work = (startWork ?? []).find((item) => item.sessionId === session.sessionId);
    if (frames.some((frame) => frame.status === 'paused') && session.status !== 'waiting-on-user') {
      session.status = 'waiting-on-user';
      session.waitingReason = 'paused workflow';
    }
    if (work?.status === 'paused') {
      session.status = 'waiting-on-user';
      session.waitingReason = 'start-work boundary';
    }
    session.route = top?.skill ?? (work ? 'start-work' : 'unknown');
    session.progress = top?.progress ?? work?.progress ?? progressOf(null, null);
    session.worked = workedOf(session);
    session.done.commits = (commits ?? [])
      .filter((commit) => session.lastMs !== null && Date.parse(session.started) <= commit.atMs && commit.atMs <= session.lastMs + 5 * 60_000
        && (session.branch === 'unknown' || commit.branch === session.branch))
      .slice(0, 5)
      .map(({ hash, subject }) => ({ hash, subject }));
  }
  sessions.sort((a, b) => statusRank[a.status] - statusRank[b.status] || (b.lastMs ?? 0) - (a.lastMs ?? 0));
  const lanes = lanesOf(sessions, herdr, sessionId, roots, env);

  // Plans changed inside the window are listed, this worktree's included, finished ones too (they
  // count as done): this worktree's first, then the most recently changed, up to a short cap; a plan
  // last changed before the window is left out, here or elsewhere. Unfilled scaffolds never reach the
  // list (plansIn drops them). The roadmap gauge counts this worktree only, since a sum over unrelated
  // branches measures nothing.
  const recent = (plan) => plan.changedMs !== null && now - plan.changedMs <= sinceMs;
  const orderedPlans = (plans ?? []).filter((plan) => recent(plan) && !plan.dropped).sort((a, b) => Number(b.local) - Number(a.local) || (b.changedMs ?? 0) - (a.changedMs ?? 0));
  const shownPlans = orderedPlans.slice(0, PLAN_LIMIT);
  const localGoals = (litgoal ?? []).filter((goal) => goal.local);
  // The north star: the plan a HANDOFF `north-star:` line names, else the newest plan with a north-star section. Only this
  // folder's plans count, and a dropped or superseded one sets no star.
  const handoffText = readSmallFile(join(start, 'HANDOFF.md'), budget);
  const handoffJourney = handoffText === null ? null : parseHandoffJourney(handoffText);
  const starPlans = (plans ?? []).filter((plan) => plan.local && !plan.dropped && plan.northStar);
  const pointed = handoffJourney?.northStarPointer ? starPlans.find((plan) => plan.plan === handoffJourney.northStarPointer) : null;
  const starPlan = pointed ?? [...starPlans].sort((a, b) => (b.changedMs ?? 0) - (a.changedMs ?? 0))[0] ?? null;
  const northStar = starPlan ? { plan: starPlan.plan, title: starPlan.title, ...starPlan.northStar } : null;
  // A goal record that is done or dropped is finished work, not roadmap (`complete` is the native goal word).
  const roadmapItems = [...orderedPlans.filter((plan) => plan.local).map((plan) => plan.progress), ...localGoals.filter((goal) => !['done', 'dropped', 'complete'].includes(goal.status)).map((goal) => goal.progress)];
  const data = {
    version: 1,
    generatedAt: new Date(now).toISOString(),
    scope: { here, since: sinceMs === parseSince(since) ? since : DEFAULT_SINCE, max: limit, worktrees: roots.map(redact) },
    sources: {
      transcripts: transcripts.status,
      litgoal: known(litgoal),
      plans: known(plans),
      handoffs: handoffs.length ? 'ok' : 'unknown',
      git: known(commits),
      workflowStack: known(workflows),
      startWork: known(startWork),
      herdr: herdr.status,
    },
    budget: { bytesRead: budget.used, limit: budget.limit, exhausted: budget.exhausted },
    coverage: { notRead },
    summary: {
      sessions: sessions.length,
      waitingOnUser: sessions.filter((session) => session.status === 'waiting-on-user').length,
      active: sessions.filter((session) => session.status === 'active').length,
    },
    sessions: sessions.map(({ cwd: _cwd, lastMs: _lastMs, sessionId: id, ...rest }) => ({ ...rest, self: Boolean(sessionId) && id === sessionId })),
    roadmap: {
      plans: shownPlans,
      plansOmitted: orderedPlans.length - shownPlans.length,
      plansSkipped: skippedPlans.count,
      // Another worktree's finished objective is history, not roadmap.
      litgoal: (litgoal ?? []).filter((goal) => goal.local || goal.status !== 'complete'),
      progress: roadmapItems.length ? aggregateProgress(roadmapItems) : progressOf(null, null),
    },
    workflows: (workflows ?? []).map((frame) => ({ ...frame, self: Boolean(sessionId) && frame.sessionId === sessionId })),
    startWork: startWork ?? [],
    handoffs,
    // Open plans the user dropped (`Status: dropped`) are not open work: they sit out of the roadmap, the board and the stale lists.
    droppedPlans: (plans ?? []).filter((plan) => plan.dropped && recent(plan)).map(({ worktree, plan, title, dropped }) => ({ worktree, plan, title, dropped })),
    commits: (commits ?? []).slice(0, 20).map(({ atMs: _atMs, ...commit }) => commit),
    herdr: { status: herdr.status, agents: herdr.agents },
    lanes: {
      count: lanes.length,
      waiting: lanes.filter((lane) => lane.waiting).length,
      items: lanes.slice(0, 10).map(({ id8, waiting, worktree }) => ({ id8: redact(String(id8)), waiting, worktree })),
      // The herdr agents among them, named for the recap's "running" section.
      agents: lanes.filter((lane) => lane.agent).map((lane) => ({ id8: redact(String(lane.id8)), agent: clipToWidth(redact(lane.agent.name ?? 'agent'), 40), title: lane.agent.title ? clipToWidth(redact(lane.agent.title), 80) : null })),
    },
  };
  data.worktreeState = roots.map((root) => worktreeStateOf(root, exec, redact));
  const next = chooseNextStep(data, sessionId);
  data.next = next;
  data.opener = openerOf(data, sessionId, redact(start));
  data.board = buildBoard({
    now,
    plans: data.roadmap.plans,
    allPlans: (plans ?? []).filter((plan) => !plan.dropped),
    goals: data.roadmap.litgoal,
    startWork: data.startWork,
    ownRun: data.startWork.find((work) => work.status === 'active' && Boolean(sessionId) && work.sessionId === sessionId) ?? null,
    sessions: data.sessions,
    lanes: data.lanes,
    next,
    step: stepOf(data),
    handoffNext: handoffNextOf(data),
    worktreeState: data.worktreeState,
    unread: budget.exhausted || skippedPlans.count > 0,
  }, lang);
  const shownSources = Object.entries(data.sources).filter(([name, status]) => status !== 'ok' && (name !== 'herdr' || env.HERDR_ENV === '1')).map(([name]) => name);
  data.journey = buildJourney(data, {
    folder: redact(basename(start)),
    now,
    sinceMs,
    plans: (plans ?? []).filter((plan) => plan.local && !plan.dropped && recent(plan)).map((plan) => ({ ...plan, complete: plan.progress.total !== null && plan.progress.done >= plan.progress.total })),
    handoff: handoffJourney ? redactHandoff(handoffJourney, redact, start, home) : null,
    handoffChangedMs: mtimeOf(join(start, 'HANDOFF.md')),
    northStar,
    runs: sessionRunsOf(start, env, budget, now) ?? [],
    pushes: pushesOf(start, data.worktreeState, handoffText, exec, redact),
    fallback: suggestion(data).kind === 'nothing' ? null : suggestion(data).text,
    unread: shownSources,
  });
  data.nextRecorded = false;
  if (record && sessionId) {
    try {
      writeNextStep(stateRoot, sessionId, next, new Date(now));
      data.nextRecorded = true;
    } catch {
      data.nextRecorded = false;
    }
  }
  for (const frame of data.workflows) delete frame.sessionId;
  for (const work of data.startWork) delete work.sessionId;
  return data;
};

const remainingLine = (names, width) => {
  if (!names.length || (names.length === 1 && names[0] === 'unknown')) return null;
  let out = '  left:';
  for (let index = 0; index < names.length; index += 1) {
    const name = names[index];
    const piece = ` ${name}${index < names.length - 1 ? ',' : ''}`;
    if (displayWidth(out + piece) > width - 4) return `${out} …(+${names.length - index})`;
    out += piece;
  }
  return out;
};

// ANSI pieces never reach the width math: every row is clipped raw, then painted.
const ESC = '\u001b[';
const paint = (code, text) => `${ESC}${code}m${text}${ESC}0m`;
const STATUS_BADGE = { 'waiting-on-user': '● waiting on you', active: '● ACTIVE', idle: '◌ idle', done: '✓ done', ended: '○ Ended', unknown: '○ unknown' };
const BADGE_PAINT = {
  'waiting-on-user': (text) => paint('33;1', text),
  active: (text) => paint('32;1', text),
  idle: (text) => paint('2', text),
  done: (text) => paint('32', text),
  ended: (text) => paint('2', text),
  unknown: (text) => paint('2', text),
};

// Source keys never reach the user; the footer names what was not read in plain words.
const SOURCE_LABELS = {
  transcripts: 'sessions', litgoal: 'goals', plans: 'plans', handoffs: 'handoffs',
  git: 'commits', workflowStack: 'workflows', startWork: 'start-work', herdr: 'agents',
};

/** Pads raw text (no escapes) to `columns` display columns. */
const pad = (text, columns) => {
  const missing = columns - displayWidth(text);
  return missing > 0 ? `${text}${' '.repeat(missing)}` : text;
};

// Head-and-tail reads undercount calls, so tools are named, never counted.
const toolsLine = (tools) => {
  const names = Object.keys(tools ?? {}).sort();
  return names.length ? names.join(' · ') : null;
};

const sessionNext = (session, data) => {
  // Only this session's own paused frame is what its `go` / `lit continue` resumes.
  const frame = session.self && data.next.kind === 'resume-frame' && data.workflows.find((item) => item.self && item.status === 'paused');
  if (frame) return `say "${data.next.say}" to resume the paused ${frame.skill}`;
  // The lanes this session started hold its own paused frame back until they finish.
  if (session.self && data.lanes?.count > 0 && data.workflows.some((item) => item.self && item.status === 'paused')) return 'wait for the lanes at work to finish';
  if (session.status === 'waiting-on-user') return session.waitingReason === 'start-work boundary' ? 'answer the boundary: `lit approve` or `lit deny`' : 'answer its question';
  if (session.status === 'done' && session.finishedPlan) return `start-work finished ${session.finishedPlan}`;
  return null;
};

/**
 * Emits one row from `[text, paint|null]` segments. The joined raw text is clipped first, so
 * ANSI pieces never reach the width math; each surviving slice keeps its segment's paint.
 */
const emit = (out, color, width, segments) => {
  const raw = segments.map(([text]) => text).join('');
  const clipped = clipToWidth(raw, width);
  if (!color) {
    out.push(clipped);
    return;
  }
  const target = displayWidth(clipped);
  const cut = clipped.endsWith('…') && raw !== clipped;
  let used = 0;
  let row = '';
  for (const [text, fn] of segments) {
    if (used >= target) break;
    const room = target - used - (cut ? 1 : 0);
    let slice = text;
    if (displayWidth(text) > room) {
      slice = '';
      let taken = 0;
      for (const ch of text) {
        const w = displayWidth(ch);
        if (taken + w > Math.max(room - 1, 0)) break;
        slice += ch;
        taken += w;
      }
    }
    if (slice) row += fn ? fn(slice) : slice;
    used += displayWidth(slice);
    if (slice !== text) break;
  }
  if (cut) row += '…';
  out.push(row);
};

/** `Nm of work` between the first and last stamp, or null when either end is unknown. */
const workedOf = (session) => {
  const start = Date.parse(session.started);
  const end = session.lastMs ?? null;
  if (!Number.isFinite(start) || end === null || end < start) return null;
  const s = Math.floor((end - start) / 1000);
  if (s < 60) return `${s}s of work`;
  if (s < 3600) return `${Math.floor(s / 60)}m of work`;
  if (s < 172800) return `${Math.floor(s / 3600)}h of work`;
  return `${Math.floor(s / 86400)}d of work`;
};

/** One session card: status badge, goal in plain words, facts, gauge, done, now, next. */
const sessionCard = (session, data, emitLine, now) => {
  const head = [[STATUS_BADGE[session.status] ?? session.status, BADGE_PAINT[session.status] ?? null], [' · ', null], [session.id8, (text) => paint('33;1', text)]];
  if (session.route && session.route !== 'unknown') head.push([' · ', null], [session.route, (text) => paint('36', text)]);
  head.push([' · ', null], [`${agoOf(session.last, now)} ago`, (text) => paint('2', text)]);
  emitLine(head);
  if (session.title && session.title !== 'unknown') emitLine([[session.title, (text) => paint('1', text)]]);
  const facts = [];
  const worked = session.worked ?? workedOf(session);
  if (worked) facts.push(`⏳ ${worked}`);
  const asks = (session.asked ?? []).filter((text) => text !== 'unknown');
  if (asks.length) facts.push(`last ask: "${clipToWidth(asks.at(-1), 60)}"`);
  if (facts.length) emitLine([[facts.join(' · '), (text) => paint('2', text)]]);
  // A card whose progress is fully unknown shows no pulse line: the badge, the
  // elapsed time and the last action already say what is known. A known
  // finished count (`[…] 3 steps`) still shows.
  const { gauge: pace, remaining } = session.progress ?? { gauge: PULSE_UNKNOWN, remaining: [] };
  const leftovers = (remaining ?? []).filter((name) => name !== 'unknown');
  if (pace.startsWith('[▉') || pace.startsWith('[░')) emitLine([[`${pace} · left: ${leftovers.join(', ') || '—'}`, null]]);
  else if (leftovers.length) emitLine([[`${pace} · ${leftovers.join(', ')}`, null]]);
  else if (pace !== PULSE_UNKNOWN) emitLine([[pace, null]]);
  const tools = toolsLine(session.done?.tools);
  const commits = (session.done?.commits ?? []).map((commit) => `${commit.hash} ${commit.subject}`);
  if (tools || commits.length) emitLine([['✅ Done: ', (text) => paint('32', text)], [[tools, ...commits].filter(Boolean).join(' · '), null]]);
  // A card with no recorded edit yet names what it is doing now: its last tool call, name only.
  // (This host's log keeps no file list, so commits are the only edits it can show.) An idle or done
  // session is doing nothing now, so its last call is history and never shown as current.
  const settled = session.status === 'idle' || session.status === 'done';
  if (!settled && !commits.length && !(session.done?.files ?? []).length && session.lastAction?.tool) emitLine([['▶ Now: ', (text) => paint('33', text)], [session.lastAction.tool, null]]);
  const next = sessionNext(session, data);
  if (next) emitLine([['➤ Next: ', (text) => paint('36;1', text)], [next, null]]);
};

// Short cells, so an ended row fits the frame: id, place, goal, age, and done.
const ENDED_ROWS = 8;
const agoOf = (last, now) => {
  const at = Date.parse(last);
  if (!Number.isFinite(at)) return '·';
  const s = Math.max(0, Math.floor((now - at) / 1000));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 172800) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
};

/** One ended session as table cells: id, place, goal, age, done. */
const endedCells = (session, now) => {
  const commits = session.done?.commits?.length ?? 0;
  const files = session.done?.files?.length ?? 0;
  const done = commits ? `${commits} ${commits === 1 ? 'commit' : 'commits'}` : files ? `${files} files` : '·';
  const place = session.worktree && session.worktree !== 'unknown' ? basename(String(session.worktree)) : '·';
  const goal = session.title && session.title !== 'unknown' ? session.title : session.asked?.[0] ?? 'unknown';
  return [session.id8, place, goal, agoOf(session.last, now), done];
};

const ENDED_HEAD = ['id', 'tree', 'goal', 'ago', 'done'];

/**
 * The ended sessions as a ruled table, or plain one-line rows when the frame is too narrow
 * for columns. Column widths: id 8, tree 14, ago 4, done 10, the goal takes the rest.
 */
const endedTable = (sessions, now, emitLine, width) => {
  const rows = sessions.slice(0, ENDED_ROWS).map((session) => endedCells(session, now));
  const title = ` Ended · ${sessions.length} `;
  if (width >= 60) {
    const tree = 14;
    const goal = Math.max(width - 38 - tree, 16);
    const widths = [8, tree, goal, 4, 10];
    const rule = (left, mid, right) => left + widths.map((w) => '─'.repeat(w + 2)).join(mid) + right;
    const cells = (items) => `│ ${items.map((item, i) => pad(clipToWidth(item, widths[i]), widths[i])).join(' │ ')} │`;
    const cap = Math.max(width - title.length - 2, 2);
    emitLine([[`┌${title}${'─'.repeat(cap)}┐`, null]]);
    emitLine([[cells(ENDED_HEAD), (text) => paint('1', text)]]);
    emitLine([[rule('├', '┼', '┤'), null]]);
    for (const row of rows) emitLine([[cells(row), null]]);
    emitLine([[rule('└', '┴', '┘'), null]]);
  } else {
    emitLine([[`-- ended (${sessions.length}) --`, null]]);
    for (const [id, place, goal, ago, done] of rows) emitLine([[`${id} · ${place} · ${clipToWidth(goal, 44)} · ${ago} · ${done}`, null]]);
  }
  if (sessions.length > ENDED_ROWS) emitLine([[`  …(+${sessions.length - ENDED_ROWS} more ended)`, null]]);
};

const planMark = (plan) => (plan.progress.total !== null && plan.progress.done >= plan.progress.total ? '✓' : plan.current ? '▶' : '○');

// When no step can run on `go`, the brief still recommends one from what it read, in this order:
// a session that waits on the user, a paused workflow, the next item of an open plan, the most
// recent other active session, the most recent ended one. It is shown, never recorded.
const suggestion = (data) => {
  const sessions = data.sessions ?? [];
  const place = (session) => (session.worktree && session.worktree !== 'unknown' ? basename(String(session.worktree)) : 'unknown');
  const goal = (session) => clipToWidth(String(session.title && session.title !== 'unknown' ? session.title : session.asked?.[0] ?? 'unknown'), 50);
  const waiting = sessions.find((session) => session.status === 'waiting-on-user' && !session.self);
  if (waiting) return { text: `Answer ${waiting.id8} in ${place(waiting)}`, say: null, kind: 'waiting-session', id8: waiting.id8 };
  const paused = (data.workflows ?? []).find((frame) => frame.status === 'paused');
  const owner = paused ? sessions.find((session) => session.id8 === paused.id8) : null;
  if (paused) return { text: `Resume ${paused.skill} at ${paused.stage} in ${paused.id8} (${owner ? place(owner) : 'unknown'})`, say: paused.self ? 'lit continue' : null, kind: 'paused-frame', skill: paused.skill, stage: paused.stage };
  // A plan in the worktree of a live session comes first, then this worktree's, then the newest.
  const liveTrees = new Set(sessions.filter((session) => session.status !== 'ended').map((session) => session.worktree));
  const open = (data.roadmap?.plans ?? []).filter((plan) => plan.current);
  const plan = open.find((item) => liveTrees.has(item.worktree)) ?? open.find((item) => item.local) ?? open[0];
  // `go` runs only the recorded step, and none was recorded here, so this item carries no word.
  if (plan) return { text: `Next in ${plan.local ? plan.plan : `${basename(String(plan.worktree))}/${plan.plan}`}: ${clipToWidth(String(plan.current), 60)}`, say: null, kind: 'open-plan', plan: plan.plan, local: plan.local, worktree: plan.worktree, current: plan.current };
  const active = sessions.find((session) => session.status === 'active' && !session.self);
  if (active) return { text: `Check on ${active.id8} in ${place(active)} (${goal(active)})`, say: null, kind: 'active-session', id8: active.id8 };
  // Then the newest session that is not running: review what a done one finished, or pick up an
  // idle or ended one. A finished step is never offered again as the thing to do.
  const settled = sessions.find((session) => ['done', 'idle', 'ended'].includes(session.status) && !session.self);
  if (settled?.status === 'done') return { text: `Review what ${settled.id8} finished in ${place(settled)}: ${settled.finishedPlan ?? goal(settled)}`, say: null, kind: 'review-done', id8: settled.id8, worktree: settled.worktree };
  if (settled) return { text: `Pick up ${settled.id8} in ${place(settled)}: ${goal(settled)}`, say: null, kind: 'pick-up', id8: settled.id8 };
  return { text: 'No session or plan in this window: say what to start', say: null, kind: 'nothing' };
};

// With no step for `go`, live lanes come first (answer the one waiting on the user, or wait for
// them), then this worktree's HANDOFF Next item from its newest handoff file (the package's own
// handoff wins a tie), then the generic suggestion. None of these is something `go` runs.
const handoffNextOf = (data) => (data.handoffs ?? [])
  .filter((handoff) => handoff.local && handoff.next)
  .sort((a, b) => (b.changedMs ?? 0) - (a.changedMs ?? 0) || Number(Boolean(b.dedicated)) - Number(Boolean(a.dedicated)))[0]?.next ?? null;
const lanesStep = (data) => {
  const count = data.lanes?.count ?? 0;
  if (count < 1) return null;
  const waiting = (data.lanes.items ?? []).find((lane) => lane.waiting);
  const where = waiting && waiting.worktree && waiting.worktree !== 'unknown' ? ` in ${basename(String(waiting.worktree))}` : '';
  const others = count - 1;
  const text = waiting
    ? `Answer ${waiting.id8}${where}: it waits on you${others ? `; ${others} other lane${others === 1 ? '' : 's'} still at work` : ''}`
    : `Wait for ${count} lane${count === 1 ? '' : 's'} to finish`;
  return waiting
    ? { text, say: null, lanes: true, kind: 'lane-waiting', id8: waiting.id8, worktree: waiting.worktree, others }
    : { text, say: null, lanes: true, kind: 'lanes-working', count };
};
const stepOf = (data) => {
  if (data.next?.kind && data.next.kind !== 'none') return null;
  const lanes = lanesStep(data);
  if (lanes) return lanes;
  const handoff = handoffNextOf(data);
  return handoff ? { text: handoff, say: null, kind: 'handoff' } : suggestion(data);
};
// The steps the `go` hook executes; an approval step has its own word and `go` does nothing there.
const GO_RUNS = new Set(['resume-frame', 'continue-work', 'start-plan']);
const goStepText = (next) => {
  const target = next.target?.plan ?? next.target?.skill ?? '';
  return `${next.kind.replace(/-/g, ' ')}${target ? `: ${target}` : ''}${next.say ? ` (say "${next.say}")` : ''}`;
};

/**
 * The three lines that open the brief, from records only. Done: this worktree's newest commits in the
 * window (two at most), then its completed start-work runs and fully ticked plans (three items in
 * all), else its finished goal. Doing: this session's top frame, else its running start-work, else
 * the newest active session's goal. Next: the recommended step and the word to say.
 */
const openerOf = (data, sessionId, here) => {
  const subjects = data.commits.filter((commit) => commit.worktree === here).slice(0, 2).map((commit) => commit.subject);
  const runs = data.startWork.filter((work) => work.status === 'complete' && work.worktree === here);
  const runPlans = new Set(runs.map((work) => work.plan));
  const finished = [
    ...runs.map((work) => `${work.plan} (start-work complete)`),
    ...data.roadmap.plans.filter((plan) => plan.local && plan.current === null && !runPlans.has(plan.plan)).map((plan) => `${plan.plan} ${plan.progress.gauge}`),
  ];
  const items = [...subjects, ...new Set(finished)].slice(0, 3);
  const goal = data.roadmap.litgoal.find((item) => item.local && item.status === 'complete');
  const frame = data.workflows.filter((item) => Boolean(sessionId) && item.sessionId === sessionId).at(-1);
  const work = data.startWork.find((item) => item.status === 'active' && Boolean(sessionId) && item.sessionId === sessionId);
  const active = data.sessions.find((session) => session.status === 'active');
  const known = (part) => part && part !== 'unknown';
  const doing = frame
    ? [frame.skill, frame.stage, frame.progress?.gauge].filter(known).join(' · ')
    : work
      ? ['start-work', work.plan, work.progress?.gauge].filter(known).join(' · ')
      : active ? clipToWidth(String(known(active.title) ? active.title : active.asked?.[0] ?? 'unknown'), 80) : 'nothing running';
  const step = stepOf(data);
  return {
    done: items.length ? items.join('; ') : goal ? goal.objective : 'nothing finished in this window',
    doing,
    next: step ? `${step.text}${step.say ? ` (say "${step.say}")` : ''}` : goStepText(data.next),
  };
};

// Wraps a step to the box at word breaks, three lines at most, the last one clipped.
const wrap = (text, width, rows = 3) => {
  const out = [''];
  for (const word of String(text).split(' ').filter(Boolean)) {
    const joined = out.at(-1) ? `${out.at(-1)} ${word}` : word;
    if (displayWidth(joined) <= width || !out.at(-1)) out[out.length - 1] = joined;
    else out.push(word);
  }
  const kept = out.slice(0, rows);
  if (out.length > rows) kept[rows - 1] = `${kept[rows - 1]} ${out.slice(rows).join(' ')}`;
  return kept.map((row) => clipToWidth(row, width));
};

/** Plain-text brief: headline, one card per live session, ended table, roadmap, one next step in a box. */
export const renderRewind = (data, width = 100, { color = false } = {}) => {
  const out = [];
  const emitLine = (segments) => emit(out, color, width, segments);
  const put = (raw, fn = null) => emitLine([[raw, fn]]);
  const frame = Math.max(width, 20);
  const step = stepOf(data);
  const nextKind = data.next.kind.replace(/-/g, ' ');
  const nextSay = data.next.say ? ` (say "${data.next.say}")` : '';
  // Three plain lines open the brief: done so far, doing now, next.
  if (data.opener) {
    put(`Done so far: ${data.opener.done}`);
    put(`Doing now: ${data.opener.doing}`);
    put(`Next: ${data.opener.next}`);
  }
  // The one static rainbow line of this surface marks the adhd turn (no animation on this host).
  const headline = `lit-adhd: ${data.summary.sessions} session(s) · ${data.summary.waitingOnUser} waiting on you · next: ${step ? step.text : `${nextKind}${nextSay}`}`;
  put(headline, color ? (text) => rainbowLine(text) : null);
  if (data.scope) {
    const folders = data.scope.worktrees?.length ?? 1;
    put(`last ${data.scope.since ?? '7d'} · ${folders} folder${folders === 1 ? '' : 's'} read`);
  }
  const now = Date.parse(data.generatedAt);
  // Sessions that are live or wait on the user come first, as full cards grouped by worktree.
  const live = data.sessions.filter((session) => session.status !== 'ended');
  const ended = data.sessions.filter((session) => session.status === 'ended');
  const groups = new Map();
  for (const session of live) {
    const key = session.worktree && session.worktree !== 'unknown' ? session.worktree : '';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(session);
  }
  for (const [worktree, sessions] of groups) {
    if (worktree) put(`🌿 ${basename(worktree)}`, (text) => paint('32', text));
    for (const session of sessions) {
      sessionCard(session, data, emitLine, now);
      put('');
    }
  }
  if (ended.length) {
    endedTable(ended, now, emitLine, frame);
    put('');
  }
  if (data.roadmap.plans.length || data.roadmap.litgoal.length) {
    put('-- roadmap --');
    for (const plan of data.roadmap.plans) {
      const head = `${plan.local ? '' : `${basename(plan.worktree)}: `}${plan.plan} ${plan.progress.gauge}`;
      put(planMark(plan) === '✓' ? `✓ ${head}` : plan.current ? `▶ ${head} now: ${plan.current}` : `○ ${head}`);
      const left = remainingLine(plan.progress.remaining.filter((name) => name !== 'unknown' && name !== plan.current), width);
      if (left) put(`  ○ later: ${left.replace(/^  left: /, '')}`);
    }
    if (data.roadmap.plansOmitted) put(`  …(+${data.roadmap.plansOmitted} more open plans)`);
    for (const goal of data.roadmap.litgoal) put(`○ goal ${goal.progress.gauge} ${goal.objective}`);
    for (const commit of data.commits.slice(0, 5)) put(`✓ ${commit.hash} ${commit.at.slice(0, 10)} ${commit.subject}`);
    put('');
  }
  // The recommended step sits in a box of its own; the closing line says what will not happen.
  const boxTitle = 'RECOMMENDED NEXT STEP';
  put(`┌ ${boxTitle} ${'─'.repeat(Math.max(frame - boxTitle.length - 4, 2))}┐`, (text) => paint('32;1', text));
  const target = data.next.target?.plan ?? data.next.target?.skill ?? '';
  const body = step
    ? [...wrap(step.text, frame - 4), ...(step.say ? [`say "${step.say}" to continue`] : [])]
    : wrap(`${nextKind}${target ? `: ${target}` : ''}${nextSay}.${GO_RUNS.has(data.next.kind) ? ' Say `go` to continue.' : ''}`, frame - 4);
  for (const row of body) put(`│ ${pad(row, frame - 4)} │`);
  put(`└${'─'.repeat(frame - 2)}┘`, (text) => paint('32;1', text));
  put('Nothing runs on its own here: open that session, or say what to do.');
  const unread = Object.entries(data.sources).filter(([, status]) => status !== 'ok').map(([name]) => SOURCE_LABELS[name] ?? name);
  if (unread.length) put(`Not read: ${unread.join(', ')}.`);
  const skipped = data.roadmap.plansSkipped ?? 0;
  if (skipped > 0) put(`${skipped} ${skipped === 1 ? 'plan was' : 'plans were'} not read (read budget used up).`);
  // While other lanes work the brief closes on the one thing not to do.
  if (step?.lanes) put('Do not type `go` until they finish.');
  return `${out.join('\n')}\n`;
};

// The verdict card's "since your last look" cursor: one small file per project under LitMuse's state home
// ($XDG_STATE_HOME/litmuse/adhd), outside every repository. It moves only after a card was printed.
export const adhdCursorPath = (env, cwd) => {
  const home = env.XDG_STATE_HOME || join(env.HOME || homedir(), '.local', 'state');
  const key = createHash('sha256').update(projectKey(resolve(cwd))).digest('hex').slice(0, 16);
  return join(home, 'litmuse', 'adhd', `cursor-${key}.json`);
};

const readCursor = (path) => {
  try {
    const cursor = JSON.parse(readFileSync(path, 'utf8'));
    return cursor && typeof cursor === 'object' && typeof cursor.at === 'string' ? cursor : null;
  } catch {
    return null;
  }
};

const writeCursor = (path, cursor) => {
  try {
    mkdirSync(dirname(path), { recursive: true });
    const staging = `${path}.${process.pid}.tmp`;
    writeFileSync(staging, `${JSON.stringify(cursor)}\n`);
    renameSync(staging, path);
  } catch { /* an unwritable cursor only means the next card keeps the same baseline */ }
};

/**
 * `litmuse rewind [--lang ko|en | --en] [--detail | --recap [<session>] | --json] [--here] [--since 7d] [--max 12] [--session <id>] [--width N] [--format md|text] [--glyphs ascii|unicode]`.
 * The default is the verdict card (Korean unless English is asked for). `--detail` prints the KPI board with the
 * per-session brief under it; `--recap` prints the journey map (`--format md` for a chat reply); `--recap <session>` prints
 * that session's brief alone, by its id or first characters; `--json` prints the records with the board, the verdict and
 * the journey.
 */
// Words that follow `--recap` and say a language, never a session.
const RECAP_LANG_WORDS = new Map([['en', 'en'], ['english', 'en'], ['영어로', 'en'], ['ko', 'ko'], ['korean', 'ko'], ['한국어로', 'ko']]);
// The one line the old lit-recap names lead with; the collector prints it so it is always the view's first line.
export const RECAP_MOVED_NOTE = 'lit-recap moved into lit-adhd; this is its recap view (lit adhd recap).';

export const runRewindCli = (args, cwd = process.cwd(), { env = process.env, stdout = process.stdout, stderr = process.stderr, exec, now } = {}) => {
  const options = { cwd, env, here: false, since: DEFAULT_SINCE, max: DEFAULT_MAX, sessionId: null, lang: 'en', ...(exec ? { exec } : {}), ...(now ? { now } : {}) };
  let json = false;
  let detail = false;
  let recap = null;
  let moved = false;
  let lang = null;
  let format = 'text';
  let glyphs = null;
  let width = Number(stdout.columns) || Number.parseInt(env.COLUMNS ?? '', 10) || 100;
  const usage = 'Usage: litmuse rewind [--lang ko|en | --en] [--detail | --recap [<session>] [--moved] | --json] [--here] [--since 7d] [--max 12] [--session <id>] [--width N] [--format md|text] [--glyphs ascii|unicode]';
  if (args.some((arg) => arg === '--help' || arg === '-h')) {
    stdout.write(`${usage}\n`);
    return 0;
  }
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--json') json = true;
    else if (arg === '--detail') detail = true;
    else if (arg === '--recap') {
      // After `--recap` a language word (`en`, `korean`, `영어로`) picks the language and a session word names the session, in either order.
      recap = '';
      for (let next = args[index + 1]; next !== undefined && !next.startsWith('--'); next = args[index + 1]) {
        if (RECAP_LANG_WORDS.has(next.toLowerCase())) lang = RECAP_LANG_WORDS.get(next.toLowerCase());
        else if (recap === '' && /^[A-Za-z0-9._:-]{1,160}$/u.test(next)) recap = next;
        else break;
        index += 1;
      }
    }
    else if (arg === '--moved') moved = true;
    else if (arg === '--lang' && ['ko', 'en'].includes(args[index + 1])) lang = args[++index];
    else if (arg === '--en') lang = 'en';
    else if (arg === '--format' && ['md', 'text'].includes(args[index + 1])) format = args[++index];
    else if (arg === '--glyphs' && ['ascii', 'unicode'].includes(args[index + 1])) glyphs = args[++index];
    else if (arg === '--here') options.here = true;
    else if (arg === '--since' && parseSince(args[index + 1])) options.since = args[++index];
    else if (arg === '--max' && /^\d{1,2}$/u.test(args[index + 1] ?? '')) options.max = Number(args[++index]);
    else if (arg === '--session' && /^[A-Za-z0-9._:-]{1,160}$/u.test(args[index + 1] ?? '')) options.sessionId = args[++index];
    else if (arg === '--width' && /^\d{2,3}$/u.test(args[index + 1] ?? '')) width = Number(args[++index]);
    else {
      stderr.write(`litmuse rewind: unknown argument ${JSON.stringify(basename(String(arg)))}. ${usage}\n`);
      return 64;
    }
  }
  // The board and the per-session brief keep their English default; the verdict card is Korean unless asked.
  options.lang = lang ?? (detail || recap !== null || json ? 'en' : 'ko');
  const data = collectRewind(options);
  const cursorPath = adhdCursorPath(env, cwd);
  if (json) {
    data.verdict = renderVerdict(data, { lang: options.lang, cursor: readCursor(cursorPath) });
    stdout.write(`${JSON.stringify(data, null, 2)}\n`);
    return 0;
  }
  if (recap === '') {
    // `lit adhd recap`: the journey map, as markdown for a chat reply (`--format md`) or as text. Text gets the LIT colours only
    // on a terminal that allows them (not with NO_COLOR or TERM=dumb), truecolor when it says so, and ASCII glyphs with
    // `--glyphs ascii` or a locale that is set and not UTF-8.
    stdout.write(moved ? `${RECAP_MOVED_NOTE}\n` : '');
    if (format === 'md') {
      stdout.write(renderJourneyMarkdown(data.journey, { lang: options.lang }));
      return 0;
    }
    const depth = colourDepthOf(env, stdout.isTTY === true);
    const locale = env.LC_ALL || env.LC_CTYPE || env.LANG || '';
    glyphs ??= locale && !/utf-?8/iu.test(locale) ? 'ascii' : 'unicode';
    stdout.write(renderJourney(data.journey, { lang: options.lang, width, color: depth !== 'none', depth: depth === 'truecolor' ? 'truecolor' : '256', glyphs }));
    return 0;
  }
  if (recap !== null) {
    // `lit adhd recap <session>`: the per-session cards of that session (its id or its first characters).
    const sessions = data.sessions.filter((session) => session.id8.startsWith(recap.slice(0, 8)));
    stdout.write(`${moved ? `${RECAP_MOVED_NOTE}\n` : ''}${renderRewind({ ...data, sessions }, width, { color: stdout.isTTY === true })}`);
    return 0;
  }
  // `detail` keeps the KPI board with the per-session brief under it. The static rainbow marks the adhd turn on a real
  // terminal only, never in pipes.
  if (detail) {
    stdout.write(`${data.board.text}\n${renderRewind(data, width, { color: stdout.isTTY === true })}`);
    return 0;
  }
  const card = renderVerdict(data, { lang: options.lang, cursor: readCursor(cursorPath) });
  stdout.write(card.text);
  writeCursor(cursorPath, nextCursor(card.verdict, Date.parse(data.generatedAt)));
  return 0;
};
