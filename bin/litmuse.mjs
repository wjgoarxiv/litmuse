#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { install } from '../lib/install.mjs';
import { uninstall } from '../lib/uninstall.mjs';
import { doctor } from '../lib/doctor.mjs';
import { models } from '../lib/models.mjs';
import { packageVersion, PACKAGE_ROOT, stageState } from '../lib/bundle.mjs';
import { paths } from '../lib/paths.mjs';
import { installedPlugin, museVersion } from '../lib/muse.mjs';
import { LATEST_DOCTOR, LATEST_INSTALL, LATEST_UPDATE, checkUpdate } from '../lib/update-check.mjs';
import { newerThan } from '../plugin/hooks/lib/common.mjs';
import { agentFileState, configCommand, readAgentFileSetting } from '../lib/agent-file.mjs';
import { buildCard } from '../lib/stage-card.mjs';
import { cardReason, cardText, watchCard } from '../lib/card-view.mjs';
import { styleCommand } from '../lib/style.mjs';
import { runRewindCli } from '../plugin/lib/rewind/collect.mjs';
import { extensionsCommand } from '../lib/extensions.mjs';
import { markFor } from '../lib/mark.mjs';
import { cardsFor } from '../lib/install-cards.mjs';
import { AGENT_LINE, agentGuide } from '../lib/agent-guide.mjs';
import { NPX, parse } from '../lib/flags.mjs';

const HELP = `LitMuse ${packageVersion()}: LitFamily workflows for Meta's Muse Code

Usage: litmuse <command> [options]
Are you an agent? Run ${NPX} install --agent

Commands
  install      Stage the plugin, install it into Muse at user scope, and offer the approvals
  update       The same as install; your saved choices stay
  doctor       Check install state, every approval, skill enrollment, catalog bytes and overlaps
  status       Short version of doctor plus an update check; --card shows the live LIT card for this folder
               (add --watch to keep it open; q or Ctrl+C leaves)
  models       List the models and effort tiers your Muse catalog offers
  hud          Show the recommended /hud and /theme preset
  config       agentFile on|off: the short LitFamily block in Muse's user rules file (acts at once)
  style        eli5 | asd-ste100 | off | status: the answer style LitMuse adds to every session
  rewind       What to do now (verdict card) [--lang ko|en] [--detail | --recap [id]] [--json] [--here]
               [--since 7d] [--max 12] [--session <id>]
  extensions   list | check | install | update | remove | prune-backups: the nine LitFamily extensions as Muse
               user skills (litmuse extensions help; writes only with --yes)
  uninstall    Remove the plugin from Muse and the staged bundle
  help         This text

Options
  --dry-run    Show every destination and command; write nothing
  --yes, -y    Allow writes from a shell without a terminal (agents, CI)
  --approve    Approve the hooks and agents without asking (for scripts)
  --scope <s>  Muse install scope: user (default) or project
  --agent      Print the install guide for coding agents and stop
  --round      install, update: add the icon font for round ends when no icon font is here (macOS, Linux)
  --glyphs <g> install, update: save the ends of pills and gauges: auto (default), round or square
  --json       Machine-readable output (doctor, models)
  --no-agent-file  install: leave Muse's user rules file alone for this run
  --offline    Skip the npm update check
  --discard-modified  uninstall: also remove a bundle edited after install
  --from <p>   extensions: use this wjgoarxiv-skills clone instead of LitMuse's cached one
  --version    Print the version`;

async function ask(question, { defaultYes = false } = {}) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = (await rl.question(question)).trim();
    return defaultYes ? !/^n/i.test(answer) : /^y(es)?$/i.test(answer);
  } finally {
    rl.close();
  }
}

