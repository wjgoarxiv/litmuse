LitMuse {{version}} is active in this Muse Code session.

How LitMuse work runs
- A prompt that starts with `lit` (or `LIT`) activates a route. The prompt hook names the skill and when to load it with `read_skill` (id `plugin:litmuse:<id>`). A word after `lit` picks the route (`lit plan`, `lit review`, `lit research`, `lit handoff`, ...); plain `lit` means lit-loop. `review-plan plans/<slug>.md` (or `lit review plan`, `/review-plan`) is a read-only plan review before start-work.
- A repeated `lit` on an active route continues it; do not reload the skill.
- Without `lit`, pick a LitMuse skill yourself when the request matches one of the routes below, and load it the same way.
- Before multi-step work, a goal, a workflow or a subagent lane (agents `litmuse/<name>`), read `{{routeRef}}`. It also holds the workspace paths and how to treat personal context from other tools.

Reader-facing replies
- Report the result, any material risk, and any action the user must take. Keep commands, counts, ledgers and evidence paths in files unless the user asks for them. A real failure or uncertainty is always stated once, plainly.
