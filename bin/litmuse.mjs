#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { install } from '../lib/install.mjs';
import { uninstall } from '../lib/uninstall.mjs';
import { doctor } from '../lib/doctor.mjs';
import { models } from '../lib/models.mjs';
import { packageVersion, PACKAGE_ROOT, stageState } from '../lib/bundle.mjs';
import { paths } from '../lib/paths.mjs';
import { installedPlugin, museVersion } from '../lib/muse.mjs';
import { LATEST_DOCTOR, LATEST_INSTALL, LATEST_UPDATE, checkUpdate } from '../lib/update-check.mjs';
import { newerThan } from '../plugin/hooks/lib/common.mjs';
import { agentFileState, projectBlockCommand, readAgentFileSetting } from '../lib/agent-file.mjs';
import { settingsCommand } from '../lib/settings.mjs';
import { buildCard } from '../lib/stage-card.mjs';
import { cardReason, cardText, watchCard } from '../lib/card-view.mjs';
import { styleCommand } from '../lib/style.mjs';
import { runRewindCli } from '../plugin/lib/rewind/collect.mjs';
import { extensionsCommand } from '../lib/extensions.mjs';
import { askPercent, askYesNo } from '../lib/ask.mjs';
import { markFor } from '../lib/mark.mjs';
import { cardsFor } from '../lib/install-cards.mjs';
import { AGENT_LINE, agentGuide } from '../lib/agent-guide.mjs';
import { NPX, parse } from '../lib/flags.mjs';
import { SnapshotError, restoreSnapshot } from '../plugin/hooks/lib/snapshot.mjs';
import { resolveProjectStateRoot } from '../plugin/hooks/lib/workflow-stack.mjs';
import { whyLines } from '../lib/why.mjs';
import { pruneLines, pruneReport } from '../plugin/hooks/lib/prune.mjs';
import { workflowCheckCommand, workflowStageCommand } from '../lib/workflow-cli.mjs';
import { sessionsCommand } from '../lib/sessions.mjs';
import { installedFolder, planHostRun } from '../lib/host-run.mjs';
import { inviteCommand } from '../lib/invite-cli.mjs';
import { evidenceCommand } from '../lib/evidence.mjs';
import { publicRead, publicReadLines } from '../plugin/lib/public-read.mjs';

const HELP = `LitMuse ${packageVersion()}: LitFamily workflows for Meta's Muse Code

Usage: litmuse <command> [options]
Are you an agent? Run ${NPX} install --agent

Commands
  install      Stage the plugin, install it into Muse at user scope, and offer the approvals; both also add
               the icon font for round ends when none is here (macOS, Linux)
  update       The same as install; your saved choices stay
  doctor       Check install state, every approval, skill enrollment, catalog bytes and overlaps
  status       Short version of doctor plus an update check; --card shows the live LIT card for this folder
               (add --watch to keep it open; q or Ctrl+C leaves)
  models       List the models and effort tiers your Muse catalog offers
  hud          Show the recommended /hud and /theme preset
  config       Show every setting, or change one: config <key> <value> (autonomy, agentFile, mark, look,
               motion, accent, appearance, band, notify, style, receiptGate, verifyNudge, parkPing,
               club, permissionMode, autoHandoff, autoHandoffDefault)
  evidence     [--tab criteria|lanes|gates] [--json]: read-only view of goal criteria, lanes and gates
  restore      <run id> [--exact]: put the project back as it was when a zero-touch run began (run it there)
  style        eli5 | asd-ste100 | off | status: the answer style LitMuse adds to every session
  rewind       What to do now (verdict card) [--lang ko|en] [--detail | --recap [id]] [--json] [--here]
               [--since 7d] [--max 12] [--session <id>]; "lit now" shows this card in a new session
  extensions   list | check | install | update | remove | prune-backups | prune-versions: the LitFamily
               extensions (decks to 3D scenes) as Muse user skills (litmuse extensions help; writes only with --yes)
  agent-file   project [--dir <path>]: add or refresh the marked LitFamily block in this repo's AGENTS.md
  public-read  <https url> [--json]: read one public page; a login wall or challenge is a STOP, never the text
  invite       [@id]: record who invited you, on this machine only (cosmetic club look; nothing is sent)
  sessions     The live LitMuse sessions in this project, newest first, and which one runs start-work (--json)
  workflow-check
               Is Muse ready for the lit workflows: plugin, hooks, agents approved (reads only; --json)
  workflow-stage
               <family> <stage> [--n N --total M --unit U --verdict name=pass --session ID]: the stage the
               card shows (main, research, loop); keeps no path, prompt or command
  prune        What Muse loads every session here, with token estimates and lines worth cutting (reads only; --json)
  path         Print the installed plugin folder (errors when LitMuse is not installed)
  run          [-- <muse args>]: start Muse after LitMuse is installed; --dry-run prints the command
  why          "<prompt>": which route a prompt takes, the rule that chose it and the skill plan (writes nothing)
  uninstall    Remove the plugin from Muse and the staged bundle
  help         This text

Options
  --dry-run    Show every destination and command; write nothing
  --yes, -y    Allow writes from a shell without a terminal (agents, CI)
  --approve    Approve the hooks and agents without asking (for scripts)
  --scope <s>  Muse install scope: user (default) or project
  --agent      Print the install guide for coding agents and stop
  --auto-handoff <p>  install, update: write a handoff note at this percent of context (1-99), or off; every project
  --permission-mode <m>  install, update: safe, balanced or yolo; prints the Muse flag for it (writes no Muse setting)
  --json       Machine-readable output (doctor, models)
  --no-agent-file  install: leave Muse's user rules file alone for this run
  --allow-downgrade  install: put this copy in place even when a newer LitMuse is installed
  --offline    Skip the npm update check
  --discard-modified  uninstall: also remove a bundle edited after install
  --exact      restore: also remove files made since the snapshot (kept in .litmuse/restored-over/)
  --from <p>   extensions: use this wjgoarxiv-skills clone instead of LitMuse's cached one
  --version    Print the version`;

