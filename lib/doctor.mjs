import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { findOnPath, pickPython } from '../plugin/lib/host-process.mjs';
import { MOVED, movedSkill } from '../plugin/hooks/lib/moved.mjs';
import { leftoverRuntime } from '../plugin/hooks/lib/extensions.mjs';
import { paths } from './paths.mjs';
import { muse, museVersion, installedPlugin } from './muse.mjs';
import { stageState, packageVersion, PLUGIN_DIR, PACKAGE_ROOT } from './bundle.mjs';
import { approvalStates } from './approvals.mjs';
import { LATEST_DOCTOR, LATEST_INSTALL, LATEST_UPDATE, checkUpdate } from './update-check.mjs';
import { agentFileRow } from './agent-file.mjs';
import { survey, findings, CLI, TOTAL } from './extensions.mjs';
import { roundEndsLine } from './glyphs.mjs';
import { officialBuildLinesForFile } from './official-build.mjs';
import { autoHandoffState } from '../plugin/hooks/lib/auto-handoff.mjs';
import { newerThan } from '../plugin/hooks/lib/common.mjs';

const CATALOG_CAP = 32 * 1024;

// Built from the skill folders, independently of the manifest that Muse reads, so a skill missing from the
// manifest shows up as missing in Muse.
export function expectedSkillIds(dir = PLUGIN_DIR) {
  const root = join(dir, 'skills');
  return readdirSync(root).filter((d) => existsSync(join(root, d, 'SKILL.md'))).sort().map((d) => `plugin:litmuse:${d}`);
}

