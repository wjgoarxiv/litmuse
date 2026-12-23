import { existsSync, realpathSync } from 'node:fs';
import { join, basename, dirname, resolve } from 'node:path';
import { paths } from './paths.mjs';
import { preflightDestinations, writeFileAtomic, copyFileAtomic } from './safe-write.mjs';
import { muse, museVersion, installedPlugin } from './muse.mjs';
import { stageState, stageBundle, packageVersion } from './bundle.mjs';
import { expectedApprovals, approvalStates } from './approvals.mjs';
import { agentFileAsks, agentFilePlan, installAgentFile } from './agent-file.mjs';
import { MOVED, movedSkill, installLine } from '../plugin/hooks/lib/moved.mjs';
import { SHELF, leftoverRuntime } from '../plugin/hooks/lib/extensions.mjs';
import { noticeHash, wasShown, recordShown } from './shown.mjs';
import { survey, findings, CLI, offerDeclined, packOffer, runPackOffer } from './extensions.mjs';
import { planRows } from './install-cards.mjs';
import { AGENT_LINE, AGENT_LINE_SHORT } from './agent-guide.mjs';
import { writeConfig } from './config.mjs';
import { addIconFont, iconFontPlan } from './icon-font.mjs';
import { roundEndsLine } from './glyphs.mjs';
import { LATEST_DOCTOR } from './update-check.mjs';
import { installPermissionLine } from './settings.mjs';
import { NPX, parseHandoffPercent } from './flags.mjs';
import { dialWords } from './install-cards.mjs';
import { userAutoHandoff } from '../plugin/hooks/lib/auto-handoff.mjs';
import { newerThan } from '../plugin/hooks/lib/common.mjs';

function remedy(state, detail, p) {
  const saved = `${p.stage}.saved-${new Date().toISOString().slice(0, 10)}`;
  if (state === 'symlinked') {
    const link = detail.split(' is a symbolic link')[0];
    return `Remove the link itself (the files it points to stay): rm "${link}" — then run install again.`;
  }
  if (state === 'foreign') return `LitMuse only replaces a bundle it wrote. Move that path aside: mv "${p.stage}" "${saved}" — then run install again.`;
  return `The installed bundle was edited after install. Keep your edits with: mv "${p.stage}" "${saved}" — or discard them with: npx @litfamily/litmuse uninstall --discard-modified. Then run install again.`;
}

// Edits inside a skill that became a LitFamily extension: this release ships only a stub there, so the place to keep
// customising it is the extension's own user-skill folder, which LitMuse never writes.
function extensionRemedy(changed = [], p) {
  const ids = Object.keys(MOVED).filter((id) => changed.some((rel) => rel.startsWith(`skills/${id}/`)));
  return ids.map((id) => {
    const userDir = join(dirname(p.museSettings), 'skills', id);
    return `${id} is now a LitFamily extension, and this LitMuse keeps only a short stub in its folder. After moving the bundle aside as above, install the extension (git clone ${SHELF}, then ${installLine(movedSkill(id))}) and carry your edits into ${userDir}, which LitMuse never writes.`;
  });
}

// The one line the end of install and update prints when the pack is not offered or not taken: the ten file-making
// skills are LitFamily extensions, and one command with a y/N adds them. The older notice in the hook library lists the
// manual lines; it stays for the first Muse session, since a change there makes Muse ask to approve every hook again.
const ONE_LINE = `The ten file-making skills (decks, documents, sheets, figures, design, video covers) are LitFamily extensions and are not installed. Add them any time: ${CLI} extensions install --all (it asks y/N).`;

// Printed from the CLI side. `missing` counts extensions that are not here yet; `lines` is the live count of folders to look at.
function extensionLines(env) {
  const sv = survey(env);
  const missing = sv.error ? 1 : sv.rows.filter((r) => r.state === 'absent' || r.state === 'record-only').length;
  const n = sv.error ? 0 : findings(sv).length;
  const lines = n ? [`  ${n} thing${n === 1 ? '' : 's'} in your extension folders need${n === 1 ? 's' : ''} a look: run \`${CLI} extensions check\`.`] : [];
  return { missing, lines };
}

