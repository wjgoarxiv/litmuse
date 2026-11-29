---
description: "Read-only plan review of plans/<slug>.md before start-work: findings, then PASS, ITERATE or NEEDS-CONTEXT"
argument-hint: "[plans/<slug>.md or slug]"
---
LitMuse route request: review plan $ARGUMENTS

Treat the line above as a forced plan review (the same as `lit review plan` and `review-plan`). It is read-only: it changes no plan and no product file.

1. Load the skill with read_skill using the id `plugin:litmuse:review-work` before any other tool, and follow its Plan review procedure; the mode is forced, so skip the auto-pick.
2. The subject is the plan named after the command, or the newest `plans/*.md` when none is named. Run `node <skill-dir>/../lit-plan/scripts/check-plan.mjs --check <plan>` and include its orchestration audit: who runs each row, the dependency matrix, and the seven parts of `## Orchestration`.
3. Print `🔥 **LIT IGNITED · review-work** 🔥` only when the hook context carries that line, as its first output. If the hook context has no LIT line, the LitMuse hooks are not approved yet: say so in one line naming `npx @litfamily/litmuse doctor`, then still run the review.
4. Write only under `.litmuse/evidence/<slug>/review/`. Report the findings first, then the verdict, then the one action the user takes (approve and run `start-work`, or have `lit-plan` revise the rows named).
