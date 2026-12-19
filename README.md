<p align="center"><picture><source media="(prefers-reduced-motion: reduce)" srcset="./docs/assets/cover-motion-still.webp" /><img src="./docs/assets/cover-motion.webp" width="100%" alt="LitFamily motion cover: a terminal in a sunset look. The round-cornered card of litmuse status --card for a start-work route frames the screen with its stage map, task gauge, skill pills and lanes, a pixel LITFAMILY wordmark and a striped half-sunk sun fill the middle, the row of seven product names lights LITMUSE, and a shell prompt holds the command at the bottom." /></picture></p>

<h1 align="center">LitMuse</h1>
<p align="center"><strong>Keep the work lit.</strong></p>

<p align="center">LitMuse is an add-on for Muse Code. It makes Muse check its own work before it says "done", and leaves a note so the next session starts where this one stopped.</p>

<p align="center">
<a href="https://www.npmjs.com/package/@litfamily/litmuse"><img src="https://img.shields.io/npm/v/@litfamily/litmuse?color=FF6337&amp;label=npm" alt="npm version" /></a>
<a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license" /></a>
<a href="https://github.com/wjgoarxiv/litmuse/stargazers"><img src="https://img.shields.io/github/stars/wjgoarxiv/litmuse?style=flat" alt="GitHub stars" /></a>
</p>

You ask Muse for a feature. It writes the code and says it is finished, and a day later you find the tests
never ran. You open a new session and explain the whole project again.

With LitMuse you add `lit` to the same request. Muse first writes down what "finished" means for this task,
adds a test that fails, makes it pass, and ends by telling you what it checked and what it could not. When you
stop, type `lit handoff`. Muse saves a note, and in the next session `lit adhd` reads it and tells you where to
pick up.

<p align="center"><a href="#inside-one-lit-turn">How it works</a> &nbsp; <a href="#in-the-muse-app-too">Muse app</a> &nbsp; <a href="#install">Install</a> &nbsp; <a href="#quick-start">Quick start</a> &nbsp; <a href="#the-status-card">Status card</a> &nbsp; <a href="#automatic-handoff">Handoff</a> &nbsp; <a href="#safety">Safety</a> &nbsp; <a href="./README_ko-KR.md">한국어</a></p>

## Two ways to use it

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

