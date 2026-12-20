import './home.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, sandbox, collect } from './helpers.mjs';
import { paths } from '../lib/paths.mjs';
import { install } from '../lib/install.mjs';
import { doctor } from '../lib/doctor.mjs';
import { packageVersion } from '../lib/bundle.mjs';
import { agentFileRow } from '../lib/agent-file.mjs';
import { LATEST_INSTALL, LATEST_DOCTOR } from '../lib/update-check.mjs';

const BIN = join(ROOT, 'bin', 'litmuse.mjs');
const OWN = packageVersion();
const quiet = () => {};

// D-MU2 and D-ALL1: a person who runs an older global `litmuse` would write the older block back with the plain
// `npx @litfamily/litmuse install`; the install and doctor lines must name `@latest`.
const PLAIN = /npx @litfamily\/litmuse (install|doctor)\b/;

function sources(dir, acc = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) sources(p, acc);
    else if (/\.mjs$/.test(name)) acc.push(p);
  }
  return acc;
}

test('the one place the install and doctor commands are spelled carries @latest', () => {
  assert.equal(LATEST_INSTALL, 'npx @litfamily/litmuse@latest install');
  assert.equal(LATEST_DOCTOR, 'npx @litfamily/litmuse@latest doctor');
});

test('no installer string or README line tells a person to run the plain install or doctor command', () => {
  const files = [...sources(join(ROOT, 'lib')), join(ROOT, 'bin', 'litmuse.mjs'), join(ROOT, 'README.md'), join(ROOT, 'docs', 'reference.md')];
  const offenders = [];
  for (const f of files) {
    readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
      if (PLAIN.test(line)) offenders.push(`${f.slice(ROOT.length + 1)}:${i + 1}`);
    });
  }
  assert.deepEqual(offenders, []);
});

test('doctor fix lines for a missing bundle and plugin name the @latest install', async () => {
  const { env } = sandbox();
  const out = collect();
  await doctor({ env, flags: { json: true }, print: out.print });
  const fixes = JSON.parse(out.text()).rows.filter((r) => r.status === 'FAIL').map((r) => r.fix);
  assert.deepEqual(fixes, [LATEST_INSTALL, LATEST_INSTALL]);
});

test('a stale rules block says to run the @latest install', async () => {
  const { env } = sandbox();
  await install({ env, flags: { yes: true, approve: true }, interactive: false, print: quiet });
  const file = paths(env).museRules;
  writeFileSync(file, readFileSync(file, 'utf8').replace(`v=${OWN}`, 'v=0.0.1'));
  const row = agentFileRow({ env, version: OWN });
  assert.equal(row.status, 'WARN');
  assert.ok(row.detail.includes(LATEST_INSTALL), row.detail);
});

test('a rules block newer than the running command says the running command is the older one', async () => {
  const { env } = sandbox();
  await install({ env, flags: { yes: true, approve: true }, interactive: false, print: quiet });
  const file = paths(env).museRules;
  writeFileSync(file, readFileSync(file, 'utf8').replace(`v=${OWN}`, 'v=99.0.0'));
  const row = agentFileRow({ env, version: OWN });
  assert.equal(row.status, 'WARN');
  assert.match(row.detail, new RegExp(`this command \\(${OWN.replace(/\./g, '\\.')}\\) is older`));
  assert.ok(row.detail.includes(LATEST_INSTALL), row.detail);
});

// D-ALL1: `install` itself says when npm has a newer LitMuse, as `status` does.
async function withRegistry(version, body) {
  const server = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ name: '@litfamily/litmuse', version }));
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  try {
    return await body(`http://127.0.0.1:${server.address().port}/@litfamily%2flitmuse/latest`);
  } finally {
    server.close();
  }
}
const cli = (args, env) => new Promise((done) => {
  const child = spawn(process.execPath, [BIN, ...args], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let stdout = '';
  child.stdout.on('data', (d) => { stdout += d; });
  child.on('close', (code) => done({ code, stdout }));
});
const checkingEnv = (url) => {
  const { env } = sandbox();
  delete env.LITMUSE_NO_UPDATE_CHECK;
  return { ...env, LITMUSE_REGISTRY_URL: url };
};

test('install starts with the update line when the registry has a newer LitMuse, and goes on', async () => {
  await withRegistry('99.0.0', async (url) => {
    const r = await cli(['install', '--dry-run'], checkingEnv(url));
    assert.equal(r.code, 0, r.stdout);
    assert.ok(r.stdout.includes(`update: 99.0.0 available (${LATEST_INSTALL})`), r.stdout);
  });
});

test('install says nothing about updates on the newest version, with --offline, or with --json', async () => {
  await withRegistry(OWN, async (url) => {
    assert.doesNotMatch((await cli(['install', '--dry-run'], checkingEnv(url))).stdout, /update:/);
  });
  await withRegistry('99.0.0', async (url) => {
    assert.doesNotMatch((await cli(['install', '--dry-run', '--offline'], checkingEnv(url))).stdout, /update:/);
    assert.doesNotMatch((await cli(['install', '--dry-run', '--json'], checkingEnv(url))).stdout, /update:/);
  });
});

test('F status names a newer release, and never offers an older one as an update', async () => {
  await withRegistry('99.0.0', async (url) => {
    assert.ok((await cli(['status'], checkingEnv(url))).stdout.includes(`update: 99.0.0 available (${LATEST_INSTALL})`));
  });
  await withRegistry('0.0.1', async (url) => {
    assert.doesNotMatch((await cli(['status'], checkingEnv(url))).stdout, /update:/);
  });
});