// Host binaries the skills call; a missing one is reported, never installed. A spec is found when every `all` program
// is on PATH, or an `any` program is, or one of `files` exists, or its `env` variable is set. PATH is searched without
// a shell so the same specs work with PATHEXT on Windows. The office, film and figure tools left with the skills that
// moved to wjgoarxiv-skills.
export const RUNTIMES = [
  { label: 'python3', python: true, fix: 'install Python 3.10 to 3.14 (python.org or your package manager)', skills: 'autoresearch' },
  { label: 'Chrome or Chromium', env: 'CHROME_PATH', files: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'], any: ['google-chrome', 'chromium', 'chromium-browser'], fix: 'install Google Chrome or Chromium, or set CHROME_PATH', skills: 'browser-drive' },
  { label: 'ast-grep', any: ['ast-grep', 'sg'], fix: 'npm i -g @ast-grep/cli', skills: 'structural-search' },
];

export function runtimeFound(spec, { env = process.env, platform = process.platform, exists } = {}) {
  const look = (name) => findOnPath(name, { env, platform, ...(exists ? { exists } : {}) });
  if (spec.python) {
    return pickPython(undefined, { env }).ok;
  }
  if (spec.all) return spec.all.every((name) => look(name));
  const fileExists = exists ?? existsSync;
  return Boolean((spec.env && env[spec.env]) || (spec.files ?? []).some((file) => fileExists(file)) || (spec.any ?? []).some((name) => look(name)));
}

function runtimeRows(env) {
  return RUNTIMES.map((r) => (runtimeFound(r, { env })
    ? { status: 'INFO', label: `runtime ${r.label}`, detail: 'found' }
    : { status: 'INFO', label: `runtime ${r.label}`, detail: `missing (used by ${r.skills})`, fix: r.fix }));
}

function baseName(skill) {
  return String(skill.name ?? skill.id ?? '').replace(/^plugin:[^:]+:/, '').replace(/^bundled:/, '');
}

export async function doctor({ env = process.env, flags = {}, print = console.log }) {
  const p = paths(env);
  let ownVersion = '';
  try { ownVersion = packageVersion(); } catch { /* a missing package.json must not take doctor down */ }
  const rows = [];
  const add = (status, label, detail, fix) => rows.push({ status, label, detail, ...(fix ? { fix } : {}) });

  add('PASS', 'node', process.versions.node);
  const mv = museVersion(env);
  if (!mv) add('FAIL', 'muse', 'not found on PATH', 'install Muse Code: https://dev.meta.ai/docs/muse-code');
  else add('PASS', 'muse', mv);

  const st = stageState(p);
  if (st.state === 'owned') add('PASS', 'bundle', `${p.stage} (LitMuse ${st.version}, unmodified)`);
  else if (st.state === 'absent') add('FAIL', 'bundle', 'not installed', LATEST_INSTALL);
  else if (st.state === 'modified') add('FAIL', 'bundle', `modified: ${st.detail}`, `keep edits: mv "${p.stage}" "${p.stage}.saved"; or discard: npx @litfamily/litmuse uninstall --discard-modified; then install`);
  else add('FAIL', 'bundle', `${st.state}: ${st.detail}`, `move it aside: mv "${p.stage}" "${p.stage}.saved"; then ${LATEST_INSTALL}`);

  const plugin = mv ? installedPlugin(env) : null;
  if (mv && !plugin) add('FAIL', 'plugin', 'LitMuse is not installed in Muse', LATEST_INSTALL);
  if (plugin) {
    if (plugin.enabled === false) add('FAIL', 'plugin', 'installed but disabled', 'muse plugins enable litmuse');
    // An installed plugin newer than the command running is not out of date: only the command is, and `update` never goes back.
    else if (plugin.version && ownVersion && newerThan(plugin.version, ownVersion)) add('WARN', 'plugin', `Muse has LitMuse ${plugin.version}, newer than the litmuse command running now (${ownVersion}); nothing to update, run the commands as ${LATEST_DOCTOR}`, LATEST_DOCTOR);
    else if (plugin.version && ownVersion && plugin.version !== ownVersion) add('WARN', 'plugin', `Muse has LitMuse ${plugin.version}; the litmuse command running now is ${ownVersion}; run ${LATEST_UPDATE}`, LATEST_UPDATE);
    else add('PASS', 'plugin', `litmuse ${plugin.version ?? ''} installed and enabled`.trim());

    for (const s of approvalStates(muse(env, ['plugins', 'inspect', 'litmuse', '--json']).json)) {
      if (s.status === 'trusted_enabled') add('PASS', s.label, 'approved');
      else if (s.status === 'review_needed') add('APPROVAL NEEDED', s.label, `run: muse plugins approve ${s.id}`, `muse plugins approve ${s.id}`);
      else add('FAIL', s.label, `${s.status}${s.diagnostic ? `: ${JSON.stringify(s.diagnostic)}` : ''}`, `muse plugins approve ${s.id}`);
    }

    const list = muse(env, ['skills', 'list', '--json']).json?.skills ?? [];
    const expected = expectedSkillIds();
    const present = new Map(list.map((s) => [s.id, s]));
    const missing = expected.filter((id) => present.get(id)?.activation !== 'on');
    if (missing.length) add('FAIL', 'skills', `${expected.length - missing.length}/${expected.length} enrolled; missing or off: ${missing.join(', ')}`, LATEST_INSTALL);
    else add('PASS', 'skills', `${expected.length}/${expected.length} enrolled`);

    const bytes = (s) => s.context_cost?.startup_bytes ?? 0;
    const ours = list.filter((s) => String(s.id).startsWith('plugin:litmuse:')).reduce((n, s) => n + bytes(s), 0);
    const whole = list.filter((s) => s.activation === 'on').reduce((n, s) => n + bytes(s), 0);
    add('INFO', 'catalog', `LitMuse descriptions ${ours} B for ${expected.length} skills; whole catalog ${whole} B of ${CATALOG_CAP} B`);
    if (whole > CATALOG_CAP) {
      add('WARN', 'catalog', 'over the 32 KB cap: Muse keeps bundled descriptions, fills plugin descriptions in id order while they fit, and shortens the rest to id and path, so some LitMuse descriptions may be shortened; lit routes still load every LitMuse skill by id');
    }

    const ourIds = new Set(expected.map((id) => id.replace('plugin:litmuse:', '')));
    for (const s of list) {
      if (s.scope !== 'user' && s.scope !== 'project') continue;
      const moved = s.scope === 'user' ? Object.keys(MOVED).map(movedSkill).find((m) => m.installs === baseName(s)) : null;
      if (moved) add('INFO', 'moved', `${baseName(s)} (${s.path}) is the wjgoarxiv-skills copy; the LitMuse ${moved.id} stub hands over to it`);
      else if (ourIds.has(baseName(s))) add('WARN', 'overlap', `personal skill ${baseName(s)} (${s.path}) shares a name with a LitMuse skill; LitMuse routes load plugin:litmuse:${baseName(s)}`);
      if (/\.claude\/plugins\//.test(String(s.path)) || /litclaude/i.test(`${s.id} ${s.path}`)) {
        add('WARN', 'overlap', `${s.path} comes from another tool's plugin folder; LitMuse steers lit routes to its own skills`);
      }
    }
  }

  if (mv) {
    const sv = survey(env);
    if (!sv.error) {
      const n = findings(sv).length;
      const installed = sv.rows.filter((r) => r.state === 'installed').length;
      if (n) add('WARN', 'extensions', `${installed} of ${TOTAL} installed; ${n} thing${n === 1 ? '' : 's'} to look at; run ${CLI} extensions check`, `${CLI} extensions check`);
      else add('INFO', 'extensions', `${installed} of ${TOTAL} installed, nothing to fix (${CLI} extensions list)`);
    }
  }

  const rules = agentFileRow({ env, version: ownVersion });
  add(rules.status, rules.label, rules.detail, rules.fix);

  if (existsSync(p.foreignRules)) {
    add('INFO', 'foreign rules', '~/.claude/CLAUDE.md is loaded by Muse as personal rules (Muse setting "Personal rules fallback"); LitMuse leaves it on and steers lit routes through its SessionStart context');
  }

  add('INFO', 'handoff', 'Muse compacts at its own limit; the PreCompact hook then saves .litmuse/handoff/latest.md, and an active start-work run or lit-loop goal is told once to read it and continue the current row. For an earlier note, `lit-handoff auto on <percent>` reads Muse\'s own context estimate from its session log (off until you set it). A hook cannot start a compaction or a turn, so a compaction while the session is idle waits for your next message');

  const auto = autoHandoffState({ cwd: process.cwd() }, env);
  const autoFrom = { project: 'set in this project', user: 'your default for every project', default: 'the product default' }[auto.source];
  if (auto.state === 'invalid') add('WARN', 'auto handoff', `a saved ${auto.source === 'user' ? 'default' : 'project setting'} does not add up, so no automatic handoff runs`, auto.source === 'user' ? 'litmuse config autoHandoffDefault <percent|off>' : 'lit-handoff auto on <percent>');
  else add('INFO', 'auto handoff', `${auto.state === 'on' ? `on at ${auto.percent}%` : 'off'} (${autoFrom})`);

  add('INFO', 'auto update', `off: an update asks you to approve the changed hooks again in Muse, so LitMuse never updates by itself; run ${LATEST_UPDATE}`);
  for (const line of officialBuildLinesForFile(join(PACKAGE_ROOT, 'package.json'))) {
    const warning = line.startsWith('OFFICIAL_BUILD_WARNING');
    add(warning ? 'WARN' : 'INFO', warning ? 'OFFICIAL_BUILD_WARNING' : 'OFFICIAL_BUILD', line);
  }
  add('INFO', 'install route', 'installer only: Muse has no plugin marketplace, so the npm installer is the only route and a marketplace copy cannot load the hooks beside it');
  add('INFO', 'app', 'Muse app: lit skills were seen in one side chat; hooks there are untested; change options with litmuse config in a terminal');

  if (!flags.skipRuntimes && env.LITMUSE_SKIP_RUNTIMES !== '1') rows.push(...runtimeRows(env));

  const leftover = leftoverRuntime(p.data);
  if (existsSync(leftover)) {
    add('INFO', 'leftover', `${leftover} holds the engines LitMuse 0.1.11 and earlier set up for the skills that became LitFamily extensions; nothing reads it now`, `delete it to free the space: rm -r "${leftover}"`);
  }

  if (!flags.offline) {
    const u = await checkUpdate(env);
    // The update line is advice: it is given only when npm has a release newer than this command, never an older one.
    if (u.latest) add('INFO', 'update', u.latest === ownVersion ? `latest ${u.latest}` : !ownVersion || newerThan(u.latest, ownVersion) ? `npm has ${u.latest}; this command is ${ownVersion}; run ${LATEST_UPDATE}` : `npm has ${u.latest}; this command is ${ownVersion}, newer than the published release; nothing to update`);
    else if (u.error) add('INFO', 'update', `not checked (${u.error})`);
    else if (!u.skipped) add('INFO', 'update', 'no published version yet');
  }

  const fails = rows.filter((r) => r.status === 'FAIL').length;
  const needed = rows.filter((r) => r.status === 'APPROVAL NEEDED').length;
  const warns = rows.filter((r) => r.status === 'WARN').length;
  const summary = fails
    ? `LitMuse doctor: FAIL (${fails} failing check${fails === 1 ? '' : 's'}${needed ? `, ${needed} approvals needed` : ''})`
    : needed
      ? `LitMuse: installed, ${needed} approvals needed. Muse does not run these hooks or agents until they are approved, and an update asks again for every hook whose code changed. The person who uses Muse runs the commands above.`
      : `LitMuse doctor: PASS${warns ? ` (${warns} warning${warns === 1 ? '' : 's'})` : ''}`;

  if (flags.json) {
    print(JSON.stringify({ rows, summary: { text: summary, fails, approvalsNeeded: needed, warnings: warns } }, null, 2));
  } else {
    for (const r of rows) {
      const sep = r.status === 'APPROVAL NEEDED' ? ' — ' : ': ';
      print(`${r.status} ${r.label}${sep}${r.detail}${r.fix && r.status === 'INFO' ? ` (fix: ${r.fix})` : ''}`);
    }
    print('');
    print(summary);
    print(roundEndsLine({ env, surface: Boolean(plugin) && plugin.enabled !== false && st.state !== 'absent' }));
  }
  return fails || needed ? 1 : 0;
}