Install with one line, then open Muse in your project ([Quick start](#quick-start) has the full first run):

```bash
npx @litfamily/litmuse@latest install
```

## Pick your path

| I want to… | Do this | Go to |
| --- | --- | --- |
| Try it now | Install, check, type `lit plan` | [Quick start](#quick-start) |
| Know what the installer writes | Read the four install steps | [Install](#install) |
| See what one `lit` prompt does | Follow the route and the plant | [Inside one lit turn](#inside-one-lit-turn) |
| Make decks, documents or figures | Add extensions from wjgoarxiv-skills | [Extensions](#extensions) |
| See what is running | Open the status card | [The status card](#the-status-card) |
| Let a plan run without questions, or ask again | `config autonomy zero-touch` or `ask`; `restore` undoes a run | [A run that finishes while you are away](#a-run-that-finishes-while-you-are-away) |
| Change a setting | `config`, then `config <key> <value>` | [Settings and commands](#settings-and-commands) |
| Update or remove LitMuse | Rerun install, or uninstall | [Update and uninstall](#update-and-uninstall) |
| Look up hooks, safety, the rules-file block | Read the reference | [Reference](#reference) |

## Quick start

You need Node.js 20 or newer and Muse Code, signed in once.

1. Run the two lines below. The installer shows every destination first, then asks once whether to approve the hooks and agents.
2. `doctor` ends with `LitMuse doctor: PASS` when everything is in place.
3. Open Muse in a project with `muse`. `/skills` shows the LitMuse skills and `/plugins` the plugin.
4. Start a prompt with `lit`. Plain `lit` runs lit-loop with every skill that fits the task; a word after it picks the route: `lit plan`, `lit review`, `lit review plan`, `lit research`, `lit debug`, `lit handoff`, `lit adhd`, `lit humanize`.
5. Approve a plan, then type `/start-work` to build it row by row with tests. When the plan names its test command, the approval question offers a Muse goal too: `Approve plan and start work? (yes / yes goal / no)`. `yes` starts the work; `yes goal` also sets a goal that closes once every row is ticked and the command exits 0. A plan with a `goal: native` line asks `Approve plan, start work and set goal: /goal …? (yes / edit / no)`, and a plan with no test command gets `Approve plan and start work? (yes / no)`. Before you approve, `review-plan plans/<slug>.md` runs a read-only review of the plan, including who runs each row. Before you stop, `lit handoff`; next time, `lit adhd` tells you what to do now.
   A run you start this way asks nothing and goes on to the end, after saving a restore point; [A run that finishes while you are away](#a-run-that-finishes-while-you-are-away) says what it does and how to get the asking run back (`config autonomy ask`).
6. Add `+viz`, `+research` or another `+` word after `lit` (`lit +viz plot the results`) to put a companion skill beside the route; LitMuse also adds one on its own when the task clearly asks for it, up to eight beside the route.

Run from any folder:

```bash
npx @litfamily/litmuse@latest install
npx @litfamily/litmuse@latest doctor
```

Stripped to three lines, a planning session goes like this:

```text
you type    lit plan a tiny todo app
it does     loads lit-plan, reads the repo, writes plans/todo-app.md with ordered rows
it ends     "Approve plan and start work? (yes / yes goal / no)"
```

The turn ends on that question, and your `yes` (or `go`, or `/start-work`) starts the build.

Muse draws no card of its own, so LitMuse's card runs in a second pane: `litmuse status --card --watch`. In the loop below one request goes through it. The route lights up, the plan and the goal show their counts, two lanes run, the plan rows get ticked, and at 3/3 `DONE ✓` sits on the card's top edge.

<p align="center"><img src="./docs/assets/readme/demo.webp" width="960" alt="A silent loop of Muse Code with a second pane running `litmuse status --card --watch`. After the prompt &quot;lit add a --shout flag that prints the greeting in capitals, with a test&quot;, the card shows lit-loop active, plan 0/3 and goal 0/1, two running lanes, lit-executor and lit-verifier, and the plan rows being ticked. At 3/3 DONE ✓ sits on the card's top edge; fifteen minutes later the card idles under a dimmed sunset." /></p>

<p align="center"><sub>The card is LitMuse's own output; the Muse screen around it is redrawn. The last scene is fifteen minutes later.</sub></p>

Headless runs work the same way: `muse exec --json "lit plan a tiny todo app" < /dev/null`.

## What you can make

LitMuse on its own makes no slides or reports. What it changes is what Muse Code does while it works for you, and what you
find when you come back. Every picture below is real output of LitMuse's own code, captured from a throwaway project: the
installer, the hooks, the LIT card and the lit-adhd collector. The two install pictures come from a test stand-in for Muse;
no live Muse session was involved. Muse draws no hook text for you, so the hook pictures show what each hook hands the model,
which then relays it.

### Install it, approve it once

`npx @litfamily/litmuse@latest install` asks one question: Muse runs plugin hooks and agents only after you approve them. Yes approves
all of them at once; No prints the commands for later. The closing panel lists what was written and where.

<p align="center"><img src="./docs/assets/showcase/install-ask.webp" width="820" alt="The install question: Approvals [y/N] under a LIT 1/2 pill. Muse runs plugin hooks and agents only after you approve them; Yes approves these 21 (10 hooks, 11 agents) now, No prints the commands for later. Yes and No buttons, with No as the default." /></p>

<p align="center"><img src="./docs/assets/showcase/install-done.webp" width="820" alt="The closing panel of the install: four folded steps (install steps, approvals, approved, rules file), then a panel listing the Muse plugin, the bundle, the plugin list, Muse's copy, Muse settings, the first-run note, the receipt, the rules file and approvals, and three next steps: restart, start, check." /></p>

### Watch a run

`litmuse status --card --watch` in a second pane draws the LIT card. It shows the stage map, the task count with the next row
named, the lanes that are running, the skills in play, how full the context is and the branch, under a pixel sunset.

<p align="center"><img src="./docs/assets/showcase/card-work.webp" width="820" alt="The LIT card during start-work: task 2/4 with next row 3, Update the changelog, two lanes lit-executor and lit-verifier running, a start-work skill pill, branch main and the plan file, with LIVE on the top edge." /></p>

<table>
<tr><td width="50%" valign="top"><img src="./docs/assets/showcase/card-loop.webp" width="400" alt="The card for a lit-loop: task 1/2, next row 2, Look at it, skills lit-loop and litresearch, with LIVE on the top edge." /><br /><b>lit-loop</b> · first row done</td><td width="50%" valign="top"><img src="./docs/assets/showcase/card-done.webp" width="400" alt="The card when the run is done: DONE on the top edge, task 4/4, every row ticked, both lanes done." /><br /><b>start-work</b> · every row ticked</td></tr>
</table>

### Let it run

Start a plan with `yes`, `go` or `lit start plans/<name>.md` and the run keeps going without you, and it asks nothing on the way. Before the first step it saves a restore point of your project. A step that cannot be undone or leaves your machine, such as a version bump, a tag, a publish or a push, is skipped, and the end report lists it so you can run it yourself. Everything else local runs. If the run goes wrong, `npx @litfamily/litmuse@latest restore <run id>` puts the files back. [A run that finishes while you are away](#a-run-that-finishes-while-you-are-away) has the details.

The second picture below is the end-of-run list of the asking run, which you get with `npx @litfamily/litmuse@latest config autonomy ask`. That run parks those steps with their folder, where the run without questions skips them, and when it has done what it can, you get one list and a few words that settle it.

<p align="center"><img src="./docs/assets/showcase/activation-loop.webp" width="820" alt="What the prompt hook hands the model for lit loop make the CSV parser keep commas inside quoted fields: the LIT IGNITED line, the small-task instruction to do it directly and load no other skill, the session ledger path, and the note that a goal can be set only after the RED test with a check the project already has." /></p>

<p align="center"><img src="./docs/assets/showcase/zero-touch-end.webp" width="820" alt="The end-of-run report of the zero-touch run: the plan complete, four skipped steps (npm version patch, git tag v0.3.1, npm publish --access public, git push origin main --tags) listed for you to run yourself, and the restore command that puts the project back as it was when the run started." /></p>

<p align="center"><img src="./docs/assets/showcase/inbox.webp" width="820" alt="The end-of-run list from the Stop hook: WAITING-ON-USER, one waiting row, four parked steps newest first (git push origin main --tags, npm publish --access public, git tag v0.3.1, npm version patch), and the answers lit approve x, lit deny, lit clear, lit skip-row and lit pause." /></p>

<p align="center"><img src="./docs/assets/showcase/done.webp" width="820" alt="The Stop hook once every row is ticked and node ok.mjs passed: plans/2026-11-30-quoted-commas.md is complete." /></p>

### Come back after a break

`litmuse rewind` (the lit-adhd collector) reads your Muse sessions, plans and Git and answers in about six lines: what changed
since you last looked, the one thing to do now, and the text to type. It answers in Korean by default and in English with
`--lang en`; `--detail` adds the per-session brief. Before Muse compacts a long session, the PreCompact hook leaves a short
note, and the next SessionStart hands it back. A fixed rule table picks the one action from records it can prove (a ticked plan
row, a finished run, a commit), so a session that only claims to be done does not count, and a push always comes back as a
question for you. `lit adhd detail` opens the KPI board with bars, milestones and reminders, plus the per-session brief.

<p align="center"><img src="./docs/assets/showcase/adhd-verdict-en.webp" width="820" alt="litmuse rewind --lang en: since the last look, 1 finished and 1 waiting on you; do now, in payments-api, answer that session's question; type nothing, answer in payments-api; why, that session waits for your answer, and if not, it keeps waiting; read 2/2 sessions." /></p>

<p align="center"><img src="./docs/assets/showcase/adhd-brief.webp" width="820" alt="litmuse rewind --detail: the At a glance board, the session brief with an Ended table, the roadmap gauge for the release-v2 plan at 2/3, and a boxed recommended next step." /></p>

<p align="center"><img src="./docs/assets/showcase/handoff.webp" width="820" alt="cat .litmuse/handoff/latest.md: the LitMuse compaction snapshot with the route start-work, the plan with 3 ticked and 1 open, the next open row, and recent ledger lines." /></p>

You get all of this with LitMuse alone. Slides, Word reports, figures, diagrams and films come from the LitFamily extensions;
see [Extensions](#extensions).

### Made with the extension pack

These three files come from the extension pack ([wjgoarxiv-skills](https://github.com/wjgoarxiv/wjgoarxiv-skills)) that sits beside LitMuse. [Extensions](#extensions) says how to add the pack beside LitMuse.

<table>
<tr><td width="33%" valign="top"><img src="./docs/assets/parity/lit-pptx-deck.png" width="300" alt="A lit-pptx status deck: KPI row and a column chart of suite growth per wave." /><br /><b>lit-pptx</b> · a deck</td><td width="33%" valign="top"><img src="./docs/assets/parity/lit-schematic-pid.png" width="300" alt="A lit-schematic P&amp;ID of a hypochlorite dosing skid, marked as a worked example with invented values." /><br /><b>lit-schematic</b> · a drawing</td><td width="33%" valign="top"><img src="./docs/assets/parity/lit-frontend-page.png" width="300" alt="A frontend-ui-ux gallery page: dark ledger, phosphor accents, one plate per render, checked at phone, tablet, and desktop widths." /><br /><b>frontend-ui-ux</b> · a page</td></tr>
</table>

## What you get

Muse still runs the session and picks the model; LitMuse adds the way of working around it, kept in plain files you can read. It suits people who run Muse Code on real projects and want proof before done and sessions that pick up where the last one stopped. It helps most on work longer than one sitting (a feature with tests, a refactor, a research question), and it also cleans up stiff Korean or English prose and, with [extensions](#extensions), builds slides and Word reports.

| The host | What lit adds |
| --- | --- |
| Takes a line and gets to work | Pins the goal and writes the failing test first |
| Fills its context over a long session | Writes the handoff before compaction, reads it back after |
| Opens the next session blank | `lit adhd` reads every recent session and names the one next step |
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
| Continuity | lit-adhd, lit-handoff, lit-init, rules | Handoffs, recaps, orientation |
| Tools | structural-search, browser-drive | Syntax-shaped search, live pages |

The skills call programs already on your machine: Python 3.10 to 3.14 for autoresearch (a newer `python3` is passed over for the newest `python3.X` in that range), Chrome or Chromium for browser-drive, ast-grep and the language checkers the `lsp` skill drives. `doctor` lists what is missing and the command that installs it; LitMuse installs nothing globally.

| Part | What it is |
| --- | --- |
| **5 commands** | `/lit <route> <task>`, `/lit-korean <file or text>`, `/lit-status`, `/lit-hud`, `/review-plan <plan file>` |
| **10 hooks** | Routing, plan limits, the ledger, handoffs and the live card ([each hook](./docs/reference.md#hooks)) |
| **11 agents** | Spawned as `litmuse/<name>` (list below) |
| **Models** | `npx @litfamily/litmuse models` reads them from Muse's own catalog |

The agents are lit-planner, lit-executor, lit-verifier, qa-runner, quality-reviewer, librarian-researcher and five Korean prose agents; reviewers and the Korean agents get read and search tools only. `models` lists the models and effort tiers your Muse install offers, so a model Meta adds later shows up there with no LitMuse update.

## Install

The [Quick start](#quick-start) line installs LitMuse at user scope, so it is available in every project. `npm install -g @litfamily/litmuse` only prints that setup line; it does not install the plugin or write a Muse setting. Muse has no plugin marketplace, so this installer is the only route and the hooks cannot load a second time from a marketplace. The picture follows one install from left to right: the top row is what the installer does, and the row under it is where each step writes.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/diagrams/install-approve.en.dark.png">
    <img src="./docs/assets/diagrams/install-approve.en.light.png" width="900" alt="Four install steps and where each one writes. 1 Preview: litmuse install, run through npx, shows every destination first; --dry-run ends here with nothing written. 2 Stage: backs up Muse's settings.json and installed.json and copies the bundle into ~/.local/share/litmuse/ (bundle/, backups/, receipt.json). 3 Install in Muse: muse plugins validate and muse plugins install --scope user, recorded in ~/.local/share/muse/plugins/installed.json; skills and commands work from that moment. 4 Approve: asks once for 10 hooks and 11 agents; on yes the approvals are kept in ~/.config/muse/settings.json, on no it prints the muse plugins approve lines. Below: each hook command carries a digest of its code, so new hook code asks again, agent approvals re-arm on every update, and a hook whose code no longer matches refuses to run. Install leaves ~/.claude, ~/.codex and ~/.config/muse/skills/<id>/ alone and never reads Muse's credential file. It writes ~/.config/muse/AGENTS.md only inside its marked block, after asking once; config agentFile off removes it.">
  </picture>
</p>

1. **Preview** shows every destination and writes nothing; `--dry-run` stops here.
2. **Stage** backs up the Muse files it is about to change and copies the plugin to `~/.local/share/litmuse/bundle`, LitMuse's own folder.
3. **Install in Muse** runs `muse plugins install` at user scope, and the `muse` CLI records the plugin in Muse's plugin store. Skills and commands work right away.
4. **Approve** covers the 21 capabilities (10 hooks, 11 agents) that Muse runs only after you approve them. The installer asks you once whether to approve them all and keeps your yes in Muse's settings; say no, or run with `--yes`, and it prints the `muse plugins approve ...` lines for later.

The bottom row of the picture covers why an update may ask again, what install leaves alone, and the one file it writes only after you agree ([the rules-file block](./docs/reference.md#a-short-block-in-muses-own-rules-file)). Muse re-arms the agent approvals whenever the plugin is updated, and the hook approvals whenever a hook's code changed, so after an update the installer asks once more for those; until then Muse does not run the hooks that wait. In `doctor`, each capability that still waits for approval appears as `APPROVAL NEEDED` together with the exact command.

`install`, `update`, `doctor` and `--help` open with the synthwave LIT mark, so you can tell at a glance which tool is talking. It is drawn for the terminal it lands in: full colour in a truecolor or 256-colour terminal, the same picture without colour when colour is off (`NO_COLOR`, `TERM=dumb`, an 8-colour terminal), and the single line `LIT · muse code` when the output goes to a pipe, a log or the model's bash tool, or the window is narrower than 24 columns. `doctor --json` prints no mark.

In a terminal window of at least 40 columns and 12 rows, the plan, the questions, the work and the closing summary are drawn as cards. A question names its step (`LIT 1/2`), says in one sentence what Yes does and what No leaves alone, and marks the default: press `y` or `n`, or move with the arrow keys or `Tab` and press Enter. In the approvals question, `l` prints all the hooks and agents before you answer. Esc answers nothing, and Ctrl+C stops the installer. `NO_COLOR` keeps the cards without colour and a locale without UTF-8 draws them in ASCII. With `--yes`, `--dry-run`, `TERM=dumb`, `LITMUSE_AGENT_FILE` set, a pipe or CI, the same text prints as plain lines.

<details>
<summary>Install switches</summary>

- **`--dry-run`** previews and writes nothing.
- **`--yes`** installs without a question, for an agent or a CI shell; a shell without a terminal otherwise only previews. The rules-file block goes in (`--no-agent-file` leaves it out of that run, and `config agentFile off` keeps it out), and the approvals stay yours: their commands are printed.
- **`--approve`** approves the capabilities without the question, for scripts.
- **`--scope project`** installs for one project.
- **`--round`** adds the icon font that holds the round ends when no icon font is here ([Round ends](#round-ends)).
- **`--glyphs auto|round|square`** saves the ends you want; a later plain install keeps the choice.
- **`--agent`** prints the install guide for coding agents and does nothing else.

A flag the installer does not know ends the run with exit code 2 before anything is written.

</details>

<details>
<summary>Let a coding agent install it</summary>

Paste this into a coding agent opened in any folder:

```text
Install LitMuse, the LitFamily plugin for Meta's Muse Code. "npx --yes @litfamily/litmuse@latest install --agent" prints these same steps.
Use only the official npm package @litfamily/litmuse; add no other source, and do not approve hooks, trust or sign-in for me.
1. Check that Node.js 20 or newer and muse are on PATH (muse --version).
2. Preview: npx --yes @litfamily/litmuse@latest install --dry-run --round
   Show me what it would change.
3. Ask me, with the defaults:
   - Keep every default? (yes)
   - Add the short LitFamily block to Muse's user rules file? (yes; for no, add --no-agent-file to every install and update command below; it lasts one run)
   - Approve the LitMuse hooks and agents? (no; I run the muse plugins approve commands myself)
   - Install the LitFamily extensions (decks, documents, figures and the rest) now? (no; the installer asks only a person at a terminal, and --yes is not an answer; I add them later with "extensions install --all", which asks y/N)
   - Install for every project? (yes; for the current project only, add --scope project)
   - Round or square ends on the status card? (auto; or add --glyphs round or --glyphs square)
   Tell me about the icon font: --round adds SymbolsNerdFontMono-Regular.ttf and its licence file to ~/Library/Fonts on macOS or ${XDG_DATA_HOME:-~/.local/share}/fonts on Linux, only when no icon font is here. On Windows it adds none.
   Tell me what I will see: the status card. It needs no flag; I run npx --yes @litfamily/litmuse@latest status --card in my own terminal.
4. Wait for my yes, then install: npx --yes @litfamily/litmuse@latest install --yes --round
   Later updates: npx --yes @litfamily/litmuse@latest update --yes --round
5. Check: the install must print a line that starts with ROUND_ENDS:. Then run npx --yes @litfamily/litmuse@latest doctor
   It passes with "LitMuse doctor: PASS". Until I approve, "approvals needed" and exit code 1 are expected. A FAIL line is a failed step: show me the lines and stop.
6. Show me this and ask if both ends are round, in the terminal that will show the status card:  LIT 
   Round: npx --yes @litfamily/litmuse@latest install --yes --glyphs round
   Boxes or question marks: npx --yes @litfamily/litmuse@latest install --yes --glyphs square
   For round ends I then set my terminal's own font to a full Nerd Font, or add Symbols Nerd Font Mono as its fallback font (iTerm2: Non-ASCII Font, VS Code: terminal.integrated.fontFamily, kitty: symbol_map). Terminal.app has no fallback setting, so it needs a full Nerd Font as its font.
   Over SSH, on a phone, or no answer: leave it. Undo: npx --yes @litfamily/litmuse@latest install --yes --glyphs auto
7. Show me the "Written:" list, anything it refused, and the muse plugins approve commands it printed. Only I run those commands, quit Muse and start it again, sign in, and trust a folder or Git repository.
```

</details>

## Features

### The status card

Muse's `/hud` is a fixed list of on/off fields, so plugins add nothing to it. LitMuse keeps its own live record of the route, the plan progress and the child agents running right now, and `/lit-status` and `litmuse status --card` show it. The recommended `/hud` and theme preset for the terminal chrome around the card lives in [docs/hud-preset.md](./docs/hud-preset.md).

In a dark terminal of 64 columns or more with 256 colours or truecolor the card is framed (at 256 colours it is the same card in the nearest palette colours). On macOS Terminal.app, whose default profile is light and 256-colour only, the card stays plain unless `COLORFGBG` says the ground is dark (`COLORFGBG=15;0`) or you set `LITMUSE_CARD=framed`; `LITMUSE_CARD=plain` turns the frame off anywhere, and `litmuse status` prints one `card:` line that says which card you get and why. The top edge names the workflow and, on the right, its state (`RED ●`, `YOUR TURN ●`, `DONE ✓`, `idle`). Under it come the stages of the run with the current one as a pill, then the plan or goal with a gauge and the next open row, then the tool that finished last. A shell command still running has its own row with its clock (secrets in it are masked), and `‖ waiting on you` shows when a run waits on your answer. Each thread and child agent has a row with its own gauge or clock, and the planned skills stand under them. The bottom edge holds how full the context is, on a gauge that moves at every percent, the git branch, the plan file and how long the run has lasted. A part LitMuse has no record for is left out. Elsewhere the card is plain text: the workflow and its time, the plan with its ticked and total rows and the next open row, and the lanes.

At rest the card is dim and says there is no active route:

<p align="center"><img src="./docs/assets/card/idle.webp" width="960" alt="Framed terminal card of litmuse status --card with no route running, dimmed: LIT, ready, READY, task 0/2 with a gauge, next 1. Add the shout flag, the branch main and the plan file on the bottom edge, and a dim half-sunk sun." /></p>

While a plan runs, the card names the route, its stage, and the next open row:

<p align="center"><img src="./docs/assets/card/working.webp" width="960" alt="Framed terminal card of litmuse status --card while lit-plan runs: the state PLAN on the top edge, the stage map with plan as a pill, task 0/2 with a gauge, next 1. Add the shout flag, one lit-plan thread running, the lit-plan skill chip, and a bright sunset." /></p>

Ticking a row moves the count and the next-row pointer:

<p align="center"><img src="./docs/assets/card/after.webp" width="960" alt="The same card after row 1 is ticked: task 1/2 with a half-filled gauge, next 2. Write the tests." /></p>

Run in a terminal, `litmuse status --card` also puts the mark above the card. In the framed card a half-sunk sun with stars above it and a sea running out from it fills cells that hold no text; a card with no room for it grows a row or two. The sun is dim while no route runs, amber while the card waits for you, and rainbow during `lit-adhd`. Pills and gauges have round ends when your terminal or an installed icon font can draw them, and are square everywhere otherwise; [Round ends](#round-ends) says how to choose. When `/lit-status` has the model run the card through its bash tool, or colour is off, the card keeps its plain `LIT ·` headline, and `--json` prints only the record.

To keep the card open beside your work, add `--watch`. It takes over the terminal and, while your Muse session is working, lets the sea flow, the stars twinkle and light run across the sun and the pills. When the session stops, or nothing has happened for 15 minutes, the picture holds still and only the words and times keep up. Press `q` or Ctrl+C and your terminal comes back as it was.

<p align="center"><picture><source media="(prefers-reduced-motion: reduce)" srcset="./docs/assets/card/watch-still.webp" /><img src="./docs/assets/card/watch.webp" width="960" alt="Moving framed card of litmuse status --card --watch while lit-plan runs: a neon frame from pink through violet to cyan, light running across the plan pill and the skill chip, a sea flowing out from a half-sunk sun and stars twinkling above it." /></picture></p>

This runs in your own shell, in a second window or pane, because Muse draws no plugin text inside its screen. `LITMUSE_MOTION=off` keeps the scene and stops the motion; `NO_COLOR`, fewer colours, a light background, or under 64 columns show the plain card, kept up to date.

The card also tells you what a run waits for and what a turn cost. Along the top it shows the model and effort, the window size and your last prompt, clipped to one line. Along the bottom edge it adds `turn +<tokens> · cache <n>%` (the cache share is left out when your provider sends none), and `handoff@60%` while automatic handoff is on. A run with parked steps shows `<n> parked`. When every open row is blocked, the card shows `paused · approval needed` while a parked step could run once you approve it, and `paused · waiting on you` with the top edge on `YOUR TURN` when nothing can run without you. A helper that has been silent for 10 minutes turns amber with `quiet for 12m` and `wake it?`. After `litmuse invite @id` the card takes a gold club look with `★ club`. Muse keeps no 5-hour or weekly limit in any file, so the card shows neither.

Settings shape the card without a restart: `config look`, `motion`, `accent`, `appearance` and `band` set its look and whether it shows between tasks, `config notify finish` sends one terminal notice when LIT work finishes or a turn of three minutes or more ends, and `config parkPing` sends one per parked step. `litmuse evidence` prints the goal criteria, helper lanes and gate outcomes behind the card as three plain sections.


#### Round ends

The round ends are two icon-font characters, so they need a terminal that draws them or a font that holds them. `npx --yes @litfamily/litmuse@latest install --yes --round` adds the symbols-only Nerd Font (`SymbolsNerdFontMono-Regular.ttf` and its licence) to your own font folder, `~/Library/Fonts` on macOS or `${XDG_DATA_HOME:-~/.local/share}/fonts` on Linux, when no icon font is here. An installed font is no proof that your terminal uses it. Set the terminal's own font to a full Nerd Font, or add Symbols Nerd Font Mono as its fallback font (iTerm2: Non-ASCII Font, VS Code: `terminal.integrated.fontFamily`, kitty: `symbol_map`). Terminal.app has no fallback setting, so it needs a full Nerd Font as its font.

`install`, `update` and `doctor` end with one `ROUND_ENDS:` line: `shown` when you have confirmed the ends with `--glyphs round`, `ready` when the terminal draws them itself, `check` when an icon font is here and somebody has to look, and `square` with the reason and one fix. `--glyphs round` holds over SSH too, `--glyphs square` ends the boxes, and `--glyphs auto` goes back. `LITMUSE_GLYPHS` (`auto`, `round`, `square`) wins for one run.

The card reads the hook-kept state under `~/.local/state/litmuse/`, outside the project. How it lists other sessions is in [the reference](./docs/reference.md#the-live-record-behind-the-card).

### Automatic handoff

A long session fills the model's context, and when Muse compacts it, detail drops out of the summary. So the PreCompact hook writes a handoff file before the compaction, and SessionStart reads the fresh file back into the conversation after it. Type `lit handoff` before you stop and `lit adhd recap` when you return; the packet names what was built, how it was checked, and what is left.

To get the note before Muse compacts on its own, type `lit-handoff auto on 60` (any percent from 1 to 99; `off` and `status` work too). LitMuse then reads Muse's own estimate of how full the context is from its session log and, the first time a session reaches that percent, saves the handoff and asks once for a note. No hook can start a compaction in Muse, so the note ends with a reminder to type `/compact`. A compaction while the session sits idle resumes at your next message, and `litmuse doctor` says so. `litmuse config autoHandoff 60` does the same from a shell.

The hook answers with one recorded line:

<p align="center"><img src="./docs/assets/handoff/saved.webp" width="960" alt="Terminal card of muse plugins hook test running the PreCompact hook: status completed, exit code 0, system message LitMuse saved .litmuse/handoff/latest.md." /></p>

The snapshot names the trigger, the session, the route, the plan with its open rows, and recent ledger lines:

<p align="center"><img src="./docs/assets/handoff/latest.webp" width="960" alt="Terminal card of cat .litmuse/handoff/latest.md: the LitMuse compaction snapshot with trigger manual, session readme-demo-01, route lit-plan, plan plans/todo-app.md with 0 ticked and 2 open, the next open row, and two recent ledger lines for read_file and write_file." /></p>

### Settings and commands

Every option lives in one command. `npx @litfamily/litmuse@latest config` lists each key with its value and choices and writes nothing. `config <key> <value>` changes one and prints `KEY: value`; a wrong key or value exits 64 and changes nothing.

| Key | Choices | What it changes |
| --- | --- | --- |
| `autonomy` | `zero-touch`, `ask` | The next start-work run: go on without asking, or park what the guard cannot check ([the two runs](#a-run-that-finishes-while-you-are-away)) |
| `agentFile` | `on`, `off` | The block in Muse's rules file, at once |
| `look`, `motion`, `glyphs`, `accent`, `appearance`, `band` | see `config` | How the status card looks and whether it shows between tasks |
| `notify`, `parkPing` | `off`/`finish`/`finish+sound`, `on`/`osc777`/`off` | One terminal notice when the watched card sees work finish, and one per parked step |
| `receiptGate`, `verifyNudge` | `off`/`shadow`/`enforce`, `on`/`off` | A note, or a hold, when a turn ends after a code edit that no passing check followed |
| `autoHandoff` | `off`, `1`-`99` | This project's handoff percent, the same as `lit-handoff auto` |
| `permissionMode` | `safe`, `balanced`, `yolo` | Nothing in Muse: LitMuse saves your pick and prints the matching Muse flag |
| `style`, `mark`, `club` | see `config` | The answer style, the mark on files that extensions make, the card's club look |

An update makes Muse ask you to approve the changed hooks again, so LitMuse never updates itself (`autoUpdate`), and Muse adds no co-author line to commits (`attribution`). `config` lists both as host limits.

Other commands, each in `litmuse --help` and the [reference](./docs/reference.md#commands-and-settings):

- `restore <run id> [--exact]` puts a project back as it was when a run without questions began.
- `why "<prompt>"` shows the route and the skill plan a prompt takes, and writes nothing.
- `prune` (or `lit prune`) reports what Muse loads into every session here, with token estimates; it only reads.
- `sessions` lists the live sessions of this project, and `evidence` shows goal criteria, helper lanes and gate outcomes.
- `invite @id` records who invited you on this machine only, and gives the card a gold club look.
- `public-read <https url>` reads one public page for a citation and stops at a login wall or a challenge.
- `agent-file project` adds the short LitFamily block to a repo's AGENTS.md, `workflow-check` and `workflow-stage` report and set the workflow stage, and `path` and `run -- <muse args>` find and start Muse after the install.

### In the Muse app too

Meta ships two Muse products: Muse Code is the terminal agent this README is about, and the Muse app is the desktop agent with a chat window, side chats, notes and tasks. One side-chat capture shows the lit skills loading there, with the same ignition mark as the terminal. LitMuse has no separate app edition and ships one package. The skills are the part that was seen to reach the app, so a skill you name, such as `/lit-brainstorm`, loads there. Hooks in the Muse app are untested, so everything a hook does belongs to the terminal: the `lit` route and its skill plan, the run guard with its restore point, the plan limits, the handoff note and the status record. The app has no editor for LitMuse options; change them with `litmuse config` in a terminal.

The capture is one new side chat that asks `/lit-brainstorm` for names for a small open-source note tool you use from the terminal. The answer opens with `🔥 LIT IGNITED · lit-brainstorm 🔥` and sets weighted criteria before scoring. It first drops the names that are already taken (`jot`, `memo`, `mnemo`, `scratch`, `margin`), then shows a scored table of the top ten.

<p align="center"><img src="./docs/assets/muse-app/lit-brainstorm.webp" width="420" alt="One side chat in the Muse desktop app titled 터미널 메모 도구 이름 추천. The user prompt reads /lit-brainstorm followed by a Korean request for name ideas and scores for a small open-source terminal note tool. The reply starts with 🔥 LIT IGNITED · lit-brainstorm 🔥, says 32 candidates were drawn and taken names were removed first, lists weighted criteria on a 100-point scale, names jot, memo, mnemo, scratch and margin as dropped, and shows a top-10 score table led by termemo 87%, jotlet 80% and memlet 80%." /></p>

### Extensions

LitMuse's core is complete and works on its own: planning, building, review, research, handoffs and the rest of the skills table need nothing else. The ten skills that make files (decks, documents, sheets, figures, design and video covers) are LitFamily extensions on the extension shelf, [wjgoarxiv-skills](https://github.com/wjgoarxiv/wjgoarxiv-skills); install the ones you use alongside LitMuse to get the full LitFamily experience. In a terminal, `install` and `update` offer the ten with one y/N at the end (a No is remembered, so the next update does not ask); without a terminal they print one line, and the first Muse session after such a run says it once more.

The picture puts the core on the left, which ships with LitMuse, beside ten stubs that keep their ids and `lit` routes and each point to their Muse edition on the shelf. The row below is one install in four steps: check every folder Muse reads for the same name, move an occupied folder aside, copy the edition into Muse's user skills, and let Muse record it in its lock.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/diagrams/core-extensions.en.dark.png">
    <img src="./docs/assets/diagrams/core-extensions.en.light.png" width="900" alt="The LitMuse plugin lists 43 skills in plugin.json. The core, 33 skills complete on their own, in nine groups: work loop, ideas first, teams, prose, plan and build, tools, review and cleanup, research, continuity. Beside it, ten stubs in six families (decks lit-pptx; documents lit-docx; sheets lit-xlsx; figures lit-diagram-drawer, lit-schematic, lit-scientific-visualization; design frontend-ui-ux, visual-qa; video-covers lit-typographic-motion, readme-studio) each point to wjgoarxiv-skills, where the Muse editions sit in variants/litmuse/<id>/. Installing one is four steps: check every folder Muse reads for the same name and stop on one; move an occupied folder whole into extension-backups/<stamp>/; muse skills install <clone>/variants/litmuse/<id> --scope user copies the edition into ~/.config/muse/skills/<id>/; Muse records source, time and file hashes in skills/.muse/lock.json. npx @litfamily/litmuse extensions (list, check, install, update, remove, prune-backups) runs those steps and shows only its plan until --yes. LitMuse install and update leave the copy alone. When a lit route reaches a stub, Muse loads the installed copy, or the stub shows the install line.">
  </picture>
</p>

Each stub keeps the id, its `lit` routes and its catalog entry, and either hands over to your installed copy or tells you how to install it. It never builds a stand-in.

| Family | Skills |
| --- | --- |
| `decks` | lit-pptx |
| `documents` | lit-docx |
| `sheets` | lit-xlsx |
| `figures` | lit-diagram-drawer, lit-schematic, lit-scientific-visualization |
| `design` | frontend-ui-ux, visual-qa |
| `video-covers` | lit-typographic-motion, readme-studio |

**Install one extension.** Clone the shelf once, then install each extension on its own into Muse's user skills, from the Muse edition that wjgoarxiv-skills keeps for it. You can type the steps yourself or let `extensions install` run them (below).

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

**Let LitMuse run the lines.** `npx @litfamily/litmuse extensions install <skill>` runs the same steps and keeps Muse's lock as the receipt. Every verb that writes first prints its plan. In a terminal it then asks `Install now? [y/N]` (`Update now?` and `Remove now?` for the others; Enter means No), and a yes does the whole job with no second command. `--yes` skips the question; `--dry-run`, `--json`, CI and a run with no terminal never ask and change nothing without `--yes`. The product's own `--yes` on `install` or `update` is not an answer to the pack question, which is only asked of a person. In a Muse session, when a request needs an extension that is not installed, the stub asks you one y/N question and, on a yes, runs the install itself and carries on; a No is not asked again in that session.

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

## Inside one lit turn

A prompt that starts with `lit` goes through four steps, and each one leaves something you can open later. The bottom row shows where all of this ends up: three of the four live in your project, and the route state sits in your home folder, where a planning turn cannot reach it.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/diagrams/lit-route.en.dark.png">
    <img src="./docs/assets/diagrams/lit-route.en.light.png" width="900" alt="Four steps of a lit turn in Muse Code. 1, you type lit plan or /lit review. 2, the UserPromptSubmit hook picks the route from the next word and the reply opens with LIT IGNITED. 3, the skill plugin:litmuse:<route> works, child agents run as litmuse/<agent>, and PreToolUse keeps plan turns in plans/. 4, review-work and litmuse/lit-verifier decide; a Stop hook above holds the turn while plan rows are open. Below, the files each step leaves: .litmuse/handoff/latest.md, which SessionStart reads back; route state in ~/.local/state/litmuse/; plans/<slug>.md and .litmuse/ledger/*.jsonl, appended by PostToolUse; and .litmuse/evidence/<slug>/.">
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
    <source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="./docs/assets/schematic/lit-plant.en.dark.png">
    <source media="(prefers-reduced-motion: reduce)" srcset="./docs/assets/schematic/lit-plant.en.light.png">
    <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/schematic/lit-plant-loop.en.dark.webp">
    <img src="./docs/assets/schematic/lit-plant-loop.en.light.webp" width="900" alt="Process flow diagram of a lit turn inside one Muse Code session, with flow moving along the lines. A lit <task> prompt enters on the left; UserPromptSubmit picks the route, sending lit plan to the plan unit (lit-plan, PreToolUse keeps writes in plans/) and plain lit to the build unit (start-work). The plan file flows into the build unit. Its outlet valve is held by a level controller labelled Stop: holds while rows are open. The draft passes an analyser for review-work and lit-verifier, whose diverter sends checked work out as Done, with proof and Evidence, or back to the build unit as rework. Below, a hook signal fills the ledger tank and the handoff tank feeds the next session, which SessionStart reads back. A stream table lists what each stream leaves on disk: plans/<slug>.md, .litmuse/evidence/, .litmuse/ledger/ and .litmuse/handoff/.">
  </picture>
</p>

<details>
<summary>Reading the plant</summary>

Work leaves the build unit through a valve that the Stop hook keeps shut while plan rows are open, then passes the review analyser. Anything that fails review goes back to be built again. Underneath, the hooks fill two tanks: the ledger of tool events, and the handoff that the next session reads back.

</details>

### A run that finishes while you are away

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

**The restore point.** The report names the run id. In the project folder, `npx @litfamily/litmuse@latest restore <run id>` puts every saved file back as it was when the run began, and `--exact` also removes files made since. The last five runs are kept. The copy leaves out `.git`, `.litmuse`, `node_modules`, `.env*`, `*.pem`, `*.key`, `id_*`, files over 5 MB and folders that hold their own `.git`, so a restore never touches them. A project over 500 MB or 50,000 files gets no restore point, and that run asks instead, with a line that says so. A restore cannot take back a step that already left your machine.

**The asking run.** With `autonomy ask`, the guard lets through only readers, the plan's check, the repo's own test and check commands, npm scripts its package.json declares (unless one reads like a release), read-only wait loops and scripts inside the project. Any other step, such as the push above, is parked with its exact text and folder, and the model carries on with what is left. A read outside the project and every Scope root is refused with a hint to add a `Scope roots:` line. When the run has done what it can, it ends in one of two ways. If every row is ticked and the check passes, it closes itself as above. If something needs you, the last reply is one inbox that starts with `WAITING-ON-USER:`. It lists the newest parked steps whole, numbered, outward ones first, with a folder only when it differs from the project root, then the rows that are waiting or impossible, then the answers, one per line. Every refusal on the way opens with `Not a crash: LitMuse's start-work guard stopped this call on purpose.` You answer with one prompt:

- `lit approve` runs the shown local steps, such as a folder made in a read-only Scope root, and grants the shown folders.
- `lit approve x`, typed exactly, also runs the shown outward steps: push, tag, publish, delete, install.
- `lit deny` drops every parked step and keeps refusing it. `lit clear` empties the list and refuses nothing, so a step can park again. `lit skip-row 2` skips row 2. `lit pause` and `lit resume` stop and restart the run. `lit lane-finalize <lane>` closes a helper whose record went stale, so the run can finish.

An answer to a list shown more than 30 minutes ago runs nothing and shows the list as it is now; the next answer runs that one. A parked step the run did not ask for again in 12 hours drops off the list. Every step is checked again before it runs, and a step that runs past 100 s is stopped and stays parked. A step that fails stays parked and holds back only the later steps parked in the same turn; the rest still run, and the reply names each failed step.

**In both modes.** A secret file, your real home folder and any command that prints a stored credential or the whole environment (`printenv`, a bare `env`, `export -p`, `gh auth token`, `git credential fill`, `cat .git/config`) are refused outright and never parked, so no answer can replay them. `lit cancel` ends the run from any folder of the project, and a second session of the project may watch the run and may not change anything until you type `lit cancel` in the first or 15 quiet minutes pass. A script inside the project can still do whatever its author wrote, so keep the plan's own scripts honest. Muse shows no hook text, so the completion line, the report and the inbox reach you through the model, which the hook tells to repeat them word for word.

Three optional plan lines shape the run. `Run charter: commit on feat/qa in .` lets it make plain commits on that branch, in a repository outside the project too when a writable `Scope roots:` line covers it; amend, `--no-verify`, `git add -A`, push and tag stay out, and `git merge`, `cherry-pick`, `revert`, `rebase`, `am` and `pull` need the charter for the current branch as well. `goal: native` also arms Muse's own goal, which always ends itself on a `WAITING-ON-USER:` reply or after 30 turns. A row the model cannot do gets `IMPOSSIBLE: <reason>` under it, and the run moves on.

### Suggestions without `lit`

A prompt without `lit` can still get a hint. Type `plot this csv` with your own copy of lit-scientific-visualization installed, and the model is told that it may fit, next to "none of these", and it decides from your request. Only an installed extension is offered this way; core skills wait for `lit`. When nothing fits, nothing is added. A slash command gets nothing. Each hint rule shipped only after it found at least 85% of the right prompts and fired on at most 10% of near misses, on a sealed test set that was scored once, apart from the everyday checks.

### What a planning turn may do

`lit plan` turns are planning only, and the PreToolUse hook holds that line with an allowlist. Anything unlisted is refused, including MCP tools and tools a later Muse release adds. If the route state goes missing or breaks during a plan turn, the limit stays on.

<details>
<summary>The allowlist, tool by tool</summary>

- **Read-only tools:** `read_file`, `search`, `read_skill`, `web_search`, `web_fetch`, `read_memory`, `work_status`, `work_list`, `subagent_status`, `subagent_wait`, `subagent_read_result`, `subagent_cancel`, `request_user_input`, `get_goal`, `cron_list`.
- **File writes** (`write_file`, `edit_file`, `apply_patch`, `delete_file`) only inside `plans/` and `.litmuse/`, after `..` and symlinks are resolved.
- **Shell** (`bash`, `exec_command`, `shell`) only for one plain command from `ls`, `cat`, `head`, `tail`, `wc`, `rg` or `git log|status|diff|show`, with listed flags and no `;`, `&`, `|`, `<`, `>`, backticks, `$` or line breaks. `bash_input` is refused.
- **Child agents** only as read-only `litmuse/*` agents (lit-planner, librarian-researcher, lit-verifier, quality-reviewer and the Korean prose agents).

Route state lives outside the project, under `~/.local/state/litmuse/`, so no tool in a planning turn reaches it. Each hook's declared command carries a digest of its code, so when an update changes a hook, Muse asks you to approve it again.

</details>

## Skills and child agents, on their own

Start a prompt with `lit`, and LitMuse picks the skills that fit and gives the model the key steps of each. A plain `lit <task>` runs lit-loop with every skill the task fits, up to eight beside the route. `lit +debug` adds debugging, `lit refactor` is a route of its own, and `litmuse why "<prompt>"` shows the route, the rule that chose it and the skill plan for any prompt without running anything.

Seven skills ride along with their key steps, a few lines each, so the model has them without loading the whole skill: debugging, refactor, review-work, litresearch, structural-search, lit-humanizer and lit-crucible. Before its first file change the model writes one line, such as `Skills: litresearch use` (or `litresearch skip: <reason>`), and follows the steps. It repeats the line in its closing reply, the only reply LitMuse can check. A planned skill that was neither loaded with `read_skill` nor skipped is asked for once at the end of the turn, and the full skill stays available when the key steps are not enough.

The model also calls helpers when the task has the shape that pays for them. The ladder has four rungs, read from the words of your prompt:

- **Review.** A risky change (migrations, security, login or token code, releases) gets one fresh reviewer before the model calls it done. The reviewer is told to stop after about five minutes and report the likeliest failures first.
- **Fan-out.** For dozens of similar items, the model first asks you once, with the size and cost, and works through them itself until you say yes.
- **Parallel.** Work across several named packages gets one helper per package, in its own worktree when it writes files. The model merges them and runs every package's tests itself.
- **Explore.** A whole-repository read starts one read-only explorer that returns a short list with file and line.

Everything else, including a small fix, stays a single pass. During a start-work run the helpers follow the run guard: only the read-only `litmuse/*` agents start at first, and `litmuse/lit-executor` starts once your Muse has named a child session to the SubagentStart hook, so the child's own calls meet the same guard.

Nothing here happens without the word `lit`. A prompt that does not start or end with `lit` starts no route, no plan guard, no run, no skill steps and no helper. The only thing it can get is the one suggestion described under [Suggestions without `lit`](#suggestions-without-lit), and when no rule fits it gets nothing.

## Update and uninstall

To update, run the install line again; the ends you chose stay. To remove everything, run `uninstall` (add `--dry-run` to preview); it takes the rules-file block out too, and the icon font when `--round` added it and it is unchanged (other products may then draw square ends). Plans and `.litmuse/` folders in your projects stay where they are.

`update` asks the npm registry first. When a newer LitMuse is out, it names that version, prints `npx @litfamily/litmuse@latest update` and stops, so the newer copy does the update; `--offline` skips the check and says so.

| Task | Command |
| --- | --- |
| Install | `npx @litfamily/litmuse@latest install` |
| Preview first | `npx @litfamily/litmuse@latest install --dry-run` |
| Update | `npx @litfamily/litmuse@latest update` |
| Check | `npx @litfamily/litmuse@latest doctor` |
| Remove | `npx @litfamily/litmuse uninstall` |

## Troubleshooting

**Muse also loads my personal rules and skills from other tools.** Muse reads personal rules and skills written for other coding tools, such as a user rules file or a personal skills folder, and LitMuse leaves that on because those rules are yours. Its session context asks Muse to use the LitMuse skill for every lit route.

**`doctor` warns about a personal skill.** It shares a name with a LitMuse skill or comes from another tool's plugin folder. For a clean run, switch off "Personal rules fallback" and "Personal skills fallback" in `/settings`; a headless run takes `muse exec --no-foreign-personal-context` (the interactive `muse` rejects that flag on 1.4.11).

**`doctor` shows `INFO leftover`.** LitMuse ships no engine runtime any more; releases up to 0.1.11 cached them under `~/.local/share/litmuse/runtime/`, and `uninstall` never removed that folder. Nothing reads it now (an extension sets up its own engines), so delete it to free the space.

**lit-team stops with `team state lock timed out`.** The lit-team script takes a short lock on the team folder while it updates the team file, and a process that crashed can leave that lock behind. The next command clears it on its own: a lock with no owner record that is older than 5 seconds (or the stale window, if that is longer), a lock whose process is gone, and a lock held for more than 10 minutes, even when its process number now belongs to another program. When the message still appears, it names the lock folder and its holder, `held by pid <n> for <s> s` or `with no owner record`. A live holder is a lit-team command still running in another session, so let it finish. If nothing is running, close the other Muse sessions on this project and delete the named `.lock` folder under `.litmuse/team/<team-id>/`.

## Reference

[docs/reference.md](./docs/reference.md) holds what a first install does not need: [every hook](./docs/reference.md#hooks), [the live record behind the card](./docs/reference.md#the-live-record-behind-the-card), and [the short block in Muse's own rules file](./docs/reference.md#a-short-block-in-muses-own-rules-file).

### Safety

The installer writes to `~/.local/share/litmuse/` and, through the `muse` CLI, to Muse's own plugin store and settings, and it writes nothing under `~/.claude` or `~/.codex`. Only `--round` writes elsewhere: the icon font and its licence, in your own font folder. Hooks fail open: if one breaks, your session continues. A start-work run keeps its own state outside the project, refuses secrets, your real home folder and credential printers in both run modes, and in the run without questions saves a restore point first ([details](#a-run-that-finishes-while-you-are-away)).

<details>
<summary>Everything the installer and <code>extensions</code> write, back up and refuse</summary>

- **Backups first.** The installer backs up `~/.config/muse/settings.json` and Muse's `installed.json` first, and it reads Muse's credential file in no step. The one file it edits outside those is Muse's user rules file, and only inside its own marked block ([details](./docs/reference.md#a-short-block-in-muses-own-rules-file)).
- **Refusals.** It refuses to replace a bundle directory that is a symbolic link, holds someone else's files, or was edited after install.
- **The icon font.** `--round` writes `SymbolsNerdFontMono-Regular.ttf` and `SymbolsNerdFontMono-LICENSE.txt` and no other name. The archive and both files must match pinned SHA-256 values, an existing file is never replaced, a linked folder is refused, and `icon-font.json` in LitMuse's folder lists what was added. When any of this fails, the install still succeeds and says why.
- **Pinned by a test.** It writes nothing under `~/.claude` or `~/.codex`; a test pins that.
- **`extensions`** writes only when you add `--yes`, and then only three places: Muse's user skills (through `muse skills install` and `uninstall`), `~/.config/muse/extension-backups/`, and its own clone in `~/.cache/litmuse/extensions-src`. A linked folder in any of them stops it before the first change.

</details>

## Family

LitMuse is one of the seven LitFamily packages, and the row of product names on the cover lists all seven. Each package brings the same way of working to one coding agent and installs and runs on its own, so you only need the one for the agent you use.

## License

MIT, © LitMuse contributors. LitMuse is an independent community project and is not affiliated with or endorsed by Meta.

The LitMuse and LitFamily names, logos and mascot art are covered by [TRADEMARK.md](./TRADEMARK.md).
