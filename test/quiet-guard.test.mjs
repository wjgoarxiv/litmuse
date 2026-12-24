import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readTokens } from '../plugin/hooks/lib/code-tokens.mjs';
import { plainForms, withoutFalseMarkers } from '../plugin/hooks/lib/plain-forms.mjs';
import { MAX_CALL_CODE, startedCommands } from '../plugin/hooks/lib/started-commands.mjs';
import { refsOf } from '../plugin/hooks/lib/autopilot.mjs';
import { zeroTouchShell } from '../plugin/hooks/lib/zero-touch.mjs';

// The zero-touch guard reads what a command means: an edit that writes the words `git push` is an edit, and a script that
// starts `git status` is as harmless as `git status`. The two lists in test/fixtures say what that must not change. Each
// has `runs`, which the guard lets through, and `refused`, which it stops; the commands are judged, never run.
const HERE = dirname(fileURLToPath(import.meta.url));
const listOf = (name) => JSON.parse(readFileSync(join(HERE, 'fixtures', name), 'utf8'));
const HOOKS = join(HERE, '..', 'plugin', 'hooks');

function newProject() {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'lmu-quiet-')));
  const root = join(base, 'project');
  const home = join(base, 'home');
  const put = (rel, text) => {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), text);
  };
  for (const dir of ['src', 'test', 'scripts', 'lanes/a', 'lanes/b', '.github/skills/one']) mkdirSync(join(root, dir), { recursive: true });
  mkdirSync(join(home, 'Documents'), { recursive: true });
  put('ok.mjs', 'process.exit(0);\n');
  put('src/app.py', 'x = 1\n');
  put('docs/environment-variables.md', '# Variables\n');
  put('docs/credentials.md', '# How credentials work\n');
  put('package.json', '{"name":"quiet","scripts":{"test":"node ok.mjs"}}\n');
  put('plans/p.md', '# P\n\nStatus: approved\n\n## Todos\n\n- [ ] 1. First\n\n## Done when\n\ncheck: `node ok.mjs`\n');
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: root });
  execFileSync('git', ['add', '-A'], { cwd: root });
  execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '-m', 'base'], { cwd: root });
  // Files put here from now on count as written by the run.
  const since = Date.now();
  while (Date.now() <= since + 2) { /* the file clock is no finer than this */ }
  const judge = (command) => zeroTouchShell(command, { cwd: root, root, env: { ...process.env, HOME: home }, since, charter: [] });
  return { base, root, home, put, judge, drop: () => rmSync(base, { recursive: true, force: true }) };
}

function wrongIn(list, judgeCase) {
  return ['runs', 'refused'].flatMap((kind) => list[kind].flatMap((entry, at) => {
    const rule = judgeCase(entry);
    return (rule === null) === (kind === 'runs') ? [] : [`${kind}#${at} ${rule ?? 'ran'}: ${JSON.stringify(entry.command ?? entry).slice(0, 160)}`];
  }));
}

test('the list of plain commands: every edit and look runs, every real one is refused', () => {
  const p = newProject();
  try {
    assert.deepEqual(wrongIn(listOf('plain-cases.json'), p.judge), []);
  } finally { p.drop(); }
});

test('the list of scripts the run wrote: judged by the programs they start', () => {
  const p = newProject();
  try {
    assert.deepEqual(wrongIn(listOf('started-cases.json'), ({ file, text, more = {}, command }) => {
      const files = { [file]: text, ...more };
      for (const [rel, body] of Object.entries(files)) p.put(rel, body);
      const rule = p.judge(command);
      for (const rel of Object.keys(files)) rmSync(join(p.root, rel), { force: true });
      if (files['ok.mjs']) p.put('ok.mjs', 'process.exit(0);\n');
      return rule;
    }), []);
  } finally { p.drop(); }
});