async function main() {
  const { command, args, flags, problem } = parse(process.argv.slice(2));
  if (flags.agent) {
    process.stdout.write(agentGuide());
    return 0;
  }
  const env = process.env;
  const interactive = Boolean(process.stdin.isTTY && process.stdout.isTTY && !env.CI);
  const print = (line) => process.stdout.write(`${line}\n`);
  if (problem) {
    print(`${problem} Run litmuse --help for the list.`);
    return 2;
  }
  if (flags.version) {
    print(packageVersion());
    return 0;
  }
  if (command === 'extensions') return extensionsCommand({ args, flags, env, print });
  if (flags.help || command === 'help') {
    print(markFor({ env }));
    print(HELP);
    return 0;
  }
  switch (command) {
    case 'install':
    case 'update': {
      const cards = cardsFor({ env, flags });
      if (!cards) print(interactive || flags.json ? markFor({ env }) : `${markFor({ env })}${AGENT_LINE}\n`);
      // `update` asks the registry first, live: a newer release is fetched by npx, never by reinstalling this one.
      if (command === 'update') {
        const own = packageVersion();
        const note = flags.json ? () => {} : print;
        if (flags.offline) note(`update: did not check the registry (--offline); updating with the LitMuse ${own} this command carries.`);
        else {
          const u = await checkUpdate(env);
          if (u.latest && newerThan(u.latest, own)) {
            if (flags.json) print(JSON.stringify({ ok: false, latest: u.latest, running: own, next: LATEST_UPDATE }, null, 2));
            else {
              print(`update: npm has LitMuse ${u.latest}; this command is ${own}, so it installs nothing. Get the new one with:`);
              print(`  ${LATEST_UPDATE}`);
            }
            return 1;
          }
          if (u.latest) note(`update: npm has ${u.latest}; this command carries ${own}.`);
          else note(`update: did not check the registry (${u.error ?? (u.skipped ? 'checks are off' : 'no published version')}); updating with the LitMuse ${own} this command carries.`);
        }
      }
      // `install` goes on with the copy it carries, but a person who typed the plain npx line may be on an older one.
      if (command === 'install' && !flags.offline && !flags.json) {
        const u = await checkUpdate(env);
        if (u.latest && newerThan(u.latest, packageVersion())) print(`update: ${u.latest} available (${LATEST_INSTALL})`);
      }
      return install({ env, flags, interactive, ask: cards?.ask ?? ask, print, cards });
    }
    case 'uninstall':
      return uninstall({ env, flags, interactive, print, cards: cardsFor({ env, flags }) });
    case 'doctor':
      if (!flags.json) print(markFor({ env }));
      return doctor({ env, flags, print });
    case 'models':
      return models({ env, flags, print });
    case 'rewind':
      return runRewindCli(flags.json ? [...args, '--json'] : args, process.cwd(), { env });
    case 'hud':
      print(readFileSync(join(PACKAGE_ROOT, 'docs', 'hud-preset.md'), 'utf8'));
      return 0;
    case 'config':
      return configCommand(args, env, print);
    case 'style':
      return styleCommand(args, env, print);
    case 'status': {
      if (flags.card) {
        const card = buildCard({ cwd: process.cwd(), env });
        if (flags.json) {
          print(JSON.stringify(card, null, 2));
          return 0;
        }
        // /lit-status has the model run this through bash and repeat it, so the mark, the pill and the
        // scene appear only when a person's terminal is attached; --watch needs one too.
        if (flags.watch && process.stdout.isTTY && env.TERM !== 'dumb') return watchCard({ env, version: packageVersion() });
        print(cardText(card, { env, version: packageVersion() }));
        return 0;
      }
      const st = stageState(paths(env));
      const plugin = installedPlugin(env);
      print(`LitMuse ${packageVersion()} · host ${museVersion(env) ?? 'muse not found'}`);
      print(`bundle ${st.state}${st.version ? ` (${st.version})` : ''} · Muse plugin ${plugin ? `installed ${plugin.version ?? ''}`.trim() : 'not installed'}`);
      if (!flags.offline) {
        const u = await checkUpdate(env);
        if (u.latest && u.latest !== packageVersion()) print(`update: ${u.latest} available (${LATEST_INSTALL})`);
      }
      print(`agent file ${readAgentFileSetting(env).mode === 'off' ? 'off' : agentFileState({ path: paths(env).museRules, version: packageVersion() })}`);
      // One line on the status card of this terminal, so a card that is plain or missing is never a silent fallback.
      const why = cardReason({ env, stream: process.stdout });
      print(`card: ${why ? `plain, ${why}` : 'framed'}`);
      print(`Run \`${LATEST_DOCTOR}\` for every check.`);
      return 0;
    }
    default:
      print(`Unknown command: ${command}\n\n${HELP}`);
      return 2;
  }
}

main().then((code) => { process.exitCode = code ?? 0; }, (err) => {
  process.stderr.write(`litmuse: ${err.message}\n`);
  process.exitCode = 1;
});
