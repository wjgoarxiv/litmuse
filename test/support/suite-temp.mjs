// `npm test` preloads this (`node --test --import`). In the runner it makes one suite folder in the system temp folder,
// points TMPDIR (TEMP and TMP on Windows) at it and removes it when the runner exits, so every folder a test, a hook it
// spawns or a fixture makes with tmpdir() goes with it. The test-file processes inherit the preload and
// LITMUSE_SUITE_TMP, so they work in the runner's folder and leave its removal to the runner. The name stays short
// (`lmu-` and six characters) so a socket path under it fits the 104-byte limit.
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

if (!process.env.LITMUSE_SUITE_TMP) {
  const suite = realpathSync(mkdtempSync(join(tmpdir(), 'lmu-')));
  for (const key of ['TMPDIR', 'TEMP', 'TMP', 'LITMUSE_SUITE_TMP']) process.env[key] = suite;
  process.on('exit', () => rmSync(suite, { recursive: true, force: true, maxRetries: 3 }));
}
