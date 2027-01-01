# LitMuse reference

**English** · [한국어](./reference_ko-KR.md) · [Back to the README](../README.md)

Everything the README keeps short is here in full: the ways to start, what install writes, the card, handoffs, long runs, the
extensions, what each hook does, and every setting and command.

## Contents

- [Ways to start](#ways-to-start)
- [What you get](#what-you-get)
- [What install does](#what-install-does)
  - [Install questions](#install-questions)
  - [Install switches](#install-switches)
- [More screens](#more-screens)
- [The status card](#the-status-card)
  - [Round ends](#round-ends)
- [Automatic handoff](#automatic-handoff)
- [Extensions](#extensions)
- [Inside one lit turn](#inside-one-lit-turn)
- [Long runs that finish themselves](#long-runs-that-finish-themselves)
- [What a planning turn may do](#what-a-planning-turn-may-do)
- [Skills and helpers, on their own](#skills-and-helpers-on-their-own)
- [Hooks](#hooks)
  - [Checks around a turn](#checks-around-a-turn)
- [The live record behind the card](#the-live-record-behind-the-card)
  - [The sunset and `--watch`](#the-sunset-and---watch)
- [The start-work autopilot](#the-start-work-autopilot)
  - [Two ways to run: `autonomy`](#two-ways-to-run-autonomy)
  - [Guard, state and decisions](#guard-state-and-decisions)
- [Suggestions without `lit`](#suggestions-without-lit)
- [The goal set at plan approval](#the-goal-set-at-plan-approval)
- [Companion skills on a lit route](#companion-skills-on-a-lit-route)
- [A short block in Muse's own rules file](#a-short-block-in-muses-own-rules-file)
- [Commands and settings](#commands-and-settings)
- [The Muse app](#the-muse-app)
- [Update and uninstall](#update-and-uninstall)
- [Troubleshooting](#troubleshooting)
- [Safety](#safety)

## Ways to start

**The easy way.** Write your request as usual and put `lit` at the start or at the end:

```text
fix the date parsing bug in src/dates.js lit
```

Muse sets the goal, writes a failing test, fixes the bug, checks the result and tells you what it checked.
Most tasks need nothing more.

Both places work the same way. When `lit` comes last, the words before it are the task, so `fix the login redirect lit`
gets the same goal question as `lit fix the login redirect`, with "fix the login redirect" as the objective. The two run
words behave like this too: `fix the login redirect lit-loop` runs lit-loop and `add a --json flag litwork` runs
litwork, just as they would at the start.

You can also call a skill by its name: `/lit-team split the migration` (or `/litmuse:lit-team …`) lights the banner and the
card with that name. With `lit` at the end, as in `/lit-team split the migration lit` or
`split the migration with /lit-team lit`, LitMuse also gives Muse the instructions of that skill.
A plain `/rules` is Muse's own command; type `/litmuse:rules` for the skill.

**The full workflow.** For a bigger job, go one step at a time. Each step leaves a file the next step reads,
and you can skip any step you do not need.

| Step | Type | What happens |
| --- | --- | --- |
| 1. Explore | `lit brainstorm <question>` | Many options, scored, cut to a short list |
| 2. Clarify | `lit interview <idea>` | Muse asks questions until the goal is clear |
| 3. Plan | `lit crucible <approach>` or `lit plan <task>` | Crucible attacks the approach first, then plans; lit-plan writes `plans/<slug>.md` and asks for your yes |
| 4. Build | `yes` to the plan, or `/start-work` | Muse works through the plan row by row with tests; with no plan, `lit <task>` runs lit-loop |
| 5. Review | `lit review` | A review in five lanes, findings first |
| 6. Hand off | `lit handoff` | What was built, how it was checked and what is left, saved to a file |

**What to type for what you want.** Most days `lit <task>` is all you need.

| When you want to… | Type | What you get |
| --- | --- | --- |
| Get a task done and checked | `lit <task>` | A failing test, the fix, the check, and a short report |
| Think before building | `lit plan <task>` | A written plan in `plans/`. No code changes until you answer `yes` |
| Check a plan before or during a run | `lit crucible` | The likeliest ways the plan fails, or mid-run one verdict: `CONTINUE`, `FIX` or `STOP` |
| Let a plan run on its own | `yes` to that plan | The whole plan worked through, then one report |
| Clear up a vague idea | `lit interview <idea>` | Questions until the goal is clear |
| Have work reviewed | `lit review` | A review from five angles, problems first |
| Research a question | `lit research <question>` | An answer with its sources |
| Stop for now | `lit handoff` | What was built, how it was checked and what is left, saved to a file |
| Know what to do now | `lit now` or `lit adhd` | Where this session stands and what you do next; in a new session, the one thing to pick up |
| See all your sessions | `lit now detail` | A board with bars, what is left and what not to forget, then each session |

**Words that pick a route.** Start a prompt with `lit`. Plain `lit` runs lit-loop with every skill that fits the task; a word after it picks the route: `lit plan`, `lit review`, `lit review plan`, `lit research`, `lit debug`, `lit handoff`, `lit now`, `lit humanize`.

Add `+viz`, `+research` or another `+` word after `lit` (`lit +viz plot the results`) to put a companion skill beside the route; LitMuse also adds one on its own when the task clearly asks for it, up to eight beside the route.

**From plan to work.** Approve a plan, then type `/start-work` to build it row by row with tests. With several plans open, add the name of one, such as `/start-work order-page`. When the plan names its test command, the approval question offers a Muse goal too: `Approve plan and start work? (yes / yes goal / no)`. `yes` starts the work; `yes goal` also sets a goal that closes once every row is ticked and the command exits 0. A plan with a `goal: native` line asks `Approve plan, start work and set goal: /goal …? (yes / edit / no)`, and a plan with no test command gets `Approve plan and start work? (yes / no)`. Before you approve, `review-plan plans/<slug>.md` runs a read-only review of the plan, including who runs each row. Before you stop, `lit handoff`; next time, `lit now` tells you what to do now.

A run you start this way asks nothing and goes on to the end, after saving a restore point; [Long runs that finish themselves](#long-runs-that-finish-themselves) says what it does and how to get the asking run back (`config autonomy ask`).

Stripped to three lines, a planning session goes like this:

```text
you type    lit plan a tiny todo app
it does     loads lit-plan, reads the repo, writes plans/todo-app.md with ordered rows
it ends     "Approve plan and start work? (yes / yes goal / no)"
```

The turn ends on that question, and your `yes` (or `go`, or `/start-work`) starts the build.

Headless runs work the same way: `muse exec --json "lit plan a tiny todo app" < /dev/null`.

## What you get

Muse still runs the session and picks the model; LitMuse adds the way of working around it, kept in plain files you can read. It suits people who run Muse Code on real projects and want proof before done and sessions that pick up where the last one stopped. It helps most on work longer than one sitting (a feature with tests, a refactor, a research question), and it also cleans up stiff Korean or English prose and, with [extensions](#extensions), builds slides and Word reports.

| The host | What lit adds |
| --- | --- |
| Takes a line and gets to work | Pins the goal and writes the failing test first |
| Fills its context over a long session | Writes the handoff before compaction, reads it back after |
| Opens the next session blank | `lit now` reads your recent sessions and names the one next step |
| Calls it done when the model says so | Checks the plan with tests and real-surface proof |

**33 skills** load on demand, each a dense Muse skill with the references and scripts it needs inside its own folder. The catalog holds only their short descriptions, so they keep their place even next to a large personal skill collection. Ten short stubs stand in for the skills that became LitFamily extensions (see [Extensions](#extensions)).

| Area | Skills | Role |
| --- | --- | --- |
| Work loop | lit-loop, litgoal, litwork | Goal pinned, failing test first, record left |
| Plan and build | lit-plan, start-work, lit-code, debugging, refactor, lit-commit, lsp, lsp-setup | Written plan, then row-by-row build |
| Ideas first | lit-brainstorm, ultra-brainstorm, deep-interview, lit-crucible | Diverge, go very wide, clarify, pressure-test |
| Review and cleanup | review-work, comment-checker, lit-burnoff, lit-burnoff-file | Second look, then residue stripped |
| Research | litresearch, autoresearch, autoconference, wikify, lit-comprehend | Parallel searchers, traced claims |
| Teams | lit-team | This session splits, distributes, merges and verifies |
| Prose | lit-humanizer | Korean and English cleanup, facts kept |
| Continuity | lit-adhd, lit-handoff, lit-init, rules | Handoffs, where things stand, orientation |
| Tools | structural-search, browser-drive, lit-hijack | Syntax-shaped search, live pages, porting published know-how into a skill of yours |

The skills call programs already on your machine: Python 3.10 to 3.14 for autoresearch (a newer `python3` is passed over for the newest `python3.X` in that range), Chrome or Chromium for browser-drive, ast-grep and the language checkers the `lsp` skill drives. `doctor` lists what is missing and the command that installs it; LitMuse installs nothing globally.

| Part | What it is |
| --- | --- |
| **6 commands** | `/lit <route> <task>`, `/lit-now`, `/lit-korean <file or text>`, `/lit-status`, `/lit-hud`, `/review-plan <plan file>` |
| **10 hooks** | Routing, plan limits, the ledger, handoffs and the live card ([each hook](#hooks)) |
| **11 agents** | Spawned as `litmuse/<name>` (list below) |
| **Models** | `npx @litfamily/litmuse models` reads them from Muse's own catalog |

The agents are lit-planner, lit-executor, lit-verifier, qa-runner, quality-reviewer, librarian-researcher and five Korean prose agents; reviewers and the Korean agents get read and search tools only. `models` lists the models and effort tiers your Muse install offers, so a model Meta adds later shows up there with no LitMuse update.

## What install does

`npx @litfamily/litmuse@latest install` installs LitMuse at user scope, so it is available in every project. `npm install -g @litfamily/litmuse` only prints that setup line; it does not install the plugin or write a Muse setting. Muse has no plugin marketplace, so this installer is the only route and the hooks cannot load a second time from a marketplace. The picture follows one install from left to right: the top row is what the installer does, and the row under it is where each step writes.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/diagrams/install-approve.en.dark.png">
    <img src="./assets/diagrams/install-approve.en.light.png" width="900" alt="Four install steps and where each one writes. 1 Preview: litmuse install, run through npx, shows every destination first; --dry-run ends here with nothing written. 2 Stage: backs up Muse's settings.json and installed.json and copies the bundle into ~/.local/share/litmuse/ (bundle/, backups/, receipt.json). 3 Install in Muse: muse plugins validate and muse plugins install --scope user, recorded in ~/.local/share/muse/plugins/installed.json; skills and commands work from that moment. 4 Approve: asks once for 10 hooks and 11 agents; on yes the approvals are kept in ~/.config/muse/settings.json, on no it prints the muse plugins approve lines. Below: each hook command carries a digest of its code, so new hook code asks again, agent approvals re-arm on every update, and a hook whose code no longer matches refuses to run. Install leaves ~/.claude, ~/.codex and ~/.config/muse/skills/<id>/ alone and never reads Muse's credential file. It writes ~/.config/muse/AGENTS.md only inside its marked block, after asking once; config agentFile off removes it.">
  </picture>
</p>

1. **Preview** shows every destination and writes nothing; `--dry-run` stops here.
2. **Stage** backs up the Muse files it is about to change and copies the plugin to `~/.local/share/litmuse/bundle`, LitMuse's own folder.
3. **Install in Muse** runs `muse plugins install` at user scope, and the `muse` CLI records the plugin in Muse's plugin store. Skills and commands work right away.
4. **Approve**, the step that turns on the word `lit`, covers the 21 capabilities (10 hooks, 11 agents) that Muse runs only after you approve them. The installer asks whether to approve them all (Enter means No) and keeps your yes in Muse's settings; say no, or run with `--yes`, and it prints the `muse plugins approve ...` lines for later.

The bottom row of the picture covers why an update may ask again, what install leaves alone, and the one file it writes only after you agree ([the rules-file block](#a-short-block-in-muses-own-rules-file)). Muse re-arms the agent approvals whenever the plugin is updated, and the hook approvals whenever a hook's code changed, so after an update the installer asks once more for those; until then Muse does not run the hooks that wait. In `doctor`, each capability that still waits for approval appears as `APPROVAL NEEDED` together with the exact command.

At a terminal a first install asks up to four questions: the approvals (default No), the [rules-file block](#a-short-block-in-muses-own-rules-file) (default Yes), the [automatic handoff percent](#automatic-handoff) (a dial; Enter keeps what is set, off at first) and the [extensions](#extensions) (default No). A question that has nothing left to settle is skipped.

`install`, `update`, `doctor` and `--help` open with the synthwave LIT mark, so you can tell at a glance which tool is talking. It is drawn for the terminal it lands in: full colour in a truecolor or 256-colour terminal, the same picture without colour when colour is off (`NO_COLOR`, `TERM=dumb`, an 8-colour terminal), and the single line `LIT · muse code` when the output goes to a pipe, a log or the model's bash tool, or the window is narrower than 24 columns. `doctor --json` prints no mark.

In a terminal window of at least 40 columns and 12 rows, the plan, the questions, the work and the closing summary are drawn as cards. A question names its step (`LIT 1/4`), says in one sentence what Yes does and what No leaves alone, and marks the default: press `y` or `n`, or move with the arrow keys or `Tab` and press Enter. In the approvals question, `l` prints all the hooks and agents before you answer. Esc answers nothing, and Ctrl+C stops the installer. `NO_COLOR` keeps the cards without colour and a locale without UTF-8 draws them in ASCII. With `--yes`, `--dry-run`, `TERM=dumb`, `LITMUSE_AGENT_FILE` set, a pipe or CI, the same text prints as plain lines.

The closing panel lists what was written and where. This one comes from a test stand-in for Muse; no live Muse session was involved.

<p align="center"><img src="./assets/showcase/install-done.webp" width="820" alt="The closing panel of the install: five answered steps (install steps, approvals, approved, rules file, extensions not now), then a panel headed LitMuse 1.1.4 is installed that lists the Muse plugin, the bundle, the plugin list, Muse's copy, Muse settings, the receipt, the rules file and the approvals, and three next steps: restart, start, check." /></p>

Inside Muse, `/skills` lists the LitMuse skills and `/plugins` shows the plugin.

### Install questions

The installer shows every place it will write to, then asks up to four short questions, in this order.

| Question | Enter means | What it is about |
| --- | --- | --- |
| Approvals | No | Let Muse run LitMuse's 10 hooks and 11 agents |
| Rules file | Yes | A short LitFamily block in Muse's own rules file |
| Auto handoff | Keeps your setting (off at first; 40% is a good start) | At what share of the context LIT writes a handoff note, off to 99% |
| Extensions | No | The 17 skills that make decks, documents, sheets, figures, web pages, films and 3D scenes |

After a No at Approvals the skills and commands are there, but a plain `lit` request, the run guard with its restore point and
the handoff note stay off, because each of them is a hook. To change your mind, run the install line again and press `y`, or run
the `muse plugins approve …` lines it printed. Then quit Muse and start it again.

### Install switches

- **`--dry-run`** previews and writes nothing.
- **`--yes`** installs without a question, for an agent or a CI shell; a shell without a terminal otherwise only previews. The rules-file block goes in (`--no-agent-file` leaves it out of that run, and `config agentFile off` keeps it out), and the approvals stay yours: their commands are printed.
- **`--approve`** approves the capabilities without the question, for scripts.
- **`--scope project`** installs for one project.
- The icon font that holds the round ends comes with `install` and `update` when no icon font is here: no flag and no question ([Round ends](#round-ends)). An old line with `--round` or `--glyphs auto` still works and says nothing more.
- **`--auto-handoff <1-99|off>`** sets the percent of context at which LIT writes a handoff note, for every project, and skips the dial. Anything else (`0`, `100`, a word) ends the run with exit code 2 before anything is written. `install --yes` without it never changes the setting.
- **`--agent`** prints the install guide for coding agents and does nothing else.

A flag the installer does not know ends the run with exit code 2 before anything is written.

## More screens

Every picture on this page that shows a card, a hook or a report is real output of LitMuse's own code, captured from a throwaway project with no live Muse session. Muse draws no hook text for you, so the hook pictures show what each hook hands the model, which then relays it.

**Two more cards.**

<table>
<tr><td width="50%" valign="top"><img src="./assets/showcase/card-loop.webp" width="400" alt="The card for a lit-loop: PIN and RED ticked and GREEN lit on the stage map, task 1/4, next row 2, Keep commas inside quoted fields, the last tool write_file, and a lit-loop skill pill." /><br /><b>lit-loop</b> · the test fails, the fix is being written</td><td width="50%" valign="top"><img src="./assets/showcase/card-done.webp" width="400" alt="The card when the run is done: DONE on the top edge, every stage ticked, task 4/4, both lanes done." /><br /><b>start-work</b> · every row ticked</td></tr>
</table>

**What one `lit` prompt adds.** The prompt hook gives the model the route, the first line to print and where the record is kept. Long paths are shortened in the picture.

<p align="center"><img src="./assets/showcase/activation-loop.webp" width="820" alt="What the prompt hook hands the model for lit loop make the CSV parser keep commas inside quoted fields: the LIT IGNITED line, the small-task instruction to do it directly and load no other skill, the session ledger path, and the note that a goal can be set only after the RED test with a check the project already has." /></p>

**The list of an asking run.** You get this run with `npx @litfamily/litmuse@latest config autonomy ask`. It parks the steps it may not take, and when it has done what it can, you get one list and a few words that settle it.

<p align="center"><img src="./assets/showcase/inbox.webp" width="820" alt="The end-of-run list from the Stop hook: WAITING-ON-USER, one waiting row, four parked steps newest first (git push origin main --tags, npm publish --access public, git tag v0.3.1, npm version patch), and the answers lit approve x, lit deny, lit clear, lit skip-row and lit pause." /></p>

**A run with nothing left over** closes with one sentence.

<p align="center"><img src="./assets/showcase/done.webp" width="820" alt="The Stop hook once every row is ticked and node ok.mjs passed: plans/2026-11-30-quoted-commas.md is complete." /></p>

**Where am I, and what do I do now?** Type `lit now` (`lit adhd`, `lit 지금`, `lit 현황`, `lit 어디까지` and `/lit-now` are the same). In a session that has done some work, Muse answers from this session in at most about 25 lines: where it stands, the stages, what is happening, what you do now and, only if it was measured, how long is left. In a new session it shows a card about all your recent sessions. `lit now detail` opens the board of all sessions from anywhere, and `--here`, `--since 3d` or `--max 5` gives the card for this folder, a shorter time or fewer sessions. A language or a form may follow too (`lit now in English`); with a task after it (`lit now add a login page`) it is an ordinary `lit` request.

You can also just ask, without `lit`: `what should I do now?`, `ETA?`, `현재 상황은?`, `내가 뭐하면 돼?`. That works only when the whole message is such a question, and then no LIT line is shown. Either way the question only looks: a run goes on in the same turn, and an approval that waits for your `yes` keeps waiting. Muse shows no text from a hook, so the model writes this answer; the hook tells it what to read. The hook finds out whether a session is new from Muse's own session log. When it cannot read that log, the answer comes from this session.

A route word counts only as a word of its own, so a file name or path (`lit continue HANDOFF.md`, `lit review.md`) never picks a route. A dot joins a name only before an ASCII letter, digit, `_` or `-`; a full stop or an ellipsis (`lit review.`, `lit... fix this`, `lit review.고쳐줘`) is punctuation, and a hyphen compound (`code-review`) stays one word, as before. A start that names a plan that does not exist starts nothing and leaves the run you have as it is; a start of another plan in the same session replaces the run and says whether the earlier one was finished or replaced (a failed check, open rows or an unreadable plan mean replaced), without running its `Done when` check.

The card comes from `litmuse rewind`, a collector that reads your Muse sessions, plans and Git and answers in about six lines: what changed
since you last looked, the one thing to do now, and the text to type. It comes in the language Muse answers you in; add `--en`
for English. In a terminal `litmuse rewind` is Korean unless you add `--lang en`. Before Muse compacts a long session, the PreCompact hook leaves a short
note, and the next SessionStart hands it back. A fixed rule table picks the one action from records it can prove (a ticked plan
row, a finished run, a commit), so a session that only claims to be done does not count, and a push always comes back as a
question for you. `lit now detail` opens the KPI board with bars, milestones and reminders, plus the per-session brief.

<p align="center"><img src="./assets/showcase/adhd-verdict-en.webp" width="820" alt="litmuse rewind --lang en: since the last look, 1 finished and 1 waiting on you; do now, in payments-api, answer that session's question; type nothing, answer in payments-api; why, that session waits for your answer, and if not, it keeps waiting; read 2/2 sessions." /></p>

The detail view:

<p align="center"><img src="./assets/showcase/adhd-brief.webp" width="820" alt="litmuse rewind --detail: the At a glance board, the session brief with an Ended table, the roadmap gauge for the release-v2 plan at 2/3, and a boxed recommended next step." /></p>

The note that the PreCompact hook leaves before Muse compacts a session:

<p align="center"><img src="./assets/showcase/handoff.webp" width="820" alt="cat .litmuse/handoff/latest.md: the LitMuse compaction snapshot with the route start-work, the plan with 3 ticked and 1 open, the next open row, and recent ledger lines." /></p>

## The status card

Muse's `/hud` is a fixed list of on/off fields, so plugins add nothing to it. LitMuse keeps its own live record of the route, the plan progress and the child agents running right now, and `/lit-status` and `litmuse status --card` show it. The recommended `/hud` and theme preset for the terminal chrome around the card lives in [hud-preset.md](./hud-preset.md).

In a dark terminal of 64 columns or more with 256 colours or truecolor the card is framed (at 256 colours it is the same card in the nearest palette colours). On macOS Terminal.app, whose default profile is light and 256-colour only, the card stays plain unless `COLORFGBG` says the ground is dark (`COLORFGBG=15;0`) or you set `LITMUSE_CARD=framed`; `LITMUSE_CARD=plain` turns the frame off anywhere, and `litmuse status` prints one `card:` line that says which card you get and why. The top edge holds the `LIT` pill with the installed version (`🔥 LIT v1.1.25`; a narrow card leaves the version out), the workflow and, on the right, its state (`RED ●`, `YOUR TURN ●`, `DONE ✓`, `idle`). Under it come the stages of the run with the current one as a pill, then the plan or goal with a gauge and the next open row, then the tool that finished last. Open rows the plan marks `BLOCKED:` or `IMPOSSIBLE:` are counted beside the plan's count (`3/22 · 18 blocked`); a card with too little room leaves that out first. A shell command still running has its own row with its clock (secrets in it are masked), and `‖ waiting on you` shows when a run waits on your answer. Each thread and child agent has a row with its own gauge or clock, and the planned skills stand under them. The bottom edge holds how full the context is, on a gauge that moves at every percent, the git branch, the plan file and how long the run has lasted. A part LitMuse has no record for is left out. Elsewhere the card is plain text: the workflow and its time, the plan with its ticked and total rows and the next open row, and the lanes.

At rest the card is dim and shows `READY`, with the next open row when there is a plan:

<p align="center"><img src="./assets/card/idle.webp" width="960" alt="Framed terminal card of litmuse status --card with no route running, dimmed: LIT, ready, READY, task 0/4 with an empty gauge, next 1. Write the failing test, the branch main and the plan file on the bottom edge, and a dim half-sunk sun." /></p>

While a plan runs, the card names the route, its stage, and the next open row:

<p align="center"><img src="./assets/card/working.webp" width="960" alt="Framed terminal card of litmuse status --card while lit-plan runs: the state PLAN on the top edge, the stage map with plan as a pill, task 0/4 with an empty gauge, next 1. Write the failing test, one lit-plan thread running, the lit-plan skill pill, and a bright sunset." /></p>

Ticking a row moves the count and the next-row pointer:

<p align="center"><img src="./assets/card/after.webp" width="960" alt="The card of the start-work run that follows, with row 1 ticked: work lit on the stage map, task 1/4 with a quarter-filled gauge, next 2. Keep commas inside quoted fields." /></p>

Run in a terminal, `litmuse status --card` also puts the mark above the card. In the framed card a half-sunk sun with stars above it and a sea running out from it fills cells that hold no text; a card with no room for it grows a row or two. The sun is dim while no route runs, amber while the card waits for you, and rainbow while a `lit now` card is on screen. Pills and gauges have round ends when your terminal or an installed icon font can draw them, and are square everywhere otherwise; [Round ends](#round-ends) says how to choose. When `/lit-status` has the model run the card through its bash tool, or colour is off, the card keeps its plain `LIT ·` headline, and `--json` prints only the record.

To keep the card open beside your work, add `--watch`. It takes over the terminal and, while your Muse session is working, lets the sea flow, the stars twinkle and light run across the sun and the pills. When the session stops, or nothing has happened for 15 minutes, the picture holds still and only the words and times keep up. Press `q` or Ctrl+C and your terminal comes back as it was.

<p align="center"><picture><source media="(prefers-reduced-motion: reduce)" srcset="./assets/card/watch-still.webp" /><img src="./assets/card/watch.webp" width="960" alt="Moving framed card of litmuse status --card --watch while start-work runs with one lit-executor lane: a neon frame from pink through violet to cyan, light running across the work pill and the skill pill, a sea flowing out from a half-sunk sun and stars twinkling above it." /></picture></p>

This runs in your own shell, in a second window or pane, because Muse draws no plugin text inside its screen. `LITMUSE_MOTION=off` keeps the scene and stops the motion; `NO_COLOR`, fewer colours, a light background, or under 64 columns show the plain card, kept up to date.

The card also tells you what a run waits for and what a turn cost. Along the top it shows the model and effort, the window size and your last prompt, clipped to one line. Along the bottom edge it adds `turn +<tokens> · cache <n>%` (the cache share is left out when your provider sends none), and `handoff@60%` while automatic handoff is on. A run with parked steps shows `<n> parked`. When every open row is blocked, the card shows `paused · approval needed` while a parked step could run once you approve it, and `paused · waiting on you` with the top edge on `YOUR TURN` when nothing can run without you. A helper that has been silent for 10 minutes turns amber with `quiet for 12m` and `wake it?`. After `litmuse invite @id` the card takes a gold club look with `★ club`. Muse keeps no 5-hour or weekly limit in any file, so the card shows neither.

Settings shape the card without a restart: `config look`, `motion`, `accent`, `appearance` and `band` set its look and whether it shows between tasks, `config notify finish` sends one terminal notice when LIT work finishes or a turn of three minutes or more ends, and `config parkPing` sends one per parked step. `litmuse evidence` prints the goal criteria, helper lanes and gate outcomes behind the card as three plain sections.

### Round ends

The round ends are two icon-font characters, so they need a terminal that draws them or a font that holds them. `install` and `update` add the symbols-only Nerd Font (`SymbolsNerdFontMono-Regular.ttf` and its licence) to your own font folder, `~/Library/Fonts` on macOS or `${XDG_DATA_HOME:-~/.local/share}/fonts` on Linux, when no icon font is here. They ask nothing, and on Windows they add none (Windows Terminal and VS Code draw the ends themselves). A download that fails prints one `ICON_FONT:` line and the install still finishes. Where there is still no font, a session start tries once more in the background, at most once a day, and never makes the session wait. An installed font is no proof that your terminal uses it. Set the terminal's own font to a full Nerd Font, or add Symbols Nerd Font Mono as its fallback font (iTerm2: Non-ASCII Font, VS Code: `terminal.integrated.fontFamily`, kitty: `symbol_map`). Terminal.app has no fallback setting, so it needs a full Nerd Font as its font.

Where the ends are not drawn, a gauge is the same cells with no ends, and never a box. A progress gauge reads `▉▉▉░░ 3/5`, with no brackets.

`install`, `update` and `doctor` end with one `ROUND_ENDS:` line: `ready` when the terminal draws them itself, `check` when an icon font is here and somebody has to look, and `square` with the reason and one fix.

The card reads the hook-kept state under `~/.local/state/litmuse/`, outside the project. How it lists other sessions is in [the live record behind the card](#the-live-record-behind-the-card).

## Automatic handoff

A long session fills the model's context, and when Muse compacts it, detail drops out of the summary. So the PreCompact hook writes a handoff file before the compaction, and SessionStart reads the fresh file back into the conversation after it. Type `lit handoff` before you stop and `lit now` when you return; the handoff names what was built, how it was checked, and what is left.

To get the note before Muse compacts on its own, type `lit-handoff auto on 60` (any percent from 1 to 99; `off` and `status` work too). LitMuse then reads Muse's own estimate of how full the context is from its session log and, the first time a session reaches that percent, saves the handoff and asks once for a note. No hook can start a compaction in Muse, so the note ends with a reminder to type `/compact`. A compaction while the session sits idle resumes at your next message, and `litmuse doctor` says so. `litmuse config autoHandoff 60` does the same from a shell.

The installer asks once, with a dial, at what percent this should run for every project: ←/→ move 5 points, ↑/↓ move 1, a typed number sets it, `o` turns it off and Enter keeps what the card shows. It starts at the value in force (off the first time; 40 is a good start), and the answer is saved as `autoHandoffDefault` in LitMuse's `config.json`. A project's own `lit-handoff auto on <percent>` wins over that default, and so does a typed `lit-handoff auto off`, which is kept as a choice. `lit-handoff auto status`, `litmuse doctor`, the card and the Stop hook all read the same value and `status` and `doctor` say where it comes from. Change it later with `litmuse config autoHandoffDefault <percent|off>`, with `install --auto-handoff <percent|off>`, or by running install again. The default is a setting like the others in `config.json`: uninstall leaves it there.

The hook answers with one recorded line:

<p align="center"><img src="./assets/handoff/saved.webp" width="960" alt="Terminal card of muse plugins hook test running the PreCompact hook: status completed, exit code 0, system message LitMuse saved .litmuse/handoff/latest.md." /></p>

The snapshot names the trigger, the session, the route, the plan with its open rows, and recent ledger lines:

<p align="center"><img src="./assets/handoff/latest.webp" width="960" alt="Terminal card of cat .litmuse/handoff/latest.md: the LitMuse compaction snapshot with trigger auto, the route start-work, a plan with 3 ticked and 1 open, the next open row, and three recent ledger lines for edit_file and bash." /></p>

## Extensions

LitMuse's core is complete and works on its own: planning, building, review, research, handoffs and the rest of the skills table need nothing else. The 17 skills that make files and 3D scenes (decks, documents, sheets, figures, design, video covers and 3D scenes; rendering 3D needs Blender, which they do not install) are LitFamily extensions on the extension shelf, [wjgoarxiv-skills](https://github.com/wjgoarxiv/wjgoarxiv-skills); install the ones you use alongside LitMuse to get the full LitFamily experience. In a terminal, `install` and `update` offer the ones not installed yet with one y/N at the end. Someone who has the first ten and never said No is asked only about the other seven. A No is remembered, so the next update does not ask. Without a terminal they print one line, and the first Muse session after such a run says it once more.

Each of the first ten keeps a same-name stub that keeps the id, its `lit` routes and its catalog entry, and either hands over to your installed copy or asks you one y/N question and installs it after a yes. It never builds a stand-in.

| Family | Skills |
| --- | --- |
| `decks` | lit-pptx |
| `documents` | lit-docx |
| `sheets` | lit-xlsx |
| `figures` | lit-diagram-drawer, lit-schematic, lit-scientific-visualization |
| `design` | frontend-ui-ux, visual-qa |
| `video-covers` | lit-typographic-motion, readme-studio |
| `3dscenes` | 3d-director, 3d-build, 3d-lookdev, 3d-assets, 3d-web, 3d-review, 3d-plant (no stub and no `lit` route: install them with `extensions install --family 3dscenes`) |

**Install one by hand.** You rarely need this: say yes when Muse asks, or use `extensions install` below. Clone the shelf once, then install each extension on its own into Muse's user skills, from the Muse edition that wjgoarxiv-skills keeps for it.

```bash
git clone https://github.com/wjgoarxiv/wjgoarxiv-skills
```

Then, for each extension, run three lines from the project you work in, with `<skill>` replaced by its id:

- **Line 1** only reads: it prints each folder Muse could load under that id (your Muse user skills, the personal `~/.claude/skills` and `~/.codex/skills` that Muse also loads, and the project's `.agents/skills` and `.claude/skills`).
- **Line 2** moves an existing copy in Muse's user skills, whole and with any file you added, into a dated folder under `extension-backups/` beside them, where Muse does not look; with nothing there it does nothing.
- **Line 3** installs.

```bash
command ls -d "${XDG_CONFIG_HOME:-$HOME/.config}/muse/skills/<skill>" "$HOME/.claude/skills/<skill>" "$HOME/.codex/skills/<skill>" .agents/skills/<skill> .claude/skills/<skill> 2>/dev/null
D="${XDG_CONFIG_HOME:-$HOME/.config}/muse/skills/<skill>"; B="${XDG_CONFIG_HOME:-$HOME/.config}/muse/extension-backups/$(date +%Y%m%d-%H%M%S)"; [ -e "$D" ] && mkdir -p "$B" && mv "$D" "$B/" && echo "moved to $B/<skill>"
muse skills install <path to your wjgoarxiv-skills clone>/variants/litmuse/<skill> --scope user
```

To update, run the three lines again. To remove one, run the second line and then `muse skills uninstall <skill>`, which then only drops Muse's record of it. LitMuse's installer, its updates and its uninstaller never write that folder, so upgrading LitMuse keeps your copy where it is.

<details>
<summary>What a Muse edition is, and how Muse ranks the copies</summary>

- **Self-contained.** A Muse edition is the skill rewritten to stand alone in Muse: it carries its own helpers, fonts and lockfiles and uses Muse's tools. It sets up any engine it needs (the office runtime, the diagram renderer, matplotlib, the motion engine) on first use from the installed folder, so it needs no LitMuse hook, approval or runtime command.
- **Same id.** The next session lists the copy as a user skill under the same id; `lit` routes then load it, and `doctor` reports it as `INFO moved` rather than an overlap.
- **Where it lives.** The copy lives in `$CONFIG_DIR/skills/<skill>/`, which LitMuse's installer, its updates and its uninstaller never write or remove.
- **Muse's lock.** Muse records each install in its own lock (`$CONFIG_DIR/skills/.muse/lock.json`: source folder, time, file hashes) and refuses to install over a folder that is already there, which is why the second line comes first.
- **Ranking.** A personal copy in `~/.claude/skills` or `~/.codex/skills` ranks below the user skill and shows as shadowed; a project copy in `.agents/skills` or `.claude/skills` ranks above it inside that project.
- **Updating.** Leave out `--force` and `muse skills update`: both rewrite the shipped files in place and keep every other file, so anything a newer edition dropped would stay behind.

</details>

**Let LitMuse run the lines.** `npx @litfamily/litmuse extensions install <skill>` runs the same steps and keeps Muse's lock as the receipt. Every verb that writes first prints its plan. In a terminal it then asks `Install now? [y/N]` (`Update now?` and `Remove now?` for the others; Enter means No), and a yes does the whole job with no second command. `--yes` skips the question; `--dry-run`, `--json`, CI and a run with no terminal never ask and change nothing without `--yes`. The product's own `--yes` on `install` or `update` is not an answer to the pack question, which is asked of a person at a terminal, or by a coding agent that reads `install --agent` and asks its user; the agent runs `npx --yes @litfamily/litmuse@latest extensions install --all --yes` only after an explicit yes. In a Muse session, when a request needs an extension that is not installed, the stub asks you one y/N question and, on a yes, runs the install itself and carries on; a No is not asked again in that session.

<details>
<summary>The <code>extensions</code> verbs and what each one checks</summary>

`install` looks first, stops and names any same-name skill in another folder Muse reads (it never touches that one; `--allow-shadow` installs anyway and only warns), moves an occupied folder aside into a dated `extension-backups/` folder, and then calls `muse skills install`. It takes several ids, `--family <name>` or `--all`. `--from <clone>` uses your own clone; without it LitMuse keeps a shallow clone of only `variants/litmuse` in `~/.cache/litmuse/extensions-src` and refreshes it on each run, and when git or the network is missing it stops before changing anything and suggests `--from`.

| Verb | What it does |
| --- | --- |
| `list` | Each extension: not installed, installed (source, time), user-managed, same-name copies |
| `check` | What needs a look, each with the line that fixes it |
| `update` | Reinstalls only the extensions whose files changed on the shelf |
| `remove` | Moves the folder into the backups, then runs `muse skills uninstall` |
| `prune-backups` | Deletes only dated folders inside `extension-backups/` |
| `prune-versions` | Only explains that Muse keeps one copy of each extension |

```bash
npx @litfamily/litmuse extensions list
npx @litfamily/litmuse extensions check
npx @litfamily/litmuse extensions install lit-docx --yes
npx @litfamily/litmuse extensions update --yes
npx @litfamily/litmuse extensions remove lit-docx --yes
npx @litfamily/litmuse extensions prune-backups --older-than 30 --yes
```

`remove` refuses a folder Muse has no record of, or one installed from somewhere other than a wjgoarxiv-skills edition, and names its path. `prune-backups` is the only verb that deletes. `doctor` runs the same check and prints one line, and the installer adds a line pointing at `extensions check` when it finds something; nothing changes on its own.

</details>

A page made by `frontend-ui-ux`, in full length:

<p align="center"><img src="./assets/parity/lit-frontend-page.png" width="300" alt="A frontend-ui-ux gallery page: dark ledger, phosphor accents, one plate per render, checked at phone, tablet, and desktop widths." /></p>

## Inside one lit turn

A prompt that starts with `lit` goes through four steps, and each one leaves something you can open later. The bottom row shows where all of this ends up: three of the four live in your project, and the route state sits in your home folder, where a planning turn cannot reach it.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./assets/diagrams/lit-route.en.dark.png">
    <img src="./assets/diagrams/lit-route.en.light.png" width="900" alt="Four steps of a lit turn in Muse Code. 1, you type lit plan or /lit review. 2, the UserPromptSubmit hook picks the route from the next word and the reply opens with LIT IGNITED. 3, the skill plugin:litmuse:<route> works, child agents run as litmuse/<agent>, and PreToolUse keeps plan turns in plans/. 4, review-work and litmuse/lit-verifier decide; a Stop hook above holds the turn while plan rows are open. Below, the files each step leaves: .litmuse/handoff/latest.md, which SessionStart reads back; route state in ~/.local/state/litmuse/; plans/<slug>.md and .litmuse/ledger/*.jsonl, appended by PostToolUse; and .litmuse/evidence/<slug>/.">
  </picture>
</p>

<details>
<summary>The four steps, one by one</summary>

1. **Route.** The prompt hook reads the word after `lit` and picks the route. `lit plan` goes to lit-plan, plain `lit` goes to lit-loop, and another `lit` while that route is still running carries it on. A request that ends with `lit` goes to lit-loop with the words before it as the task, and one that ends with `lit-loop` or `litwork` goes to that route.
2. **Load.** Muse loads the route's skill, which may hand parts of the work to child agents such as `litmuse/lit-verifier`.
3. **Work.** During a planning turn the PreToolUse hook lets writes land only under `plans/` and `.litmuse/`.
4. **Review.** The work counts as done when the tests pass and someone looked at the real surface; anything nobody could check is marked unverified. While plan rows are still open, the Stop hook keeps the turn going.

</details>

Here is the same turn drawn as a small process plant. A prompt comes in on the left, the route check sends it to the plan unit or straight to the build unit, and checked work leaves on the right with its evidence. The stream table says which file each stream becomes.

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="./assets/schematic/lit-plant.en.dark.png">
    <source media="(prefers-reduced-motion: reduce)" srcset="./assets/schematic/lit-plant.en.light.png">
    <source media="(prefers-color-scheme: dark)" srcset="./assets/schematic/lit-plant-loop.en.dark.webp">
    <img src="./assets/schematic/lit-plant-loop.en.light.webp" width="900" alt="Process flow diagram of a lit turn inside one Muse Code session, with flow moving along the lines. A lit <task> prompt enters on the left; UserPromptSubmit picks the route, sending lit plan to the plan unit (lit-plan, PreToolUse keeps writes in plans/) and plain lit to the build unit (start-work). The plan file flows into the build unit. Its outlet valve is held by a level controller labelled Stop: holds while rows are open. The draft passes an analyser for review-work and lit-verifier, whose diverter sends checked work out as Done, with proof and Evidence, or back to the build unit as rework. Below, a hook signal fills the ledger tank and the handoff tank feeds the next session, which SessionStart reads back. A stream table lists what each stream leaves on disk: plans/<slug>.md, .litmuse/evidence/, .litmuse/ledger/ and .litmuse/handoff/.">
  </picture>
</p>

<details>
<summary>Reading the plant</summary>

Work leaves the build unit through a valve that the Stop hook keeps shut while plan rows are open, then passes the review analyser. Anything that fails review goes back to be built again. Underneath, the hooks fill two tanks: the ledger of tool events, and the handoff that the next session reads back.

</details>

## Long runs that finish themselves

Say you approve a two-row plan with `yes` and go to lunch. Row 1 changes some code, and row 2 ends with `git push origin feat/qa`. What happens at the push depends on one setting, `autonomy`, and you pick it with `npx @litfamily/litmuse@latest config autonomy zero-touch` or `config autonomy ask`. The new value applies from the next start-work run.

| `autonomy` | The push | How the run ends |
| --- | --- | --- |
| `zero-touch` (the default for a run you start with `yes`, `go` or `lit start plans/<name>.md`) | Skipped and listed; nothing is asked | One end report; nothing waits for an answer |
| `ask` | Parked with its folder | One `WAITING-ON-USER:` list that you answer with one prompt |

**The run without questions.** Before the first step the run saves a restore point: a copy of your project's files in `.litmuse/snapshots.git`, a private store that leaves your own git alone. Then it runs every local step. It refuses only these:

- a push, tag, publish, version bump or release, a Muse host setting or a LitMuse install, and any git command that destroys history, or a commit outside the run charter;
- a secret or settings file, and a write inside `.git`, LitMuse's own state or outside the project (a folder you granted and the system temp folders stay open);
- a download piped into a shell, `sudo`, a working child agent the guard cannot follow, and a tool it cannot check.

A refused step is never parked. The model is told not to retry it or reach the same effect another way, and the run carries on with the next row. A row that cannot be done without a refused step gets a `BLOCKED: <reason>` line.

When every row is ticked and the plan's `## Done when` check exits 0, the run closes itself with one sentence such as `plans/p.md is complete: every row is ticked and \`npm test\` passed.` and names up to three skipped steps, or counts them when there are more. When it ends any other way, the report lists the rows done, the rows blocked with their reasons, the skipped steps (a list headed `Skipped` with their count and "run any you want yourself") and the restore line. Nothing is asked, and your next prompt is an ordinary one.

**The restore point.** The report names the run id. In the project folder, `npx @litfamily/litmuse@latest restore <run id>` puts every saved file back as it was when the run began, and `--exact` also removes files made since. Whatever it replaces or removes is first moved to `.litmuse/restored-over/` and named, and a file older than the restore point stays. The last five runs are kept. The copy leaves out `.git`, `.litmuse`, `node_modules`, `.env*`, `*.pem`, `*.key`, `id_*`, files over 5 MB and folders that hold their own `.git`, so a restore never touches them. A project over 500 MB or 50,000 files is saved without its largest folders. The run names them at the start and in the report, because a change or a delete in there cannot be undone, and it refuses to delete them whole. When even that does not make it fit, the run asks instead, with a line that says so. A restore cannot take back a step that already left your machine.

**The asking run.** With `autonomy ask`, the guard lets through only readers, the plan's check, the repo's own test and check commands, npm scripts its package.json declares (unless one reads like a release), read-only wait loops and scripts inside the project. Any other step, such as the push above, is parked with its exact text and folder, and the model carries on with what is left. A read outside the project and every Scope root is refused with a hint to add a `Scope roots:` line. When the run has done what it can, it ends in one of two ways. If every row is ticked and the check passes, it closes itself as above. If something needs you, the last reply is one inbox that starts with `WAITING-ON-USER:`. It lists the newest parked steps whole, numbered, outward ones first, with a folder only when it differs from the project root, then the rows that are waiting or impossible, then the answers, one per line. Every refusal on the way opens with `Not a crash: LitMuse's start-work guard stopped this call on purpose.` You answer with one prompt:

- `lit approve` runs the shown local steps, such as a folder made in a read-only Scope root, and grants the shown folders.
- `lit approve x`, typed exactly, also runs the shown outward steps: push, tag, publish, delete, install.
- `lit deny` drops every parked step and keeps refusing it. `lit clear` empties the list and refuses nothing, so a step can park again. `lit skip-row 2` skips row 2. `lit pause` and `lit resume` stop and restart the run. `lit lane-finalize <lane>` closes a helper whose record went stale, so the run can finish.

An answer to a list shown more than 30 minutes ago runs nothing and shows the list as it is now; the next answer runs that one. A list of only `git push` and `git tag` steps still counts while the queue and your branches, tags and remotes are as they were. A parked step the run did not ask for again in 12 hours drops off the list. Every step is checked again before it runs, and a step that runs past 100 s is stopped and stays parked. A step that fails stays parked and holds back only the later steps parked in the same turn; the rest still run, and the reply names each failed step.

**In both modes.** A secret file, your real home folder and any command that prints a stored credential or the whole environment (`printenv`, a bare `env`, `export -p`, `gh auth token`, `git credential fill`, `cat .git/config`) are refused outright and never parked, so no answer can replay them. `lit cancel` ends the run from any folder of the project, and a second session of the project may watch the run and may not change anything until you type `lit cancel` in the first or 15 quiet minutes pass. A script inside the project can still do whatever its author wrote, so keep the plan's own scripts honest. Muse shows no hook text, so the completion line, the report and the inbox reach you through the model, which the hook tells to repeat them word for word.

Three optional plan lines shape the run. `Run charter: commit on feat/qa in .` lets it make plain commits on that branch, in a repository outside the project too when a writable `Scope roots:` line covers it; amend, `--no-verify`, `git add -A`, push and tag stay out, and `git merge`, `cherry-pick`, `revert`, `rebase`, `am` and `pull` need the charter for the current branch as well. `goal: native` also arms Muse's own goal, which always ends itself on a `WAITING-ON-USER:` reply or after 30 turns. A row the model cannot do gets `IMPOSSIBLE: <reason>` under it, and the run moves on.

**A second look at a plan or a run.** `lit crucible` works on a plan that already exists, in two more modes beside the pre-planning packet. On a plan with no ticked row it is a premortem: up to five likely causes of failure, each with the evidence, the plan row it hits and one small check, the rows where the run would wait for you, and signs that mean stop, in 25 lines at most (`Nothing serious found.` is a valid answer). On this session's run, or a plan with ticked rows, it is a mid-run check that answers exactly one of `CONTINUE`, `FIX` or `STOP`. A fresh read-only `litmuse/lit-verifier` helper judges it from file paths and raw git output, never from the session's own summary; with no helper, the session judges and says so. `FIX` edits only plan lines and asks first when the goal, the scope, a run charter or the `## Done when` check would change. `STOP` writes `BLOCKED: <decision>` under the row and leaves the run open. Neither ticks a row or ends the run, and neither turn writes a plan. The plan is the one named in the prompt (`lit crucible plans/p.md`), else this session's run, else the plan waiting for your `yes`, else the only open plan; several open and no path, and it asks which. A path to a file that is missing or holds no task rows is reported as not found, and no other plan stands in for it. With no plan, or a brief of your own after the word, you get the packet as before. The banner names the mode. The Stop hook offers the check once per row, with the second nudge for a row that did not move; never the first nudge, and not while rows are being ticked. Muse draws no hook text, so the offer goes to the model, which says it. lit-plan adds one optional line for a plan of eight or more rows or one with a push, publish, migration or delete row, and start-work names the two moments to use it: right before a step that is hard to undo, and when a fact the plan relied on proves wrong.

## What a planning turn may do

`lit plan` turns are planning only, and the PreToolUse hook holds that line with an allowlist. Anything unlisted is refused, including MCP tools and tools a later Muse release adds. If the route state goes missing or breaks during a plan turn, the limit stays on.

<details>
<summary>The allowlist, tool by tool</summary>

- **Read-only tools:** `read_file`, `search`, `read_skill`, `web_search`, `web_fetch`, `read_memory`, `work_status`, `work_list`, `subagent_status`, `subagent_wait`, `subagent_read_result`, `subagent_cancel`, `request_user_input`, `get_goal`, `cron_list`.
- **File writes** (`write_file`, `edit_file`, `apply_patch`, `delete_file`) only inside `plans/` and `.litmuse/`, after `..` and symlinks are resolved.
- **Shell** (`bash`, `exec_command`, `shell`) only for one plain command from `ls`, `cat`, `head`, `tail`, `wc`, `rg` or `git log|status|diff|show`, with listed flags and no `;`, `&`, `|`, `<`, `>`, backticks, `$` or line breaks. `bash_input` is refused.
- **Child agents** only as read-only `litmuse/*` agents (lit-planner, librarian-researcher, lit-verifier, quality-reviewer and the Korean prose agents).

Route state lives outside the project, under `~/.local/state/litmuse/`, so no tool in a planning turn reaches it. Each hook's declared command carries a digest of its code, so when an update changes a hook, Muse asks you to approve it again.

</details>

## Skills and helpers, on their own

Start a prompt with `lit`, and LitMuse picks the skills that fit and gives the model the key steps of each. A plain `lit <task>` runs lit-loop with every skill the task fits, up to eight beside the route. `lit +debug` adds debugging, `lit refactor` is a route of its own, and `litmuse why "<prompt>"` shows the route, the rule that chose it and the skill plan for any prompt without running anything.

Seven skills ride along with their key steps, a few lines each, so the model has them without loading the whole skill: debugging, refactor, review-work, litresearch, structural-search, lit-humanizer and lit-crucible. Before its first file change the model writes one line, such as `Skills: litresearch use` (or `litresearch skip: <reason>`), and follows the steps. It repeats the line in its closing reply, the only reply LitMuse can check. A planned skill that was neither loaded with `read_skill` nor skipped is asked for once at the end of the turn, and the full skill stays available when the key steps are not enough.

The model also calls helpers when the task has the shape that pays for them. The ladder has four rungs, read from the words of your prompt:

- **Review.** A risky change (migrations, security, login or token code, releases) gets one fresh reviewer before the model calls it done. The reviewer is told to stop after about five minutes and report the likeliest failures first.
- **Fan-out.** For dozens of similar items, the model first asks you once, with the size and cost, and works through them itself until you say yes.
- **Parallel.** Work across several named packages gets one helper per package, in its own worktree when it writes files. The model merges them and runs every package's tests itself.
- **Explore.** A whole-repository read starts one read-only explorer that returns a short list with file and line.

Everything else, including a small fix, stays a single pass. During a start-work run the helpers follow the run guard: only the read-only `litmuse/*` agents start at first, and `litmuse/lit-executor` starts once your Muse has named a child session to the SubagentStart hook, so the child's own calls meet the same guard.

Nothing here happens without the word `lit`. A prompt that does not start or end with `lit` starts no route, no plan guard, no run, no skill steps and no helper. It can get two things: the answer to a message that only asks where things stand (`what should I do now?`), and the one suggestion described under [Suggestions without `lit`](#suggestions-without-lit). Otherwise it gets nothing.

## Hooks

LitMuse ships 10 hooks. Muse runs them only after you approve them, and each hook's declared command carries a digest
of its code, so an update that changes a hook asks you again.

| Hook | What it does |
| --- | --- |
| SessionStart | LitMuse context and routes. After a compaction it re-injects the saved handoff once and, when a start-work run or lit-loop goal of this session is active, tells the model once to read the handoff and continue the current row. It adds the answer style you chose with `litmuse style`. |
| UserPromptSubmit | `lit` activation. A later `lit` while its route is active continues it, `lit <other route>` switches, a bare `lit` resumes a started plan, and `lit new` or `lit restart` starts over. During a start-work run it answers `lit approve`, `lit approve x`, `lit deny`, `lit clear`, `lit skip-row [N]`, `lit pause`, `lit resume`, `lit lane-finalize <lane>` and `lit cancel`; it also answers `lit-handoff auto`, `lit check-back`, `lit prune`, `lit invite @id` and `lit workflow`. `lit now`, or a message that only asks where things stand, is answered first and changes no record. For a `lit` work prompt it plans the skills, sends the key steps of seven of them and, when the prompt's words show the shape, one helper line (explore, parallel, fan-out or review). Any other prompt without `lit` gets one suggestion note, or nothing. Deadline 110 s, for one replay. |
| PreToolUse | During lit-plan: writes through write_file, edit_file, apply_patch or delete_file stay inside `plans/` and `.litmuse/`, shell commands are read-only, and only read-only LitMuse agents may be spawned. During a start-work run: skips (`zero-touch`) or parks (`ask`) the steps the run guard will not let through, refuses secrets, host homes and credential printers in both modes, and allows `create_goal` for a `goal: native` plan and after you answered `yes goal` (or `yes` to a goal question), and refuses any other goal. On every route: guards against clustered negations and clustered hedges that a write adds to Markdown or text prose. |
| PostToolUse | The tool ledger, plus the whole-line comments an edit added for comment-checker and an advisory lit-humanizer check on written prose. It moves the card's stage (a test file written, a row ticked, a plan saved), records code edits and check runs for the receipt gate, names the skill plan on the first file change, and, after an edit in a lit session, adds only the checks that edit earned. |
| PostToolUseFailure | Ledger. |
| Stop | A lit-plan turn ends after its plan file exists, and a one-word `go` in the same session within 2 hours then starts that plan with start-work. An approved start-work run is driven by one decision per stop (continue, wrap-up, done, impossible) with the Done-when check capped at 90 s; a run without questions ends with its report instead of a wrap-up inbox. It also asks once for a planned skill that was neither loaded nor skipped, runs the receipt and interface-probe checks below and the automatic handoff; litgoal keeps going while criteria are open, at most 3 holds in a row without progress. After a compaction that SessionStart did not answer, the first of these continuations also says to read the handoff; it is the same held turn, never a second one. Deadline 100 s. |
| PreCompact | Writes `.litmuse/handoff/latest.md` before Muse compacts; a compaction inside a helper writes `child-<session>.md` and leaves the main note alone. Hooks cannot ask for a compaction or start a turn, so a compaction while the session is idle resumes at your next message (`litmuse doctor` says so); `lit-handoff auto on <percent>` (below) asks for a handoff before that. |
| SubagentStart | The return format for child agents. During a start-work run, a child session the payload names follows its parent's run guard. |
| SubagentStop | Ledger lines. |
| SessionEnd | Ledger lines. |

### Checks around a turn

- **Automatic handoff.** `lit-handoff auto on <percent>` (1-99; off until the install dial or `config autoHandoffDefault` sets a default), `off`, `status`, per project in
  `.litmuse/handoff/auto.json` (an explicit `off` is kept there as a choice and beats the user default). Stop reads Muse's own context estimate from the session log and, the first time a
  session reaches the percent, saves the snapshot and asks once for a handoff note. `on <percent> compact` is accepted
  but cannot compact: no hook can start a compaction in Muse, so the note ends with a reminder to type `/compact`.
- **Context pressure.** When Muse's session log records a model call that failed on the context limit, or a
  compaction, the next prompt tells the model once to reread HANDOFF.md, the active plan and the run ledger. Words in a
  prompt or a reply never raise it.
- **Receipts.** `litmuse config receiptGate off|shadow|enforce` (default shadow): after a lit-loop, litwork or
  start-work code edit with no passing check since, shadow logs to `.litmuse/receipts/<session>.jsonl` and enforce
  holds the turn (twice per prompt at most). `litmuse config verifyNudge on|off` (default off) holds any turn once per
  code edit that no check followed. A README edit, a project with no known check, or unreadable state passes.
- **Interface probe.** A lit turn that edits a file the browser renders (`.html`, `.css`, `.tsx`, `.vue` and the like)
  is held until a browser probe passes (`npx playwright test`, `agent-browser`, `lighthouse`, `pa11y`, `cypress run`)
  or the reply has one `Interface limitation: <why>` line; twice at most, never for a backend-only change.
- **Interface modes.** An interface request plans frontend-ui-ux with a mode from its wording: build, polish, audit or
  harden. An audit is read-only: edits are refused until a prompt asks for a fix.
- **Earned checks and rule files.** After an edit in a lit session the model hears only the checks that edit earned
  (code check, interface probe, comment check). Rule files in `.muse/rules`, `.claude/rules` and `.cursor/rules`:
  `alwaysApply: true` arrives at session start, a `globs:` rule after the first matching edit, a description-only rule
  never. On Windows a Git Bash rule is added at session start. A Word, PowerPoint or PDF file a shell step just made is
  read back and checked for drafting residue.
- **Newest plan.** Session start names the newest valid `plans/*.md` with open rows, also from a nested folder, unless
  the session already runs another plan.
- **Workflow and check-back.** `lit workflow <task>` (or `lit ultracode`) proposes a run with litmuse/* helpers and
  starts none until you type `yes` (`LITMUSE_WORKFLOW=0` turns the proposal off). `lit check-back` reports saved state
  (run, plans, goals) in a read-only turn, with a one-line "no change" when nothing moved; a timer for it is made only
  after you type `lit check-back schedule`.
- **Park notice.** `litmuse status --card --watch` sends one terminal notice (OSC 9) per parked step, naming it and
  `lit approve` / `lit deny`; it approves nothing. `litmuse config parkPing off` turns it off.
- **Helpers in a run.** `litmuse/lit-executor` may start inside a start-work run once this Muse has named a child
  session to SubagentStart, so the child's own calls meet the run guard; until then it is parked like any working child.

The full planning-turn allowlist that PreToolUse enforces is under
[What a planning turn may do](#what-a-planning-turn-may-do).

## The live record behind the card

Muse's `/hud` shows fixed fields only, so the hooks keep a live record of their own: the route, plan progress and
running child agents, plus each session's liveness (PostToolUse says alive, Stop idle, SessionEnd ended).
`/lit-status` and `npx @litfamily/litmuse status --card` show it.

- **Other sessions.** The card lists other sessions of the project running first, then idle.
- **Finished work.** It keeps a finished start-work as done for a minute.
- **herdr panes.** It names a herdr pane session `<skill> · <pane>`.
- **Updates.** It says `restart to <version>` when a newer LitMuse was installed after the session started.
  `litmuse update` asks the npm registry first; when a newer release exists it names it, prints
  `npx @litfamily/litmuse@latest update` and exits 1, and `--offline` skips the check and says so. Only a plain version
  (`1.2.3`, `1.2.3-beta.1`) counts as an answer; anything else is neither printed nor cached. `doctor`'s version
  warning names the same line.

### The sunset and `--watch`

In a person's terminal the card is framed and carries a sunset scene in the cells its words leave free. That needs
stdout to be a terminal, 256 colours or truecolor (`COLORTERM` says truecolor, or `TERM` names 256 colours; at 256 colours
the same card is drawn with the nearest palette colours and prints no 24-bit escape), `NO_COLOR` to be unset, `COLORFGBG`
not to name a light background, and at least 64 columns. At 256 colours a terminal that does not say its ground (macOS
Terminal.app, `TERM_PROGRAM=Apple_Terminal`, whose default profile is light) keeps the plain card; `COLORFGBG=15;0` says the
ground is dark, `LITMUSE_CARD=framed` draws the card regardless, and `LITMUSE_CARD=plain` never does. Anything else, and every pipe and `--json`, prints the plain card,
with no row wider than the terminal (a cut row ends in `…`); `litmuse status` prints one line, `card: framed` or
`card: plain, <the reason>`, so a plain card is never a silent fallback. The sun sits on
the lowest three rows in a run that leave it room, and the card grows when no rows do. A pane too short for the card
loses rows from the bottom of its body.

Where each part comes from:

| part | source |
| --- | --- |
| state, stage map, count | the workflow stack the hooks keep in `.litmuse/workflow-stack/` |
| task and criterion gauges | the plan's ticked rows, `.litmuse/goals/` |
| lanes and their clocks | SubagentStart and SubagentStop, in the stage record |
| skill chips | the route and the skill plan of the prompt that started it, in the stage record |
| last tool | the session's ledger, written after each call, for 15 minutes |
| running task | PreToolUse records a shell call after the guard lets it through, PostToolUse and PostToolUseFailure close it; stale after a while; kept for the project root, also from a sub folder. Control characters become spaces; URL credentials, `-u user:password`, secret query parameters, the values of secret-named flags and headers (attached too, or read from a redirect), mysql `-p<value>`, `NAME=value` assignments and token-shaped words are masked, then the text is clipped to 200 characters |
| `‖ waiting on you` | the start-work inbox or a `WAITING-ON-USER:` hold, cleared by your next prompt |
| `ctx ~12%` | the gauge moves at every percent (the cell being filled fades in; round ends draw eighth blocks); Muse's estimate of its last prompt, in its session log, over the model catalog's window when every listed model has the same one; tokens alone otherwise |
| branch | `.git/HEAD` |

Muse keeps its 5-hour and weekly limits in no file, so the card does not show them. What it adds from the same session
log and the run record:

- **Model and prompt.** The model and effort, the window as `1m` or `<n>k` when the catalog agrees on one size, and the last
  user prompt clipped to 60 characters with control bytes blanked.
- **Turn weight.** `turn +<tokens> · cache <n>%` on the bottom edge, summed since the last user line (`950`, `1.7k`,
  `1.2M`). No usage this turn hides it; the cache share is hidden when the host sent no cache field, or when its
  `usage_includes_cache` is `unknown`.
- **Waiting.** A parked step with an open task shows `<n> parked`. When every open row is `BLOCKED` or `IMPOSSIBLE`, the
  card shows `paused · approval needed` while a parked step can run, and `paused · waiting on you` with the top edge on
  `YOUR TURN` when nothing can. A reply that starts `WAITING-ON-USER:` sets the same mark until your next prompt.
- **Quiet helper.** A running lane with no activity for 10 minutes turns amber: `quiet for 12m` and `wake it?`.
- **Handoff.** `handoff@60%` while this project's automatic handoff is on, `handoff ⚠` when the saved setting does not add up.
- **Club.** After `litmuse invite @id` and with `config club on`, the card is gold with `★ club`.
- **Fire words.** While Muse works and the route records no stage, the top edge says a fire word (`KINDLING`, `FANNING THE
  FLAMES`) where it said `LIVE`. The word changes every ten seconds, and only words that fit are used. Stage names and
  `YOUR TURN`, `DONE` or an error stay as they are. `litmuse config spinner off` brings `LIVE` back, and an update keeps your
  choice. Muse's own window cannot show these words today, because Muse has no setting for its working text; you see them
  only on this card, in a second terminal.
- **Settings.** `config look`, `motion`, `accent`, `appearance` and `band` set the card (`LITMUSE_CARD`, `LITMUSE_MOTION`,
  `LITMUSE_ACCENT`, `LITMUSE_HUD_APPEARANCE` win when set). A light appearance keeps the framed scene off. `NO_COLOR`,
  `TERM=dumb` and a locale that is not UTF-8 draw no colour escapes, and `NO_COLOR` wins over a forced depth.
- **Notices.** `config notify finish|finish+sound` sends `LIT complete · <detail>` when a plan or goal finishes, or `LIT turn
  finished · <title> · <duration>` when a turn of 3 minutes or more ends; `finish+sound` adds a terminal bell. `config
  parkPing` sends one notice per parked step. Each is recorded before it is sent, so a retry never sends it twice, and none
  approves or runs anything.
- **Evidence.** `litmuse evidence [--tab criteria|lanes|gates] [--json]` prints the goal criteria with their evidence, the
  helper lanes and the gate outcomes as plain text, and writes nothing.

Round ends on pills and gauges are decided once, by the terminal: Windows Terminal, VS Code, WezTerm, Ghostty and kitty
draw them; over SSH they are off; otherwise they are on when an icon (Nerd) font file is in the system's font folders.
Only file names are read, at most 4000 of them, three folders deep. A choice saved by an older install is ignored. The
installer's cards follow the same rule.

`litmuse status --card --watch` uses the alternate screen and restores it on `q`, Esc, Ctrl+C, SIGTERM, SIGHUP or an
error. It reads the record at most once a second and paints eight frames a second in between, sending only the rows
that changed. It moves while a route is active, its session has not stopped since the record last changed, and either
changed in the last 15 minutes; otherwise no frame is drawn. `LITMUSE_MOTION=off` (or `reduced`) holds it still. When
stdout is not a terminal, `--watch` prints the card once.

## The start-work autopilot

A start-work run that the user started with `yes`, `lit start plans/<f>.md` or `go` aims to finish with nobody at the
keyboard. The start approves the plan as it reads then; its `Run charter:` and `Scope roots:` lines are bound by hash,
so an edit after the start grants nothing. The consent binds those grant lines only: the rows and the Done-when check
stay free to change while the run ticks them, and a plan with no such line stores the digest of empty text on purpose
(a charter line added later then changes it, and the run drops to project grants).

### Two ways to run: `autonomy`

`litmuse config autonomy zero-touch|ask` picks how the next start-work run treats a step it may not allow. Without a stored
choice, a run the user started (`yes`, `go`, `lit start plans/<f>.md`) is `zero-touch`, and any other run is `ask`.

- **`zero-touch`.** At the run's start LitMuse records a restore point, then runs every local step and refuses only: a
  forbidden action (push, publish, tag, version bump, release, a host setting, a LitMuse install), a git command that
  destroys history, a commit outside the run charter, a secret or settings file, a write inside `.git`, LitMuse's state
  or outside the project, a granted write root and the system temp folders, a download piped into a shell, `sudo`, a
  working child agent and a tool the guard cannot check. A refusal is never parked: the run record keeps it as a skipped
  step (`skipped`, at most 64), the model is told not to retry it, and the end report lists it. The run closes itself on
  the `done` decision below, or ends by itself with one report (rows done, blocked rows with their reasons, rows no row
  change moved, skipped steps, the restore line) and nothing waits for an answer.
  The guard reads a command the way the shell does (quotes joined, escapes and `$'..'` decoded) and looks through
  wrappers (`nice`, `env`, `timeout`, `flock`, `xargs`, `time`, `su -c`), package launchers (`npx`, `pnpm dlx`,
  `yarn exec`, `npm exec`), shell bodies (`bash -c`, `eval`, `env -S`, here-strings, alias and trap bodies, `find -exec`)
  and a script this run wrote or changed (also when it is written and run in one command or piped into an interpreter).
  It judges what a command means: text that is only written into a file (a `cat` document, an edit in inline Python) is
  data, so a note about `git push` is no push, and a name set once to a plain value stands for that value. A Node or
  Python script the run wrote is judged by the programs it starts, each as if typed; one the guard cannot read in full is
  judged by its text. A shape it cannot resolve (a program built from an expansion, a preload or loader flag, a program-picking
  setting such as `GIT_SSH_COMMAND` or `NODE_OPTIONS=--require`, a zsh glob qualifier) is skipped as a call the guard
  cannot check, and an upload, a remote copy, a registry or `gh` write, and a secret read are refused. Limits: it is
  not a sandbox against hostile code. A script a written script imports, a program the run compiled, a `conftest.py`,
  `pytest.ini` or `sitecustomize.py` the run wrote, and a bare git repository whose config the run wrote are not
  followed, and an old script keeps running whatever it holds.
- **`ask`.** The default is to park, as the bullets below say.
- **The restore point** is a commit `refs/runs/<run id>` in `.litmuse/snapshots.git`, a private bare store written through
  a private index, so the project's own git (its index, refs and hooks) is never touched. It holds ignored files too
  (plans, handoffs, evidence). Left out: `.git`, `.litmuse`, `node_modules`, `.env*`, `*.pem`, `*.key`, `id_*`, any file over
  5 MB, and a folder that is a git repository of its own. A project over 500 MB or 50,000 files is saved without its
  largest folders, as `refs/partial/<run id>`, and the start note, the report and `restore` name them: a change or a
  delete in there cannot be undone, and the run refuses to delete them whole. Files over 5 MB do not count toward the
  500 MB. A project with too much directly in its own folder, no git, or a store that cannot be written gives no restore
  point, and the run then asks and says so. The last five run refs stay, both kinds together.
  `litmuse restore <run id> [--exact]` run in the project folder writes the saved files that differ, byte for byte;
  `--exact` also removes files made since. A restore deletes nothing: what it replaces or removes is moved to
  `.litmuse/restored-over/<run id>-<time>/` and named. Files older than the snapshot, files that were too large to save,
  and anything inside a repository of its own stay. It exits 1 with a reason when the store
  or the run id is missing.
- **In both modes** a command that prints a stored credential or the whole environment (`printenv`, a bare `env` or one
  called by path, `export -p`, `declare -x`, a bare `set`, `gh auth token`, `gh auth status -t`, `git credential fill`,
  `cat .git/config`, an inline `python3 -c` or `node -e` that prints the environment) is refused and never parked, so no
  answer replays it. Code handed to a program as an argument (`awk` with `system()`, `sed` with `e`, `perl -e`, `git -c`
  with an alias or a hook path, `xargs … sh -c`, `ssh`, `tmux`) is judged as that code, and a program or verb built by
  shell expansion (`x=push; git $x`) is skipped or parked and does not run.

### Guard, state and decisions

- **Parked steps.** In `ask` mode PreToolUse sorts each shell step, and the default is to park. Only these run: readers in their
  read-only forms, the plan's own Done-when check, the repo's own test and check commands (`npm test`, `npm run
  test|check|lint|build|typecheck`, `node --test`, `pytest`, `cargo test`, `go test`, `make test`), script runners
  (`node`, `python3`, `sh`) on files inside the project, and `git add` plus `git commit` under a run charter. Plain
  reads run too: a `gh api` GET, `gh pr list`, `gh pr view` and `gh run view` on github.com (`--hostname`, a
  `HOST/OWNER/REPO` repo or a URL on another host parks as X), `ps` without `e`/`E`, `muse plugins validate <dir>`, and
  `git -C <dir>` reads in a granted folder; a read outside the project and every Scope root is refused with a hint to
  add a `Scope roots:` line. `npm run scan:*` runs as a check and `npm run sync:*` parks as B. `npm test` and
  `npm run <name>` (also through `npm --prefix <folder>` inside the grants, with `-- args` whose paths stay inside) run
  when the folder's package.json declares the script, unless its name reads like a release (publish, release, deploy,
  version, push, tag, bump) or its body, its pre/post scripts or a script it calls (`npm run`, `npm test`,
  `npm-run-all`/`run-s`/`run-p`, three levels deep) has the word publish, version or dist-tag after npm, pnpm or yarn
  (`npm --version`, `npm run check:version` still run), a git commit, push, tag, reset, clean or config, `gh … release`
  or `changeset publish|version`; those, an undeclared script and a call the guard cannot follow (a pattern,
  `--prefix`, `-w`, `--filter`, `$npm_execpath`) park as X as before. A
  verb the guard does not know (`dd`, `tar`, `ln`, `chmod`, `truncate`, `install`, `patch`, `go run`, `cargo run`,
  `uv run`, `awk`) parks as X, and so does a shell redirect into the workspace; files are written with the file tools,
  which the guard checks path by path. A step the guard will not let through is parked with its exact text, folder,
  row and tier, and the model is told to continue:
  a read-only line passes by what it does over any join (`;`, `|`, `||`): a reader's globs are expanded and each match
  checked, and a flat `for … in …; do …; done` is unrolled and runs when every copy only reads. A flat
  `until|while <cond>; do <body>; done` wait loop runs when every part is a read verb or a git read (`test`, `grep`,
  `tail`, `sleep`, `echo`) with no redirect but to `/dev/null`; a write, a program, a test run, a nested loop, `!`,
  `$(…)` or backticks keep it held. Local undoable steps
  run unasked and go to the run ledger as `step.ran_unasked`: `git switch -c`, `git switch <b>`, `git checkout -b`,
  `git mv` onto a new path, and `touch`, `mkdir`, `cp` or `mv` when every path they land on is new and inside the
  workspace. `date`, `docker ps`, `docker images` and `docker system df` read.
  Tier B is `touch` or `mkdir` on a path that exists, a new path under `.litmuse` or in a `(read)` Scope root; tier X is push, tag, publish,
  bump, reset, clean, every delete, overwrites, installs, network tools, unknown git subcommands, non-check package
  scripts, anything outside every root and an uncovered commit; held steps (a glob on a write, `$` beyond a flat loop's
  own name, `$(…)`, nested loops and wait loops that do more than read, `sh -c`, `eval`, `sudo`,
  decoders, `bash_input`) are listed and never replayed. Secrets (a home-folder file named as a token, credential,
  secret, password or API key counts), the real host home, `.git/hooks`, `.git/config` and
  the run state are refused and never stored, and so is any shell write into the real host home outside the workspace.
  Links are followed through their whole chain (16 hops); a loop or a longer chain is refused, and a `name=value`
  operand such as `dd of=` and a `REV:path` or index operand such as `git show HEAD:.env`, `git show :.env` or `:0:.env` are checked as paths. A reader's unquoted glob or brace, in the workspace or out (`cat .env*`, `cat *.pem`, `cat .{env,x}`), is expanded with the folder listing and every match is checked; a glob the guard cannot expand (an unreadable folder, `..`, `**`, a partly quoted word, more than 256 matches, no match at all except an option word such as `--include=*.mjs`, or a `[[:class:]]`, `[[=x=]]` or `[[.x.]]` bracket) is held. The native `search` tool over a folder that holds a protected place (the home folder, `/`) is refused. Secret names match case-insensitively (`.ENV`, `ID_RSA`), and a repo `.npmrc`, `.netrc` or `.pypirc` counts as a secret. A write, move or remove whose target is, holds or sits inside the run state (the hook state folder, the workspace `.litmuse` folder, its session records) is refused, so `mv .litmuse x` and `rm -rf .` are refused, while a copy or move into an existing folder is checked as the file it lands on (`cp src/a.mjs .` makes a new path and runs unasked); file tools get the same checks. `grep -f` with a pattern file outside the project is held, clusters (`-rf F`, `-rfF`) included. `sort` and `file` options are read from an allowlist, short clusters (`-uo F`) and abbreviated long options (`--out=F`, `--comp`) included; anything else is held. A recursive reader (`grep -r`, `grep -d recurse`, `rg`, `rg --files`, `find`, `find -L`, `diff -r`, `ls -R`, `tree`, `du`) over a folder that holds a protected place (`grep -r x ~`, `grep -r -eKEY ~`, `find -L /`) is refused; a pattern given with `-e`/`-f`, attached or not, leaves every operand a path. Writes into any `.git` folder are refused, a linked worktree's git dir outside the workspace too. A record that fails its seal keeps every `lit deny` answer from a journal beside it. A state file that does not parse keeps the planning limits and still refuses protected reads (`read_file ~/.ssh/id_rsa`, `cat .env`); `lit cancel` replaces it and ends the run, and on a healthy run it drops the parked steps and turns the guard off. When `lit approve x` runs the step a BLOCKED row was waiting on, the next stop tells the model to remove the BLOCKED: line, finish and tick the row, and go on. A write tool aimed outside the workspace parks a path boundary. Readers that hide a write or a program are
  judged by it: a sed script other than p/d/q/s (w, W, r, R, e, s///w, s///e, `-f`), awk with system, getline, `|`
  or `>`, `rg --pre`, `rg --hostname-bin`, `sort --compress-program`, `git grep -O`, `less`/`more` with a `+command` and jq reading `env`, `$ENV` or `input_filename` are held; `sort -o`, a second `uniq` operand,
  `tree -o`, `git --output` and `find -fprint` count as writes to their target. Any tool the guard cannot read
  (cron, MCP servers, tools a later Muse adds) is held. A step over 2000 characters is refused and never stored, so no call can grow the run record. The guard fails closed: during an active run, a call it cannot read (too large, malformed) or check (an error while saving or reading the run state) is denied. Muse cuts hook output at 16 KiB, so every injected message stays
  within 12 KiB of UTF-8 after JSON escaping, and the inbox shows only the parked steps that fit its budget; the rest
  are counted as "(N more parked, not shown)" and stay out of the list the next answer replays. Caps: 32 B steps, 16 X steps, 16 paths.
- **Runner residual.** A script inside the project can do anything its author wrote, a push included, and the guard
  lets it run because it cannot read the script's effects. The same holds for the repo's own package scripts named
  test, check, lint, build or typecheck, and for any npm script the package.json declares: the release-word check reads
  only the script text, so a script that calls a file which publishes still runs. A runner aimed at a script outside the project, or any other package
  script, parks as X. A script inside the project can also read `seal.key` in the state folder, because the guard reads only
  the commands it is handed; a script that does so can forge a sealed record. A replayed step that starts its own
  session with `setsid` leaves the process group, so the group kill at 100 s does not reach it.
- **Child lanes.** BLOCKED: Muse is not known to name the child session in its SubagentStart payload, so a child's
  tool calls cannot be tied to the run. During a run only the read-only `litmuse/*` agents start; any other
  `subagent_spawn` is held and listed in the inbox (skipped in a run without questions). The hook binds a child when the
  payload names it, and once this install has recorded that SubagentStart named a child session
  (`$XDG_STATE_HOME/litmuse/host-facts.json`), `litmuse/lit-executor` may start inside a run, so the child's own calls meet
  the run guard. A helper whose record went stale is closed with `lit lane-finalize <lane>`, typed in the session that owns
  the run.
- **Sealed run state.** The run record sits in LitMuse's state folder, which the guard refuses to read or write, and
  every save carries an HMAC whose key lives in the same folder (`seal.key`, mode 600). A record that fails its seal
  loses its parked steps, snapshot, paths and grants, and the next approval word runs nothing and says so. The inbox
  names its list and a 12-character digest of the shown steps; replay refuses a list that no longer hashes to it.
- **Run charter.** `Run charter: commit on feat/qa in .` allows plain `git add <files>` and `git commit` on that branch
  in that repo, with the branch read from `.git/HEAD` (or a worktree's `gitdir:`) at call time. A repo outside the
  project counts only under a writable Scope root, whether the command reaches it with `git -C` or `cd`; a `-F`
  message file must sit in that repo, the project or the temp folder.
- **Stop decision.** Each stop reads the plan once. `done`: every row is ticked, the `## Done when` check (allowlisted,
  no shell, 90 s cap; a timeout is kept for the turn and, at the next stop in the same plan state, handed to you: the
  run closes and says the check timed out, so run it yourself) exits 0, no lane runs and nothing outward is parked (an X step,
  or a held step whose verbs go outward: push, publish, tag, a network tool, an outside delete, and any verb behind a
  wrapper or shell keyword such as `nohup`, `timeout` or `if`, after a flag of `sudo`, `env` or `command`, inside
  `( )` or `{ }`, typed into a running shell, or
  `find -delete`/`-exec`; a held step from another tool, such as cron or an MCP server, does not count); the run
  closes with one sentence that also names up to three steps it set aside, or counts them and points to the session's
  ledger when there are more. `continue`: it names the next open row. `wrap-up`: at
  most two nudges for one unchanged plan state, then one inbox, then silence until something changes. `impossible`:
  every open row carries `IMPOSSIBLE:` and nothing is parked.
- **The inbox** starts with `WAITING-ON-USER:` and shows, per tier (X first), the newest 8 parked steps whole and
  numbered, with a folder only when it differs from the project root; the rest are counted per tier, held steps are
  counted on one line by reason, then come the waiting and impossible rows, lanes running 30+ minutes, and the answers
  one per line under `Answer with one of:`. Every start-work park and refusal opens with `Not a crash: LitMuse's
  start-work guard stopped this call on purpose.` Drawing it records a snapshot; `lit approve`
  runs only the shown B steps and grants the shown paths, `lit approve x` (the exact whole prompt) also runs the shown X
  steps. Each replay is re-checked first, runs through `/bin/sh -c` in its folder as its own process group, which is killed whole (background children
  too) when it ends or at 100 s; a timed-out step stays parked
  as timed out, and a later answer holds it instead of running it again, so the steps behind it still run; its output tail reaches the model labelled untrusted inert data. A step that exits non-zero stays
  parked and stops only the later steps parked in the same turn; steps parked in other turns still run, and the reply
  names every failed step. An answer to a list drawn more than 30 minutes ago runs nothing and draws the list again,
  which the next answer runs, unless it is still the queue and holds only `git push` and `git tag` steps whose branches,
  tags, HEAD and remote settings are unchanged. A step parked again after a file it names changed leaves the drawn list
  and is shown once more. A held step and a plain remote read (`git fetch`, `npm view`) do not keep a finished run open. A parked step not asked for again in 12 hours is dropped when the run record is read
  (counted in `expired`); path boundaries stay. `lit deny` drops every parked step and
  keeps those commands refused; `lit clear` (`lit 비우기`) empties the list, held steps and paths too, and refuses
  and grants nothing, so a step may park again (a full list names it beside `lit deny`); `lit skip-row [N]` ticks row N with a `SKIPPED (lit skip-row):` note.
- **Host gaps.** Muse shows no hook text to the user, so each message meant for the user (completion line, inbox,
  impossible list) comes to the model as a block that asks it to reply with the text exactly and stop. A child lane is
  bound to the run only when SubagentStart names the child session. Replay needs `/bin/sh`.

## Suggestions without `lit`

A prompt without `lit` can still get a hint. Type `plot this csv` with your own copy of lit-scientific-visualization installed, and the model is told that it may fit, next to "none of these", and it decides from your request. Only an installed extension is offered this way; core skills wait for `lit`. When nothing fits, nothing is added. A slash command gets nothing. Each hint rule shipped only after it found at least 85% of the right prompts and fired on at most 10% of near misses, on a sealed test set that was scored once, apart from the everyday checks.

Text in code fences, inline code and host notifications is not read. The rules are in
`plugin/hooks/lib/suggest.mjs`; a rule ships only at recall ≥ 0.85 and near-miss false positives ≤ 0.10 on the sealed
held-out half of `test/fixtures/routing-eval`. `npm run eval:routing` scores only the dev half; the held-out half was scored once with `node scripts/routing-eval.mjs heldout --record` (after its sha256 check), and `npm test` reads only that record (`heldout-score.json`) and the digest.

## The goal set at plan approval

Muse keeps one goal per session. The model sets it with `create_goal` and closes it with `update_goal`, and you can end
it yourself with `/goal clear`. A plan with a `goal: native` line asks for one outright. A plan with a `## Done when`
check and no such line asks `Approve plan and start work? (yes / yes goal / no)` with `Goal on yes goal: /goal
<objective>` under it: `yes` starts the work only, and `yes goal` also arms that goal (the run record keeps it as
armed by consent). `yes goal` on a question that offered no goal does what `yes` does.

A plan written by lit-plan carries a `## Done when` block with one test command (`- check: \`npm test\``). When the plan
is saved, lit-plan runs `goal-propose.mjs`, which, for a `goal: native` plan, turns that block into a single objective such as
``Every row in plans/flag.md is ticked and `npm test` exits 0, or the latest reply starts with WAITING-ON-USER:, or after 30 turns [lit:4c7a9a52]``. It refuses judgment words ("works",
"잘 동작"), a push or publish as the only success, a command outside a short test allowlist and anything over 500
characters. Nothing from the project runs until you answer: an open row keeps the goal false, and a plan with no open row gets no goal (`No goal set: <plan> has no open row`). The approval question then reads
`Approve plan, start work and set goal: /goal <objective>? (yes / edit / no)`. When no goal is possible, it reads
`Approve plan and start work? (yes / no)`, with one `No goal set: <reason>` line under it. Under either question the
model renders an answer guide that goal-propose prints after a blank line: a title, the goal, one row per accepted answer
saying what it does (`yes` starts the work and sets the goal, `edit` changes the plan or its check and asks again, `no`
starts nothing) and `Type the word alone.` The model words it in your language; the answer words stay English because
the prompt hook matches them exactly.

Only the session that was asked can answer, within 2 hours; a `yes` in another session starts nothing and shows `Approval not recorded for this session. Run: lit start plans/<f>.md`. After a one-shot `muse exec` run, start the plan with `lit start plans/<f>.md`, or resume that same session and type `yes`. An exact `yes` does both at once: the prompt hook starts start-work on the plan, the same start a typed
`lit start plans/<f>.md` makes, and tells the model to set that objective. If the start is refused (another live
session already runs start-work on the plan, or no row is open), nothing starts and no goal is armed, and the reply
shows `Work not started and no goal set: <reason>`. `no` starts nothing. PreToolUse refuses any other objective with a `[lit:…]` tag, so no LitMuse goal exists without your yes. If
you already have a goal of your own, LitMuse says so and leaves it alone. When every row is ticked, the Stop hook asks
the model once to run the check and close the goal on exit 0; `lit cancel` closes it as blocked. The records live in
`.litmuse/goal/` (the question, the armed answer and the owner), and SessionStart sweeps a question nobody answered.

A lit-loop or litwork run with no plan gets one question of its own. When the project has a test command (`npm test`,
`pytest`, `cargo test`, `go test ./...`) and the prompt names an objective, the prompt hook records the question at the
run's first activation, without running any test, and tells the model to do the run's work first, then run `goal-propose.mjs --loop`
once when the work ends unfinished (the script runs nothing; the model runs its own failing check as ordinary work, and a run that is
already finished asks no question) and, only when
that prints the question, end the reply that closes the work with
``Set goal for this lit-loop: /goal `npm test` exits 0 and this is done: <objective> [lit:4c7a9a52]? (yes / no)``. Muse shows no
hook text, so the question depends on the model repeating it, together with the answer guide the hook hands over (`yes`
sets the goal and the loop goes on, `no` goes on without one). An exact `yes` from the asking session, on the next prompt
only, arms the goal and tells the model to set it with `create_goal`; it starts no start-work. `no`, `edit` and any other
prompt drop the question. Without a test command the model asks after its failing check with
`goal-propose.mjs --loop --check "<check>" <objective>`, which runs nothing and prints `No goal set: <reason>` when
the check is not an allowlisted test command. A request that ends with `lit`, `lit-loop` or `litwork` asks
the same question, with the words before that word as the objective. No question is asked for a repeat, `lit goal`, a
plan, a bare `lit`, `lit continue` or `lit resume`, or a session that already holds an open goal or a pending question.

Read-only skills (lit-adhd, review-work, litresearch, the brainstorm skills and others) say `goal: never` in their
frontmatter and never set one.

## Companion skills on a lit route

A `+` word after `lit` (`lit +viz plot the results`, `lit plan +research +ast`) puts a companion skill beside the route.
LitMuse also adds one when the task text clearly asks for it (a chart, a diagram, a source survey, a code-shape search),
reading past code fences, code spans and quotes. A plain `lit <task>` runs lit-loop, and every skill the task fits
joins its plan, up to eight companions after the route (the block stays under 3000 bytes); the activation context lists
them with why each is there, and a companion that became a LitFamily extension comes with its install line once. Each
planned skill is required: the Stop hook holds the turn once until it was loaded with `read_skill` or named on a
`SKIP <skill>: <reason>` line. Host probe owed: which Stop payload field carries the final reply is not yet confirmed
on Muse, so the hook reads every known name; when none is filled, a SKIP line is not seen and the one hold is the
whole check.

`review-plan plans/<slug>.md`, `lit review plan` and `/review-plan` open review-work with the plan review forced and
read-only. Plan review includes the orchestration audit: the plan says `Orchestration: single lane`, or carries the
dependency matrix and an `## Orchestration` section with Executors, Isolation, Concurrency, Hand-back, Watchdog,
Courier rows and Guard notes, which `check-plan.mjs --check` checks.

Text Muse relays from an agent, a notification or another session (system-reminder, task-notification, teammate and
cross-session blocks) is stripped before any route, answer word or suggestion is read. Tags match in the lower case
Muse writes; a host block is stripped with its closing tag, and only an agent or session block that never closes runs
to the end of the prompt, so a tag in the user's own words (`<Notification />`) stays.

## A short block in Muse's own rules file

Muse keeps one user rules file of its own, `~/.config/muse/AGENTS.md` (`$XDG_CONFIG_HOME/muse/AGENTS.md` when that is
set), and loads it as user-scope rules at the start of every session, trusted workspace or not. LitMuse's hooks already
carry the full guidance, so the file gets only a short block of ground rules.

The block says four things: `lit` is LitMuse's activation word; where plans and handoffs live; never push, publish, tag
or bump a version without a yes; and call work done only after the tests pass and the changed surface was checked.

**You decide whether it goes in.**

| Run | What happens to the block |
| --- | --- |
| Interactive install | Asks once; the default is yes, and a No is remembered |
| Install with `--yes` | Adds it |
| No terminal and no `--yes` | Never writes it |
| `--no-agent-file` | Skips it for one run |
| `npx @litfamily/litmuse config agentFile off` | Removes the block at once and keeps it off |
| `config agentFile on` | Puts it back |

**Your text stays yours.** Only the lines between `<!-- litfamily:litmuse:start … -->` and
`<!-- litfamily:litmuse:end -->` are LitMuse's.

- **Byte for byte.** Removing the block returns the file exactly as it was (a file the block created is deleted
  again), and Windows line endings are kept.
- **Backup.** A copy of your file goes to `~/.local/share/litmuse/backups/` the first time the block goes in.
- **Left alone.** A symbolic link, a non-UTF-8 file or a damaged marker pair is left alone and reported.
- **Length.** Muse cuts a rules file after 32,000 bytes, so on a file that long the installer writes nothing and
  `doctor` says the block would never be read.
- **State.** `doctor` and `status` show the state as `present`, `stale`, `absent`, `malformed` or `off`.
- **`/rules import`.** If you run `/rules import` in Muse and choose to overwrite the file, the block goes with it;
  `install` puts it back.

## Commands and settings

Every setting lives in one command. `npx @litfamily/litmuse config` lists each key with its value, its choices and
what it changes, and writes nothing. `config <key> <value>` changes one and prints `KEY: value`; a wrong key or value
exits 64 and changes nothing.

| Key | Choices | What it changes |
| --- | --- | --- |
| `autonomy` | zero-touch, ask | the next start-work run: refuse only the denylist, or park what it cannot check |
| `agentFile` | on, off | the block in Muse's rules file, at once |
| `look`, `motion`, `glyphs` | auto/framed/plain, full/subtle/off, auto/round/square | the card; `LITMUSE_CARD`, `LITMUSE_MOTION`, `LITMUSE_GLYPHS` win when set |
| `accent`, `appearance`, `band` | cyan/violet/pink/orange/green/amber, auto/dark/light, on/off | card accent, terminal appearance hint, and whether the card shows between tasks |
| `spinner` | on, off | fire words on the framed card in place of `LIVE` while Muse works; on from the start |
| `style` | eli5, asd-ste100, off | the answer style from the next session start |
| `receiptGate`, `verifyNudge`, `parkPing`, `notify` | see "Checks around a turn"; `notify`: off/finish/finish+sound | the turn-end checks, wait notice (`on`/`osc777`/`off`) and finish notice |
| `mark` | on, meta, off | files the extension engines make: visible mark and metadata, metadata only, or neither; from the next session start, the model runs each engine with `LITCLAUDE_MARK=<value>` |
| `club` | on, off | the card's club look after an invite |
| `permissionMode` | safe, balanced, yolo | nothing in Muse: LitMuse prints the Muse flag for it (`muse --approval-mode on-request`, `muse --yolo`) |
| `autoHandoff` | off, 1-99 | this project's handoff percent, the same as `lit-handoff auto`; until the project has its own, it shows your default |
| `autoHandoffDefault` | off, 1-99 | the handoff percent for every project, which the installer's dial sets; a project's own setting wins |
| `autoUpdate`, `attribution` | off (host-no) | an update asks for hook approvals again, so LitMuse never updates by itself; Muse adds no co-author line |

An update makes Muse ask you to approve the changed hooks again, so LitMuse never updates itself (`autoUpdate`), and Muse adds no co-author line to commits (`attribution`). `config` lists both as host limits.

`install --permission-mode safe|balanced|yolo` saves your pick and prints the Muse flag; LitMuse never writes a Muse
permission setting.

Other commands:

- `litmuse prune [--json]` reports what Muse loads every session in this project (AGENTS.md, rule folders, Muse's rules
  file, `~/.claude/CLAUDE.md`), with a token estimate, list lines that only restate a path in the repo, and rules a
  lint could hold. It only reads. The whole prompt `lit prune` brings the same report into the chat.
- `litmuse sessions [--json]` lists the live sessions of this project, newest first, and which one runs start-work.
- `litmuse invite [@id]` records who invited you, on this machine only; nothing is sent, the first inviter stays, and
  the whole prompt `lit invite @id` does the same.
- `litmuse agent-file project [--dir <path>]` adds or refreshes the marked LitFamily block in a repo's AGENTS.md;
  lit-init runs it.
- `litmuse public-read <https url> [--json]` reads one public page through the guarded fetch: `PUBLIC_READ_PASS` with
  the text, or `PUBLIC_READ_STOP: <status> <reason>` for a login wall, a challenge, not found, a rate limit or an error.
  It sends no cookie. litresearch uses it for a page it must cite.
- `litmuse workflow-check [--json]` says whether Muse is ready for the lit workflows (plugin, hooks, agents approved);
  it approves nothing. `litmuse workflow-stage <family> <stage>` sets the stage the card shows; the lit-loop skill reaches REVIEW and RECORD with its bundled `skills/lit-loop/scripts/stage.mjs`.
- `litmuse extensions prune-versions` explains that Muse keeps one copy of each extension; the copies LitMuse moved
  aside are backups (`extensions prune-backups`).
- `litmuse path` prints the installed plugin folder, or the install line when LitMuse is not installed.
  `litmuse run -- <muse args>` starts Muse with those arguments after install. `litmuse --dry-run run -- <muse args>`
  prints that command and starts nothing. `--dry-run=true`, `=1` and `=yes` are the same as `--dry-run`; any other
  value exits 64 and writes nothing.
- `litmuse evidence [--tab criteria|lanes|gates] [--json]` prints a read-only three-section view of active goal
  criteria with evidence, helper lanes (including quiet-helper warnings), and recent gate outcomes.
- `litmuse restore <run id> [--exact]` puts the project back as it was when a run without questions began; see
  [Two ways to run](#two-ways-to-run-autonomy). The run id is in the run's end report.
- `litmuse why "<prompt>"` prints the prompt (80 characters at most), the route, the rule that chose it, the runner-up and
  the skill plan, and writes no state. An empty prompt exits 2. A deliverable you refused ("PPT 말고"), already have or only
  asked about ("can you make ... ?") is set aside before it counts.
- `litmuse doctor` reports an offline `OFFICIAL_BUILD` line for this package and adds `OFFICIAL_BUILD_WARNING` for a
  renamed copy. `npm install -g @litfamily/litmuse` runs a postinstall that prints the setup line and writes nothing.
- The old command names `init-deep` and `korean-ai-slop-remover` open `lit-init` and `lit-humanizer`. Muse has no
  plugin marketplace, so the installer is the only route and a marketplace copy cannot load the hooks beside it. On
  session start a session file idle for 7 days moves, with its receipts, journal and handoff, to `archive/sessions/<hash>/`.

## The Muse app

Meta ships two Muse products: Muse Code is the terminal agent LitMuse is made for, and the Muse app is the desktop agent with a chat window, side chats, notes and tasks. One side-chat capture shows the lit skills loading there, with the same ignition mark as the terminal. LitMuse has no separate app edition and ships one package. The skills are the part that was seen to reach the app, so a skill you name, such as `/lit-brainstorm`, loads there. Hooks in the Muse app are untested, so everything a hook does belongs to the terminal: the `lit` route and its skill plan, the run guard with its restore point, the plan limits, the handoff note and the status record. The app has no editor for LitMuse options; change them with `litmuse config` in a terminal. `litmuse doctor` says the same in its `app` row.

The capture is one new side chat that asks `/lit-brainstorm` for names for a small open-source note tool you use from the terminal. The answer opens with `🔥 LIT IGNITED · lit-brainstorm 🔥` and sets weighted criteria before scoring. It first drops the names that are already taken (`jot`, `memo`, `mnemo`, `scratch`, `margin`), then shows a scored table of the top ten.

<p align="center"><img src="./assets/muse-app/lit-brainstorm.webp" width="420" alt="One side chat in the Muse desktop app titled 터미널 메모 도구 이름 추천. The user prompt reads /lit-brainstorm followed by a Korean request for name ideas and scores for a small open-source terminal note tool. The reply starts with 🔥 LIT IGNITED · lit-brainstorm 🔥, says 32 candidates were drawn and taken names were removed first, lists weighted criteria on a 100-point scale, names jot, memo, mnemo, scratch and margin as dropped, and shows a top-10 score table led by termemo 87%, jotlet 80% and memlet 80%." /></p>

## Update and uninstall

To update, run `update` or the install line again; your saved choices stay. To remove everything, run `uninstall` (add `--dry-run` to preview); it takes the rules-file block out too, and the icon font when LitMuse added it and it is unchanged (other products may then draw square ends). Plans and `.litmuse/` folders in your projects stay where they are.

`update` asks the npm registry first. When a newer LitMuse is out, it names that version, prints `npx @litfamily/litmuse@latest update` and stops, so the newer copy does the update; `--offline` skips the check and says so.

| Task | Command |
| --- | --- |
| Install | `npx @litfamily/litmuse@latest install` |
| Preview first | `npx @litfamily/litmuse@latest install --dry-run` |
| Update | `npx @litfamily/litmuse@latest update` |
| Check | `npx @litfamily/litmuse@latest doctor` |
| Remove | `npx @litfamily/litmuse@latest uninstall` |

## Troubleshooting

**Muse also loads my personal rules and skills from other tools.** Muse reads personal rules and skills written for other coding tools, such as a user rules file or a personal skills folder, and LitMuse leaves that on because those rules are yours. Its session context asks Muse to use the LitMuse skill for every lit route.

**`doctor` warns about a personal skill.** It shares a name with a LitMuse skill or comes from another tool's plugin folder. For a clean run, switch off "Personal rules fallback" and "Personal skills fallback" in `/settings`; a headless run takes `muse exec --no-foreign-personal-context` (the interactive `muse` rejects that flag on 1.4.11).

**`doctor` shows `INFO leftover`.** LitMuse ships no engine runtime any more; releases up to 0.1.11 cached them under `~/.local/share/litmuse/runtime/`, and `uninstall` never removed that folder. Nothing reads it now (an extension sets up its own engines), so delete it to free the space.

**The card shows boxes or question marks where the round ends should be.** An icon font is installed, but your terminal does not use it for those two characters. Set the terminal's own font to a full Nerd Font, or add Symbols Nerd Font Mono as its fallback font ([Round ends](#round-ends)). To draw plain ends at once, set `LITMUSE_GLYPHS=square` in the shell that starts Muse and the card; unset it to go back.

**lit-team stops with `team state lock timed out`.** The lit-team script takes a short lock on the team folder while it updates the team file, and a process that crashed can leave that lock behind. The next command clears it on its own: a lock with no owner record that is older than 5 seconds (or the stale window, if that is longer), a lock whose process is gone, and a lock held for more than 10 minutes, even when its process number now belongs to another program. When the message still appears, it names the lock folder and its holder, `held by pid <n> for <s> s` or `with no owner record`. A live holder is a lit-team command still running in another session, so let it finish. If nothing is running, close the other Muse sessions on this project and delete the named `.lock` folder under `.litmuse/team/<team-id>/`.

## Safety

The installer writes to `~/.local/share/litmuse/` and, through the `muse` CLI, to Muse's own plugin store and settings, and it writes nothing under `~/.claude` or `~/.codex`. Only the icon font writes elsewhere: the font and its licence, in your own font folder, added by `install`, `update` and, at most once a day, a session start that finds no icon font. Hooks fail open: if one breaks, your session continues. A start-work run keeps its own state outside the project, refuses secrets, your real home folder and credential printers in both run modes, and in the run without questions saves a restore point first ([details](#long-runs-that-finish-themselves)).

<details>
<summary>Everything the installer and <code>extensions</code> write, back up and refuse</summary>

- **Backups first.** The installer backs up `~/.config/muse/settings.json` and Muse's `installed.json` first, and it reads Muse's credential file in no step. The one file it edits outside those is Muse's user rules file, and only inside its own marked block ([details](#a-short-block-in-muses-own-rules-file)).
- **Refusals.** It refuses to replace a bundle directory that is a symbolic link, holds someone else's files, or was edited after install.
- **The icon font.** It writes `SymbolsNerdFontMono-Regular.ttf` and `SymbolsNerdFontMono-LICENSE.txt` and no other name. The archive and both files must match pinned SHA-256 values, an existing file is never replaced, a linked folder is refused, and `icon-font.json` in LitMuse's folder lists what was added. When any of this fails, the install still succeeds and says why.
- **Pinned by a test.** It writes nothing under `~/.claude` or `~/.codex`; a test pins that.
- **`extensions`** writes only after your yes (the y/N question, or `--yes`), and then only in three places: Muse's user skills (through `muse skills install` and `uninstall`), `~/.config/muse/extension-backups/`, and its own clone in `~/.cache/litmuse/extensions-src`. A linked folder in any of them stops it before the first change.

</details>