function stamp() {
  return new Date().toISOString().replace(/[:.]/g, '-');
}

// Copies the Muse files that install and approval will rewrite. The credential file is never read or copied.
function backupHostFiles(p) {
  const saved = [];
  const at = stamp();
  for (const file of [p.museSettings, p.museInstalled]) {
    if (!existsSync(file)) continue;
    saved.push(copyFileAtomic(file, join(p.backups, `${basename(file)}.${at}.bak`)));
  }
  return saved;
}

function samePath(a, b) {
  const real = (x) => {
    try { return realpathSync(x); } catch { return resolve(x); }
  };
  return real(a) === real(b);
}

const counted = (list) => {
  const of = (kind, word) => {
    const n = list.filter((a) => a.kind === kind).length;
    return n ? [`${n} ${word}${n === 1 ? '' : 's'}`] : [];
  };
  return `${list.length} (${[...of('hook', 'hook'), ...of('agent', 'agent')].join(', ')})`;
};

// The auto handoff dial (a user-level default for every project): the words of its card and its plain question.
const DIAL_NOTE = 'When the chat fills up, LIT writes a handoff note so nothing is lost. At how much context?';
const DIAL_HOST = 'LitMuse cannot start a compaction in Muse, so at that point the model writes the handoff note and reminds you to type /compact.';
const DIAL_SUGGEST = 40;

