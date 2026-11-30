// A process that waits for a shared start time, takes this session's next-step record once and prints 1 (got it) or 0.
import { takeNextStep } from '../../plugin/hooks/lib/next-step.mjs';

const [cwd, session, start] = process.argv.slice(2);
while (Date.now() < Number(start)) { /* barrier */ }
process.stdout.write(takeNextStep({ cwd, session_id: session }) ? '1' : '0');