const ask = askYesNo;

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
    return problem.startsWith('--dry-run') ? 64 : 2;
  }
  if (flags.version) {
    print(packageVersion());
    return 0;
  }
  if (command === 'extensions') return extensionsCommand({ args, flags, env, print, interactive, ask });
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
      return install({ env, flags, interactive, ask: cards?.ask ?? ask, askPercent, print, cards });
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
      return settingsCommand(args, { env, print });
    case 'agent-file':
      return projectBlockCommand(args, { cwd: process.cwd(), flags, print });
    case 'public-read': {
      const result = await publicRead(args.join(' '));
      print(flags.json ? JSON.stringify(result, null, 2) : publicReadLines(result).join('\n'));
      return result.pass ? 0 : result.status === 'invalid-input' ? 64 : 2;
    }
    case 'invite':
      return inviteCommand(args, { env, flags, print });
    case 'evidence':
      return evidenceCommand({ cwd: process.cwd(), env, flags, print });
    case 'sessions':
      return sessionsCommand({ cwd: process.cwd(), env, flags, print });
    case 'workflow-check':
      return workflowCheckCommand(env, flags, print);
    case 'workflow-stage':
      return workflowStageCommand(args, { cwd: process.cwd(), env, flags, print });
    case 'path': {
      const folder = installedFolder(env);
      if (!folder) {
        print(`LitMuse is not installed. Set it up with: ${LATEST_INSTALL}`);
        return 1;
      }
      print(folder);
      return 0;
    }
    case 'run': {
      const planned = planHostRun({ env, args, dryRun: Boolean(flags.dryRun) });
      for (const line of planned.lines) print(line);
      return planned.code;
    }
    case 'prune': {
      const report = pruneReport(process.cwd(), env);
      print(flags.json ? JSON.stringify(report, null, 2) : pruneLines(report).join('\n'));
      return 0;
    }
    case 'why': {
      const lines = whyLines(args.join(' '));
      if (!lines) {
        print('Usage: litmuse why "<prompt>" (shows the route; writes nothing)');
        return 2;
      }
      print(lines.join('\n'));
      return 0;
    }
    case 'restore': {
      const [runId, ...extra] = args;
      if (!runId || extra.length) {
        print('Usage: litmuse restore <run id> [--exact] (run it in the project folder; the run id is in the end report)');
        return 2;
      }
      try {
        const done = restoreSnapshot(resolveProjectStateRoot(process.cwd()), runId, { exact: Boolean(flags.exact) });
        print(`Restored ${done.restored} file${done.restored === 1 ? '' : 's'} from the snapshot of run ${runId}${flags.exact ? `; removed ${done.removed.length} made since` : ''}.`);
        if (done.saved_in) print(`What it replaced or removed first is kept in ${done.saved_in}.`);
        if (done.overwritten?.length) print(`Wrote over: ${done.overwritten.join(', ')}.`);
        if (done.kept_older?.length) print(`Left alone (older than the snapshot, or too large to save then): ${done.kept_older.join(', ')}.`);
        if (done.left_out?.length) print(`The snapshot leaves out: ${done.left_out.join(', ')}; a change or a delete in there cannot be undone.`);
        return 0;
      } catch (e) {
        if (!(e instanceof SnapshotError)) throw e;
        print(`restore: ${e.message}`);
        return 1;
      }
    }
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
        if (u.latest && newerThan(u.latest, packageVersion())) print(`update: ${u.latest} available (${LATEST_INSTALL})`);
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
