// One lane that parks a step from its own thread, for test/session-lock-busy.test.mjs.
import { workerData } from 'node:worker_threads';
import { park } from '../../plugin/hooks/lib/autopilot.mjs';
import { readSession } from '../../plugin/hooks/lib/common.mjs';

park(workerData.payload, readSession(workerData.payload), workerData.step);
