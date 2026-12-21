// Imported first by every test file (node --test gives each its own process). Hooks, scripts and the CLI find the user's
// files through HOME and XDG_*, so a child that inherits this environment sees an empty home and never the real one.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const home = mkdtempSync(join(tmpdir(), 'litmuse-test-home-'));
process.env.HOME = home;
process.env.USERPROFILE = home;
process.env.XDG_DATA_HOME = join(home, '.local', 'share');
process.env.XDG_STATE_HOME = join(home, '.local', 'state');
process.env.XDG_CONFIG_HOME = join(home, '.config');
process.env.XDG_CACHE_HOME = join(home, '.cache');
// Install, update and a session start add the icon font. No archive is here, so a test that names no fixture of its own
// fails that step at once instead of downloading the real font.
process.env.LITMUSE_ICON_FONT_SOURCE = join(home, 'no-font-archive.zip');
// The start-work tests written for the parking guard pin `autonomy: ask` here, in the private config home. A run started
// without a stored choice is zero-touch, so the pin is the only thing that keeps them on the ask guard; the product code
// holds no test-runner switch. test/zero-touch.test.mjs writes its own config.
mkdirSync(join(process.env.XDG_DATA_HOME, 'litmuse'), { recursive: true });
writeFileSync(join(process.env.XDG_DATA_HOME, 'litmuse', 'config.json'), `${JSON.stringify({ autonomy: 'ask' })}\n`);
process.on('exit', () => rmSync(home, { recursive: true, force: true, maxRetries: 3 }));
