// C05 `litmuse invite [@id] [--json]`: bare prints the line to share; with an id it records the first inviter locally.
import { inviteLines, readInvite, recordInvite } from '../plugin/hooks/lib/invite.mjs';

export function inviteCommand(args, { env, flags, print }) {
  const [id, ...extra] = args;
  if (!id) {
    const rec = readInvite(env);
    if (flags.json) print(JSON.stringify({ inviter: rec?.inviter ?? null, recordedAt: rec?.recordedAt ?? null }));
    else {
      print(rec ? `Invited by ${rec.inviter} (kept on this machine).` : 'No inviter recorded.');
      print('To invite a friend, ask them to type this whole prompt in Muse: lit invite @<your-github-id>');
    }
    return 0;
  }
  const result = extra.length ? { status: 'invalid', inviter: null, reason: 'one id only' } : recordInvite(id, env);
  if (flags.json) print(JSON.stringify(result));
  else for (const line of inviteLines(result)) print(line);
  return result.status === 'invalid' ? 2 : result.status === 'failed' ? 1 : 0;
}