// `font` carries test doubles for addIconFont; `askPercent` is the plain percent question (null: a terminal without cards is not asked).
export async function install({ env = process.env, flags = {}, interactive = false, ask, askPercent = null, print = console.log, cards = null, tty = Boolean(process.stdout.isTTY), font = {} }) {
  const p = paths(env);
  const version = packageVersion();
  const scope = flags.scope || 'user';
  // With cards, these lines are drawn as rows and panels instead.
  const plain = cards ? () => {} : print;
  let stage = 'Check';
  const fail = (what, ...notes) => {
    if (cards) {
      cards.panel({
        title: 'INSTALL STOPPED', bad: true,
        sections: [{ rows: [
          { mark: 'fail', label: 'Stage', value: stage }, { mark: 'fail', label: 'Reason', value: what },
          { mark: 'note', label: 'Next', value: notes.length ? 'the lines below' : 'fix this, then run the install again' },
        ] }],
      });
      if (notes.length) print('');
      for (const line of notes) print(line);
    } else for (const line of [`FAIL ${what}`, ...notes]) print(line);
    return 1;
  };
  const section = (heading, lines) => {
    if (cards) {
      cards.text(heading, lines);
      return;
    }
    print('');
    print(heading);
    for (const line of lines) print(line);
  };
  plain(`LitMuse ${version} installer for Muse Code`);
  cards?.intro(`Installs into ${p.data}. Your Muse settings are backed up first.`);

  const major = Number(process.versions.node.split('.')[0]);
  if (major < 20) {
    return fail(`Node.js ${process.versions.node} is too old; LitMuse needs Node.js 20 or newer.`);
  }
  const mv = museVersion(env);
  if (!mv) {
    return fail('muse was not found on PATH. Install Muse Code first (https://dev.meta.ai/docs/muse-code), sign in once, then run this again.');
  }
  plain(`Host: ${mv}`);

  // The dial: `--auto-handoff <percent|off>` sets it, a person at a terminal is asked, anything else leaves it alone.
  const dialFlag = flags.autoHandoff === undefined ? undefined : parseHandoffPercent(flags.autoHandoff);
  if (flags.autoHandoff !== undefined && dialFlag === undefined) return fail('--auto-handoff takes a percent from 1 to 99, or off. Nothing was changed.');
  const dialNow = userAutoHandoff(env);
  const dialStart = dialNow.state === 'on' ? dialNow.percent : null;
  const dialSays = dialStart === null ? 'off' : `${dialStart}%`;
  const asksDial = flags.autoHandoff === undefined && interactive && !flags.yes && !flags.json && !flags.dryRun && (cards ? typeof cards.dial === 'function' : typeof askPercent === 'function');

  const st = preflightDestinations(p) ?? stageState(p);
  if (['symlinked', 'foreign', 'modified'].includes(st.state)) {
    return fail(
      `destination ${st.state}: ${st.detail}`,
      remedy(st.state, st.detail, p),
      ...(st.state === 'modified' ? extensionRemedy(st.changed, p) : []),
      'No files written.',
    );
  }

  const existing = installedPlugin(env);
  const existingSource = existing?.source?.path;
  if (existingSource && !samePath(existingSource, p.stage)) {
    return fail(
      `Muse already has LitMuse ${existing.version ?? ''} installed from ${existingSource}.`.replace('  ', ' '),
      `This installer manages the copy in ${p.stage}. Remove the other one first with: muse plugins remove litmuse (this also clears its approvals), then run install again.`,
      'No files written.',
    );
  }
  // `npx` without a version can run an old global copy; it must not quietly replace a newer install.
  const newer = [st.version, existing?.version].find((v) => v && newerThan(v, version));
  if (newer && !flags.allowDowngrade) {
    return fail(
      `this copy is LitMuse ${version}, older than the installed ${newer}.`,
      `Get the newest with: ${NPX} install`,
      `To go back to ${version} on purpose, add --allow-downgrade.`,
      'No files written.',
    );
  }
  const installArgs = existing ? ['plugins', 'update', 'litmuse', '--json'] : ['plugins', 'install', p.stage, '--scope', scope, '--json'];
  const approvals = expectedApprovals();
  // The icon font comes with the install and the update: no flag, no question. The plan names it only when it will add one.
  const fontPlan = iconFontPlan({ env, ...font });

  const plan = [
    ['bundle', `${p.stage}${st.state === 'owned' ? ` (replaces LitMuse ${st.version})` : ''}`],
    ['backups', `${p.backups} (Muse settings.json and installed.json, when present)`],
    ['receipt', p.receipt],
    ['rules file', agentFilePlan({ env, flags })],
    ...(fontPlan.startsWith('add ') ? [['icon font', fontPlan]] : []),
    ...(dialFlag !== undefined ? [['handoff', `save ${dialWords(dialFlag)} for every project in ${p.config}`]] : asksDial ? [['handoff', `asks you (now ${dialSays}); the answer is saved for every project in ${p.config}`]] : []),
    ['muse', `muse ${installArgs.join(' ')}`],
    ['approvals', `up to ${approvals.length} capabilities may need your approval in Muse (hooks and agents):`],
  ];
  if (cards) {
    cards.panel({
      title: `LitMuse ${version} install plan`,
      hints: [AGENT_LINE, AGENT_LINE_SHORT],
      sections: [{ rows: planRows([['Host', mv], ...plan.map(([label, value]) => [label[0].toUpperCase() + label.slice(1), value]).slice(0, -1), ['Approvals', `up to ${counted(approvals)}`]]) }],
    });
  } else {
    print('');
    print('Plan');
    for (const [label, value] of plan) print(`  ${label.padEnd(12)}${value}`);
    for (const a of approvals) print(`    ${a.id}`);
  }

  if (flags.dryRun) {
    print('');
    print('Dry run: no files written and no Muse command that changes state was run.');
    return 0;
  }
  if (!interactive && !flags.yes) {
    print('');
    print('No files written: this shell has no terminal. Rerun with --yes to install; the capabilities above then wait for approval, and the commands are printed.');
    return 0;
  }

  const previous = st.state === 'owned' ? st.version : existing?.version;
  const leftovers = [leftoverRuntime(p.data)].filter((d) => existsSync(d));
  // The pack offer is asked only by a person at a terminal: --yes, --json and a run with no terminal never ask.
  const offer = interactive && ask && !flags.yes && !flags.json ? packOffer({ env, flags }) : null;
  const asksPack = Boolean(offer?.ids.length);

  const written = [];
  const steps = cards?.work(`Installing LitMuse ${version}`, 'Install steps', [
    ['Backups', 'save your Muse settings'], ['Bundle', 'copy the plugin bundle'], ['Validate', 'muse plugins validate'], ['Muse', `muse plugins ${existing ? 'update' : 'install'}`],
  ]);
  const step = (name) => {
    stage = name;
    steps?.next();
  };
  const stopped = (...told) => {
    steps?.fail();
    return fail(...told);
  };
  step('Backups');
  written.push(...backupHostFiles(p));
  step('Bundle');
  stageBundle(p);
  written.push(p.stage);

  step('Validate');
  const validation = muse(env, ['plugins', 'validate', p.stage, '--json']);
  const diagnostics = validation.json?.diagnostics ?? [];
  if (!validation.ok || validation.json?.valid !== true || diagnostics.length) {
    return stopped(
      'muse plugins validate rejected the bundle:',
      ...diagnostics.map((d) => `  ${d.code ?? 'diagnostic'}: ${d.message ?? JSON.stringify(d)}`),
      ...(diagnostics.length ? [] : [`  ${validation.stderr.trim() || validation.stdout.trim()}`]),
      'Muse was left unchanged.',
    );
  }

  step('Muse');
  const result = muse(env, installArgs);
  if (!result.ok) {
    return stopped(`${result.command} exited ${result.status}:`, `  ${(result.stderr || result.stdout).trim().split('\n').slice(0, 6).join('\n  ')}`);
  }
  const cachePath = result.json?.installed?.cache_path;
  written.push(p.museInstalled);
  if (cachePath) written.push(cachePath);
  const installed = existing
    ? `LitMuse ${version} is updated in Muse from ${p.stage}. Skills and commands are active now.`
    : `LitMuse ${version} is installed in Muse at ${scope} scope. Skills and commands are active now.`;
  plain('');
  plain(`Installed: ${installed}`);
  steps?.done();
  // C14: only the user's own pick is saved, and only Muse's flag for it is printed; no Muse setting is written.
  const permission = installPermissionLine(env, flags.permissionMode);
  if (permission) print(permission);

  let states = approvalStates(muse(env, ['plugins', 'inspect', 'litmuse', '--json']).json);
  const pending = states.filter((s) => s.status !== 'trusted_enabled');
  const named = (s) => `  ${s.id}  (${s.what})`;
  const asksApproval = pending.length > 0 && !flags.approve && !flags.yes && interactive && Boolean(ask);
  const questions = Number(asksApproval) + Number(agentFileAsks({ env, flags, interactive, ask, version })) + Number(asksDial);
  const total = questions + Number(asksPack);
  if (pending.length) {
    let approve = Boolean(flags.approve);
    const decided = approve;
    if (!decided && !(cards && asksApproval)) {
      section(`Muse runs plugin hooks and agents only after you approve them (an update re-arms the agent approvals, and the hook approvals whenever hook code changed). ${pending.length} are waiting:`, pending.map(named));
    }
    if (asksApproval) {
      approve = await ask(`Approve these ${pending.length} LitMuse capabilities now? [y/N] `, {
        card: {
          tag: `LIT 1/${total}`,
          title: 'Approvals',
          note: `Muse runs plugin hooks and agents only after you approve them. Yes approves these ${counted(pending)} now; No prints the commands for later.`,
          yes: `approve ${pending.length}`,
          no: 'not now',
          list: { hint: `l list all ${pending.length}`, heading: `${pending.length} LitMuse capabilities are waiting`, lines: pending.map((s) => (s.kind === 'hook' ? named(s) : `  ${s.id}`)) },
        },
      });
    }
    if (approve) {
      if (decided) {
        plain('');
        plain(`Approving ${pending.length} LitMuse capabilities...`);
      }
      const failed = [];
      for (const s of pending) {
        const r = muse(env, ['plugins', 'approve', s.id, '--json']);
        if (!r.ok) failed.push(`${s.id}: ${(r.stderr || r.stdout).trim().split(/\r?\n/)[0]}`);
      }
      written.push(`${p.museSettings} (runtime_capabilities for litmuse)`);
      for (const f of failed) {
        if (cards) cards.row('fail', 'Approve', f);
        else print(`  FAIL approve ${f}`);
      }
      states = approvalStates(muse(env, ['plugins', 'inspect', 'litmuse', '--json']).json);
      const byId = new Map(states.map((s) => [s.id, s]));
      const approved = pending.filter((s) => byId.get(s.id)?.status === 'trusted_enabled');
      const still = states.filter((s) => s.status !== 'trusted_enabled');
      if (approved.length) {
        if (cards) cards.row('done', 'Approved', counted(approved));
        else section(`Approved ${approved.length} LitMuse capabilities:`, approved.map(named));
      }
      // With cards, the closing card and the commands after it say what is left.
      if (!cards && still.length) section(`${still.length} are still waiting:`, still.map(named));
      else if (!cards) print('No capabilities are still waiting for approval.');
    } else if (!cards) {
      section(flags.yes ? 'Approval needed. The person who uses Muse runs these when ready:' : 'Approval needed. Run these when you are ready (or rerun install with --approve):', pending.map((s) => `  muse plugins approve ${s.id}`));
    }
  }

  plain('');
  let rules = null;
  const rulesRow = (line) => {
    const value = line.replace('AGENT_FILE: ', '');
    rules = { mark: /^(created|updated|unchanged)/.test(value) ? 'done' : /^(off|skipped)/.test(value) ? 'note' : 'warn', label: 'Rules file', value };
  };
  written.push(...await installAgentFile({
    env, flags, interactive, ask, print: cards ? rulesRow : print, version, backupDir: p.backups, tag: `LIT ${questions - Number(asksDial)}/${total}`,
  }));

  const told = (mark, label, word, value) => (cards ? cards.row(mark, label, value) : print(`${word}: ${value}`));
  // The dial: asked with its card, or one plain question; a flag skips both. Only a changed value is written, and a saved
  // value that does not add up is replaced by the answer.
  let handoff = null;
  if (dialFlag !== undefined || asksDial) {
    let picked = dialFlag;
    if (asksDial) {
      picked = cards
        ? await cards.dial({ tag: `LIT ${questions}/${total}`, title: 'Auto handoff', note: DIAL_NOTE, host: DIAL_HOST, start: dialStart, suggest: DIAL_SUGGEST })
        : await askPercent(`Auto handoff: at how much context should LIT write a handoff note? 1-99 or off${dialStart === null ? ` (${DIAL_SUGGEST} is a good start)` : ''} [${dialSays}] `, { current: dialStart });
    }
    const words = `${dialWords(picked)}${picked === null ? '' : ' for every project'}`;
    if (picked === dialStart && dialNow.state !== 'invalid') {
      if (!cards) print(`AUTO_HANDOFF: ${words} (unchanged)`);
      else if (!asksDial) cards.row('done', 'Auto handoff', `${words} (unchanged)`);
      handoff = { value: picked, unchanged: true };
    } else {
      try {
        written.push(writeConfig(env, { autoHandoffDefault: picked === null ? 'off' : picked }));
        if (!(cards && asksDial)) told('done', 'Auto handoff', 'AUTO_HANDOFF', words);
        handoff = { value: picked };
      } catch (e) {
        told('fail', 'Auto handoff', 'AUTO_HANDOFF', `not saved (${e.message})`);
      }
    }
  }
  // One line, only when something happened. A failed or offline download never fails the install.
  let fontWhy = null;
  const added = await addIconFont({ env, ...font });
  written.push(...added.written);
  if (added.status === 'failed') fontWhy = added.why;
  if (added.status === 'added') told('done', 'Icon font', 'ICON_FONT', `added ${added.written[0]}`);
  else if (added.status === 'failed') told('warn', 'Icon font', 'ICON_FONT', `not installed (${added.why})`);
  const ends = roundEndsLine({ env, tty, fontWhy, platform: font.platform, iconFont: font.hasFont });

  // The pack offer: one y/N in place of the command list. A No is kept in LitMuse's own state; a failed install prints
  // its real error and is never reported installed.
  const offered = asksPack ? await runPackOffer({ env, flags, offer, ask, print, plain, tag: `LIT ${total}/${total}` }) : null;
  const left = states.filter((s) => s.status !== 'trusted_enabled').length;
  // A new version (or a first install) arms the one-time notice for the next Muse session; a same-version reinstall
  // leaves whatever the last one armed.
  // A person who just answered the offer has been told; the first-session relay would list the manual lines again.
  if (previous !== version && !(offered === 'yes' || offered === 'no' || offer?.declined)) {
    writeFileAtomic(p.notice, `${JSON.stringify({ version, pending: true, leftovers })}\n`);
    written.push(p.notice);
  }

  writeFileAtomic(p.receipt, `${JSON.stringify({
    product: 'litmuse', version, scope, installedAt: new Date().toISOString(), host: mv,
    written, approvals: states.map((s) => ({ id: s.id, status: s.status })),
  }, null, 2)}\n`);
  written.push(p.receipt);

  plain('');
  plain('Written:');
  for (const w of written) plain(`  ${w}`);
  plain('');
  if (cards) {
    const names = new Map([
      [p.stage, 'Bundle'], [p.museInstalled, 'Muse plugin list'], [cachePath, 'Muse copy'], [p.museRules, 'Rules file'], [p.notice, 'First-run note'], [p.receipt, 'Receipt'], [p.config, 'Config'], [p.iconFont, 'Icon font list'],
    ]);
    const nameOf = (path) => names.get(path) ?? (path.startsWith(p.backups) ? 'Backup' : /SymbolsNerdFont/.test(path) ? 'Icon font' : 'Muse settings');
    const waiting = states.filter((s) => s.status !== 'trusted_enabled');
    cards.panel({
      title: `LitMuse ${version} is installed`,
      sections: [
        { head: 'Installed', rows: [
          { label: 'Muse plugin', value: `${existing ? 'updated' : `installed at ${scope} scope`}; skills and commands are active now` },
          ...written.filter((path) => path !== p.museRules).map((path) => ({ label: nameOf(path), value: path })),
          ...(rules ? [rules] : []),
          ...(handoff && !handoff.unchanged ? [{ label: 'Auto handoff', value: `${dialWords(handoff.value)}${handoff.value === null ? '' : ' for every project'}` }] : []),
          left === 0 ? { label: 'Approvals', value: 'every hook and agent is approved' } : { mark: 'warn', label: 'Approvals', value: `${counted(waiting)} still to approve; the commands are below` },
        ] },
        { head: 'Next', rows: planRows([
          ...(left ? [['Approve', 'run the commands below']] : []),
          ['Restart', 'quit Muse if it is open, then start it again'],
          ['Start', 'open Muse in a project and begin a prompt with lit'], ['Check', LATEST_DOCTOR],
        ]) },
      ],
    });
    if (left) cards.text(flags.yes ? 'Approval needed. The person who uses Muse runs these when ready:' : 'Approval needed. Run these when you are ready (or rerun install with --approve):', waiting.map((s) => `    muse plugins approve ${s.id}`));
  }
  const { missing, lines: liveLines } = extensionLines(env);
  // The text is printed once per machine; the live count of folders to look at always is.
  const noticeLines = [];
  if (offered !== 'yes' && missing) noticeLines.push(ONE_LINE);
  for (const dir of leftovers) noticeLines.push(`An earlier LitMuse set up engines for the extensions in ${dir}. Nothing reads that folder now (an extension you install sets up its own engines), so delete it to free the space.`);
  const hash = noticeHash(noticeLines.join('\n'));
  const shownBefore = wasShown(p.shown, hash);
  if (noticeLines.length && !shownBefore) {
    if (cards) cards.text('LitFamily extensions', [...noticeLines, ...liveLines]);
    else for (const line of noticeLines) print(noticeLines.length === 1 || line === ONE_LINE ? `LitFamily extensions: ${line}` : `  ${line}`);
    if (!cards) for (const line of liveLines) print(line);
    recordShown(p.shown, hash);
  } else if (liveLines.length) {
    if (cards) cards.text('LitFamily extensions', liveLines);
    else for (const line of liveLines) print(line);
  }
  if (cards) cards.line(ends);
  else {
    print('');
    print('Restart: quit Muse if it is open, then start it again, so it loads this LitMuse.');
    print(left === 0
      ? `Status: Ready. Start Muse in a project and begin a prompt with \`lit\`. Check any time with \`${LATEST_DOCTOR}\`.`
      : `Status: installed, approval needed for ${left} capabilities. Run the commands above, then \`${LATEST_DOCTOR}\`.`);
    print(ends);
  }
  return 0;
}