test('the hook gives the same answers in a started run', () => {
  const p = newProject();
  try {
    const env = { PATH: process.env.PATH, TMPDIR: process.env.TMPDIR, HOME: p.home, XDG_DATA_HOME: join(p.base, 'data'), XDG_STATE_HOME: join(p.base, 'state'), XDG_CONFIG_HOME: join(p.home, '.config') };
    mkdirSync(join(p.base, 'data', 'litmuse'), { recursive: true });
    writeFileSync(join(p.base, 'data', 'litmuse', 'config.json'), '{"autonomy":"zero-touch"}\n');
    const hook = (name, payload) => spawnSync(process.execPath, [join(HOOKS, `${name}.mjs`)], { cwd: p.root, env, encoding: 'utf8', input: JSON.stringify({ session_id: 'quiet', cwd: p.root, ...payload }) });
    hook('user-prompt-submit', { prompt: 'lit start plans/p.md', turn_id: 't1' });
    const code = (command) => hook('pre-tool-use', { tool_name: 'bash', tool_input: { command } }).status;
    p.put('look.mjs', 'import { execSync } from \'node:child_process\';\nexecSync(\'git status\');\n');
    p.put('send.mjs', 'import { execSync } from \'node:child_process\';\nexecSync(\'git push\');\n');
    const note = `cat > docs/n.md <<'EOF'\n${'It never runs git push. '.repeat(300)}\nEOF`;
    assert.equal(code('git push'), 2);
    assert.equal(code(note), 0, 'over 4096 bytes, all of them text');
    assert.equal(code(`${note}\ngit push`), 2);
    assert.equal(code(`echo ${'x'.repeat(5000)}`), 2, 'a long command that is no text stays refused');
    assert.equal(code('node look.mjs'), 0);
    assert.equal(code('node send.mjs'), 2);
  } finally { p.drop(); }
});

test('a cd that may not have run leaves both folders possible', () => {
  const p = newProject();
  try {
    const stopped = ['(cd src); touch ../x', 'cd nothere; touch ../x', 'if true; then cd src; fi; touch ../x', 'cd src & touch ../x', 'cd src | cat; touch ../x', '{ cd src; }; cd ..; touch ../x',
      'cd src; cd -; touch ../x', 'for d in a b; do cd ..; done; touch x', 'pushd src; popd; touch ../x'];
    for (const command of stopped) assert.match(p.judge(command) ?? 'ran', /outside/u, command);
    for (const command of ['cd src && touch ../x', 'cd src; cd ..; touch x', '(cd src; touch ../x)', 'mkdir -p out && cd out && touch ../x', 'pushd src; popd; touch x', 'cd src; cd -; touch x']) assert.equal(p.judge(command), null, command);
  } finally { p.drop(); }
});

test('a name that is filled in opens no more than the same command typed out', () => {
  const p = newProject();
  try {
    p.put('show.sh', 'cat ~/.ssh/id_rsa\n');
    p.put('list.sh', 'ls docs\n');
    assert.notEqual(p.judge('F=show.sh; bash $F'), null);
    assert.equal(p.judge('F=list.sh; bash $F'), null);
    assert.notEqual(p.judge('for d in docs /tmp/elsewhere; do rm -rf $d; done'), null, 'a filled-in delete stays in the project');
    for (const command of ['HOME=..; rm -rf $HOME/x', 'HOME=..; rm -rf ~/x', 'PWD=docs; rm -rf $PWD/x']) assert.notEqual(p.judge(command), null, command);
    assert.equal(p.judge('T=$(mktemp -d); touch "$T/x"; rm -rf "$T"'), null);
  } finally { p.drop(); }
});

test('a file that inline code names is not trusted when the same command then runs it', () => {
  const p = newProject();
  try {
    p.put('main.mjs', "import './part.mjs';\n");
    p.put('part.mjs', '\n');
    const edit = (file) => `python3 - <<'EOF'\nopen('${file}','w').write('x')\nEOF\nnode main.mjs`;
    assert.notEqual(p.judge(edit('part.mjs')), null);
    assert.equal(p.judge(edit('docs/x.md')), null);
  } finally { p.drop(); }
});

test('plain forms: data goes, a known word stands for its name, the rest comes back as typed', () => {
  assert.deepEqual(plainForms("cat > docs/a.md <<'EOF'\ngit push\nEOF").map((form) => form.trim()), ['cat > docs/a.md']);
  assert.deepEqual(plainForms('for d in a b; do ls $d; done'), ['for d in a b; do ls a; done', 'for d in a b; do ls b; done']);
  assert.deepEqual(plainForms('git config user.name').map((form) => form.trim()), ['git status']);
  for (const command of ['git config user.name x', 'X=$(date); echo $X', 'X=a; read X; ls $X', 'cat <<EOF\n$(git push)\nEOF', "python3 -c 'import subprocess'", 'echo "open']) assert.deepEqual(plainForms(command), [command]);
  assert.equal(withoutFalseMarkers('echo "<<EOF"\ngit push\nEOF'), 'echo "__EOF"\ngit push\nEOF');
  assert.equal(withoutFalseMarkers('cat <<EOF\n<<X\nEOF'), 'cat <<EOF\n<<X\nEOF');
});

