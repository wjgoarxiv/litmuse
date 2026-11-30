#!/usr/bin/env node
// A stand-in for Muse, for test/qa-muse-host.test.mjs. Interactive, it draws the idle screen of the real host (header, an
// /upgrade notice, the input line, the status row), runs LitMuse's real hooks for each typed prompt and writes what they
// printed, and an assistant message, to a Muse-shaped session log. `exec` does the same once and exits.
// FAKE_MUSE_MODE: idle (default; the model answers), silent (hooks run, no model answer, no error), trust (a trust prompt
// with choices instead of the idle input), refuse (the 402 billing error on screen), fail429 (another model failure on
// screen), billing (`exec` ends with the 402 error), menu (typing a slash opens a menu of choices).
// Every byte typed into it goes to FAKE_MUSE_KEYLOG.
import { appendFileSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SID = 'fake-tui-1';
const HOOKS = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'plugin', 'hooks');
const mode = process.env.FAKE_MUSE_MODE ?? 'idle';
const args = process.argv.slice(2);

const hook = (name, payload) => spawnSync(process.execPath, [join(HOOKS, `${name}.mjs`)], { input: JSON.stringify(payload), cwd: process.cwd(), encoding: 'utf8', env: process.env });
const logLine = (record) => {
  const dir = join(process.env.XDG_DATA_HOME, 'muse', 'sessions', '2026', '11', '30', SID);
  mkdirSync(dir, { recursive: true });
  appendFileSync(join(dir, 'session.jsonl'), `${JSON.stringify(record)}\n`);
};
const say = (text) => logLine({ payload: { text } });
const answer = () => { if (mode !== 'silent' && mode !== 'refuse' && mode !== 'fail429') logLine({ payload: { kind: 'assistant_message_committed', text: 'done' } }); };

// One prompt through the hooks, as the host would send it.
function turn(prompt) {
  const r = hook('user-prompt-submit', { hook_event_name: 'UserPromptSubmit', prompt, session_id: SID, turn_id: 't1', cwd: process.cwd() });
  if (r.stdout.trim()) say(JSON.parse(r.stdout).hookSpecificOutput.additionalContext);
  answer();
  hook('stop', { hook_event_name: 'Stop', session_id: SID, cwd: process.cwd(), turn_id: 't1' });
}

if (args[0] === '--version') { console.log('Muse Code 1.4.99'); process.exit(0); }
if (args[0] === 'exec') {
  process.stdout.write(`${JSON.stringify({ stream: { id: SID } })}\n`);
  if (mode === 'billing') {
    process.stderr.write('run ended with Failed: API error 402 [request_id=x]: Billing verification failed. Billing Issue.\n');
    process.exit(1);
  }
  turn(args.at(-1));
  hook('session-end', { hook_event_name: 'SessionEnd', session_id: SID, cwd: process.cwd() });
  process.exit(0);
}

let typed = '';
let tokens = 0;
let note = '';
const failure = {
  refuse: '◆ model failed: API error 402 [request_id=x]: Billing verification failed. Billing\n  Issue. To use this API key, your team needs to resolve a billing issue first. (billing_error)',
  fail429: '◆ model failed: API error 429 [request_id=x]: Too many requests. (rate_limit_error)',
};
const draw = () => {
  if (mode === 'trust') {
    process.stdout.write('\u001b[2J\u001b[HDo you trust the files in this folder?\n\u001b[36m❯ 1. Yes, trust this folder\u001b[0m\n  2. No, exit\n');
    return;
  }
  const rule = '─'.repeat(100);
  const menu = mode === 'menu' && typed.startsWith('/') ? '  /exit      Leave Muse Code\n  /export    Export this session\n' : '';
  process.stdout.write(`\u001b[2J\u001b[H\n  Muse Code 1.4.99\n\n  Skills: 3 loaded\n${note}\nStart building with a monthly plan · /upgrade (https://example.invalid/upgrade)\n── Hold alt(option)+v to talk ${rule}\n❯ ${typed}\n${rule}\n${menu}  fake-model · xhigh · …/ws · Auto-review · ctx — · tokens ${tokens} · ~$0.00            Vim INSERT\n`);
};

function submit(text) {
  if (text === '/exit') {
    hook('session-end', { hook_event_name: 'SessionEnd', session_id: SID, cwd: process.cwd() });
    process.stdout.write('bye\n');
    process.exit(0);
  }
  turn(text);
  tokens += 10;
  note = failure[mode] ?? (mode === 'silent' ? '' : ' reply: done');
}

process.stdin.setRawMode(true);
process.stdin.on('data', (chunk) => {
  if (process.env.FAKE_MUSE_KEYLOG) appendFileSync(process.env.FAKE_MUSE_KEYLOG, `${JSON.stringify(String(chunk))}\n`);
  if (mode === 'trust') return;
  for (const ch of String(chunk)) {
    if (ch === '\r') { const text = typed; typed = ''; submit(text); } else typed += ch;
  }
  draw();
});
draw();
