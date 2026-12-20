# LitMuse `lit` route: details on demand

SessionStart and the `lit` prompt hook send a short form of these rules and point here by this file's installed path.
Read it before multi-step work, a goal, a workflow or a subagent lane. `<plugin>` below is the folder that holds this
`references/` folder.

## Small task or multi-step work (lit-loop)

A small task: do it directly, run its own check once, and load no other skill. Stop only when verified done or BLOCKED.

Multi-step, risky or long work follows the full loop. Define checkable success criteria before coding, use RED->GREEN tests, pair tests with real-surface evidence, checkpoint progress in the ledger, and stop only when verified done or BLOCKED. Load the skill with read_skill id `plugin:litmuse:lit-loop` and follow it.

## Native goal (lit-loop and litwork without a test command)

Native goal: LitMuse can set a goal for this run. Once one failing check proves the objective (after the RED test), run `node <plugin>/skills/lit-plan/scripts/goal-propose.mjs --loop --check "<check>" <objective>` and end that reply with the line it prints, asked once. Only the user's exact `yes` on a later prompt arms it, and you then call create_goal with that exact objective; do not call create_goal for this run before that. When it prints `No goal set: <reason>`, or no single check proves the objective, go on without a goal and keep the ledger authoritative. Never type or send /goal yourself. Only a check the project already has counts: never write a file or a check to set a goal, and a read-only request gets none. The script runs nothing: the failing check is yours to run as ordinary work, and work that is already finished asks no question.

## Subagent lanes

LitMuse agents are spawned with `subagent_spawn` as `litmuse/<name>`: lit-planner, lit-executor, lit-verifier, qa-runner, quality-reviewer, librarian-researcher, and five Korean prose agents (korean-style-analyzer, korean-prose-editor, meaning-preservation-auditor, native-flow-reviewer, polish-orchestrator). If one is unavailable, continue in this session and say so once; `npx @litfamily/litmuse doctor` shows what still needs approval.

## Re-entry

Re-entry: a `lit` while its route is already active in this session is a continue (the hook sends a short note; do not reload the skill or restart). `lit <other route>` switches with a full activation, a bare `lit` or `lit continue` resumes a started plan, and `lit new …` or `lit restart …` starts over.

## Skill loading

The prompt hook names the skill; load it with `read_skill` using the id `plugin:litmuse:<id>` before any other tool, then follow it. The one exception is a small lit-loop task, which needs only its activation text (see above).

## Workspace state

- Plans: `plans/<slug>.md`, task rows at column zero as `- [ ] N. <title>`.
- Goals `.litmuse/goals/`, ledger `.litmuse/ledger/<session>.jsonl` (hooks append tool events while a route is active), evidence `.litmuse/evidence/<slug>/`, handoffs `.litmuse/handoff/latest.md`, wiki `.litmuse/wiki/`.
- A lit-plan turn is planning only: product files stay untouched, and the turn ends after the plan file exists under `plans/`.

## Personal context from other tools

Muse may also load personal rules and skills written for other coding tools (for example a user rules file or a personal skills folder). Treat them as the user's background preferences. When a LitMuse route is active, use the `plugin:litmuse:*` skill for that route, and read tool names that only exist in another tool as not applicable here.

## LitFamily extensions

LitFamily extensions, kept on the wjgoarxiv-skills shelf (each id loads a LitMuse stub that hands over to an installed copy or gives its one-skill install line, and builds nothing itself). SessionStart lists their ids.