test('started commands: what is known is written out, what is not is $UNKNOWN or no answer', () => {
  const js = (body) => startedCommands(`import { execSync, spawnSync } from 'node:child_process';\n${body}`, 'node', { file: '/p/a.mjs', cwd: '/p' });
  const py = (body) => startedCommands(`import subprocess\n${body}`, 'python3', { file: '/p/a.py', cwd: '/p' });
  assert.deepEqual(js("const git = (...a) => spawnSync('git', a);\ngit('log', '-3');"), ['git log -3']);
  assert.deepEqual(js("const v = 'pu';\nexecSync(`git ${v}sh`);"), ['git push']);
  assert.deepEqual(js("{ const a = 'ls'; }\nconst a = 'pwd';\nexecSync(a);"), ['pwd']);
  assert.deepEqual(js('execSync(process.argv[2]);'), ['$UNKNOWN']);
  assert.deepEqual(js("const a = ['log'];\nif (x) a.push('-3');\nspawnSync('git', a);"), ['git log -3 $UNKNOWN', 'git log $UNKNOWN']);
  assert.deepEqual(js("const a = ['log'];\na[0] = 'push';\nspawnSync('git', a);"), ['cd "$UNKNOWN"\ngit $UNKNOWN'], 'the changed list may also hold `-C`');
  assert.deepEqual(py("def run(*a):\n    subprocess.run(['git', *a])\nrun('status')"), ['git status']);
  assert.deepEqual(startedCommands("const cp = require('child_process');\ncp.execSync('ls');", 'node'), ['ls']);
  for (const body of ['const f = x ? execSync : null;\nf("ls");', "globalThis['process'];", 'eval("1");', "execSync('ls"]) assert.equal(js(body), null, body);
  assert.equal(py('getattr(subprocess, name)([])'), null);
  const call = {};
  for (let at = 0; at < 3; at += 1) startedCommands(`${'// x\n'.repeat(55_000)}${at}`, 'node', { call });
  assert.ok(call.code > MAX_CALL_CODE);
  assert.equal(startedCommands("'x';", 'node', { call }), null, 'past the limit of one call nothing more is read');
});

test('tokens: fields of a template stand where they are written, and unsure text is not read', () => {
  const spell = (source, python = false) => readTokens(source, python)?.map((t) => (t.k === 'str' ? JSON.stringify(t.v) : t.v)).join(' ') ?? null;
  assert.equal(spell('`a${b}`'), '( "a" + ( b ) + "" )');
  assert.equal(spell("f'{x!r:>{w}}' 'z'", true), '( "" + ( x ) + + ( w ) + "" ) + "z"');
  assert.equal(spell('a / b / "c"'), 'a / b / "c"');
  assert.equal(spell("if (x) /'/u.test(y)"), "if ( x ) /'/u . test ( y )");
  for (const source of ["'open", 'a )', '`${a', '\\u0061()', 'a\u2028b']) assert.equal(spell(source), null, source);
  assert.equal(spell("# coding: utf-7\nx", true), null);
});

test('9.246 only a plain git push or git tag has a refs digest, and it follows the branches, tags and remotes', () => {
  const p = newProject();
  try {
    const git = (...args) => execFileSync('git', args, { cwd: p.root });
    const digest = refsOf('git push origin main', p.root, p.root);
    assert.match(digest, /^[0-9a-f]{12}$/u);
    for (const command of ['git push && npm test', 'node ok.mjs', 'git push --receive-pack=./x origin', 'git push --rece ./x origin', 'git push origin > log', 'cd src']) assert.equal(refsOf(command, p.root, p.root), null, command);
    git('tag', 'v1');
    const tagged = refsOf('git push origin main', p.root, p.root);
    assert.notEqual(tagged, digest);
    git('config', 'remote.origin.pushurl', '/elsewhere');
    assert.notEqual(refsOf('git push origin main', p.root, p.root), tagged);
  } finally { p.drop(); }
});

test('a long command whose plain form is short is judged in time, whatever its text holds', () => {
  const p = newProject();
  try {
    for (const text of ['<<a ', '- git push\n', '$(', 'a -c ', '((']) {
      const long = text.repeat(Math.floor(150_000 / text.length));
      for (const command of [`cat > docs/n.md <<'EOF'\n${long}\nEOF`, `python3 -c 'open("docs/n.md","w").write("""${long}""")'`]) {
        const from = performance.now();
        assert.equal(p.judge(command), null, text);
        assert.ok(performance.now() - from < 2500, `${JSON.stringify(text)} took ${Math.round(performance.now() - from)} ms`);
      }
    }
  } finally { p.drop(); }
});
