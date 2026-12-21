// The detached child of a session start (plugin/hooks/lib/font.mjs): one font install, then it exits. A hard stop ends it
// after 60 seconds whatever the network does, and it prints nothing.
import { installFont } from './font.mjs';

setTimeout(() => process.exit(0), 60_000).unref();
try {
  await installFont();
} catch { /* the next day tries again */ }
process.exit(0);
