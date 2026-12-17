// C04 `litmuse sessions`: the live sessions of this project, newest first. It reads the liveness beats the hooks write
// (alive, idle, ended) and each session's stage record; it writes nothing. A session that ended, or was last seen more
// than a day ago, is left out.
import { join } from 'node:path';
import { readLiveness, readStage, stageRoot, workspaceHash } from '../plugin/hooks/lib/stage.mjs';

const LIVE_MS = 24 * 60 * 60 * 1000;

const ago = (ms) => {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
};

export function liveSessions(cwd, env = process.env, now = Date.now()) {
  const here = workspaceHash(cwd);
  return readLiveness(env)
    .filter((b) => b.workspace === here && b.state !== 'ended' && now - Date.parse(b.at) <= LIVE_MS)
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at))
    .map((b) => {
      const rec = readStage(join(stageRoot(env), `${b.session}.json`));
      const run = rec?.route === 'start-work';
      return { session: b.session, state: b.state, lastSeen: b.at, ago: ago(now - Date.parse(b.at)), run, plan: run ? rec.plan ?? null : null };
    });
}

export function sessionsCommand({ cwd, env, flags, print }) {
  const list = liveSessions(cwd, env);
  if (flags.json) {
    print(JSON.stringify({ sessions: list }, null, 2));
    return 0;
  }
  if (!list.length) {
    print('No live LitMuse session in this project.');
    return 0;
  }
  print('LitMuse sessions in this project, newest first:');
  const width = Math.max(...list.map((s) => s.session.length)) + 2;
  for (const s of list) print(`  ${s.session.padEnd(width)}${s.ago.padEnd(9)} ${s.state.padEnd(6)}${s.run ? ` start-work ${s.plan ?? ''}`.trimEnd() : ''}`);
  return 0;
}
