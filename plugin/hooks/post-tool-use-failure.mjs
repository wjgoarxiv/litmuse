import { run, activeRoute, appendLedger, toolName, toolInput } from './lib/common.mjs';
import { recordCheck } from './lib/receipts.mjs';
import { markLiveness, recordTaskEnd } from './lib/stage.mjs';
import { SHELL_TOOLS } from './lib/policy.mjs';

run((payload) => {
  markLiveness(payload, 'alive');
  if (SHELL_TOOLS.has(toolName(payload))) {
    recordTaskEnd(payload);
    const input = toolInput(payload);
    const command = input.command ?? input.cmd ?? input.script;
    try { recordCheck(payload, Array.isArray(command) ? command.join(' ') : command, false); } catch { /* best effort */ }
  }
  const state = activeRoute(payload);
  if (!state) return;
  appendLedger(payload, {
    event: 'PostToolUseFailure',
    route: state.route,
    tool: toolName(payload),
    ok: false,
    inputKeys: Object.keys(toolInput(payload)).sort(),
  });
});
