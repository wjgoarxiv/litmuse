<p align="center"><picture><source media="(prefers-reduced-motion: reduce)" srcset="./docs/assets/cover-motion-still.webp" /><img src="./docs/assets/cover-motion.webp" width="100%" alt="LitFamily motion cover: a terminal in a sunset look. The round-cornered card of litmuse status --card for a start-work route frames the screen with its stage map, task gauge, skill pills and lanes, a pixel LITFAMILY wordmark and a striped half-sunk sun fill the middle, the row of eight product names lights LITMUSE, and a shell prompt holds the command at the bottom." /></picture></p>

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
stop, type `lit handoff`. Muse saves a note, and in the next session `lit now` tells you where to pick up.

<p align="center"><a href="#install">Install</a> &nbsp; <a href="#quick-start">Quick start</a> &nbsp; <a href="#what-you-see">Showcase</a> &nbsp; <a href="https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference.md">Reference</a> &nbsp; <a href="https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference.md#safety">Safety</a> &nbsp; <a href="./README_ko-KR.md">한국어</a></p>

<p align="center"><img src="./docs/assets/readme/demo.webp" width="960" alt="A silent loop of Muse Code with a second pane running `litmuse status --card --watch`, in eight captioned steps. After the prompt &quot;lit fix the --shout flag so it prints capitals, with a test&quot;, the reply opens with LIT IGNITED · lit-loop and the card lights its map at PIN. Writing the test moves it to RED, the fix moves it to GREEN, and the passing test with node greet.js --shout Ada printing HELLO, ADA! moves it to VERIFY. A second reader, lit-verifier, shows up as a lane on the card and finishes, and the summary lists what was checked." /></p>

The loop above is one request from start to finish. Muse works in the upper pane. In the lower one, LitMuse's card names the route, moves along its map as the test fails and then passes, and shows the second reader while it checks the result.

<p align="center"><sub>The card is LitMuse's own output, filmed with an earlier release, so it looks a little different today. The Muse screen around it is redrawn, and the last scene is fifteen minutes later.</sub></p>

## Install

You need Node.js 20 or newer and Muse Code, signed in once. Run this from any folder:

```bash
npx @litfamily/litmuse@latest install
```

The installer shows every place it will write to, then asks up to four short questions.

| Question | Enter means | What it is about |
| --- | --- | --- |
| Approvals | No | Let Muse run LitMuse's 10 hooks and 11 agents |
| Rules file | Yes | A short LitFamily block in Muse's own rules file |
| Auto handoff | Keeps your setting (off at first; 40% is a good start) | At what share of the context LIT writes a handoff note, off to 99% |
| Extensions | No | The 17 skills that make decks, documents, sheets, figures, web pages, films and 3D scenes |

**Press `y` at Approvals.** Muse runs a plugin's hooks and agents only after you approve them, and the word `lit` is
read by a hook. Without the approval the skills and commands are there, but a plain `lit` request, the run guard and the
handoff note stay off.

<p align="center"><img src="./docs/assets/showcase/install-ask.webp" width="820" alt="The first install question, LIT 1/3, Approvals [y/N]: Muse runs plugin hooks and agents only after you approve them; Yes approves these 21 (10 hooks, 11 agents) now, No prints the commands for later. Two buttons, with No as the default, and a key line where l lists all 21." /></p>

Said No? Run the same line again and press `y`, or run the `muse plugins approve …` lines it printed. After an update Muse
asks again for the agents, and for any hook whose code changed. Then quit Muse and start it again.

Want to look first? `npx @litfamily/litmuse@latest install --dry-run` prints the plan and writes nothing. The reference
has [each install step and where it writes](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference.md#what-install-does) and
[every switch](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference.md#install-switches).

If you would rather have a coding agent do it, paste it the prompt below. It shows you what would change and waits for
your yes. The approvals stay with you.

<details>
<summary>Install prompt for a coding agent</summary>

Paste this into a coding agent opened in any folder:

```text
Install LitMuse, the LitFamily plugin for Meta's Muse Code. "npx --yes @litfamily/litmuse@latest install --agent" prints these same steps.
Use only the official npm package @litfamily/litmuse; add no other source, except the pack in step 3 after my explicit yes to it, and do not approve hooks, trust or sign-in for me.
1. Check that Node.js 20 or newer and muse are on PATH (muse --version).
2. Preview: npx --yes @litfamily/litmuse@latest install --dry-run
   Show me what it would change.
3. Ask me, with the defaults:
   - Keep every default? (yes)
   - Add the short LitFamily block to Muse's user rules file? (yes; for no, add --no-agent-file to every install and update command below; it lasts one run)
   - Approve the LitMuse hooks and agents? (no; I run the muse plugins approve commands myself)
   - Install the wjgoarxiv-skills pack from github.com/wjgoarxiv/wjgoarxiv-skills (17 skills that make decks, documents, workbooks, figures, web interfaces, covers and films, and 3D scenes; rendering 3D needs Blender, which the pack does not install)? (no; no answer, or "keep every default", means no: install nothing and say nothing more about it)
   - At what percent of context should LIT write a handoff note, 1 to 99 or off? (off; for a percent, add --auto-handoff 40 to the install line, 40 is a good start; it holds for every project)
   - Install for every project? (yes; for the current project only, add --scope project)
   Tell me about the icon font: install and update add SymbolsNerdFontMono-Regular.ttf and its licence file to ~/Library/Fonts on macOS or ${XDG_DATA_HOME:-~/.local/share}/fonts on Linux, only when no icon font is here. They ask nothing and take no flag for it. On Windows they add none. A failed download prints one line and the install still succeeds.
   Tell me what I will see: the status card. It needs no flag; I run npx --yes @litfamily/litmuse@latest status --card in my own terminal.
4. Wait for my yes, then install: npx --yes @litfamily/litmuse@latest install --yes
   Only if I said an explicit yes to the pack, and only after that install finished: npx --yes @litfamily/litmuse@latest extensions install --all --yes
   (it needs git and muse on PATH; on STOP or FAIL show me the lines and stop). The install line's --yes is never consent to the pack.
   Later updates: npx --yes @litfamily/litmuse@latest update --yes
5. Check: the install must print a line that starts with ROUND_ENDS:. Then run npx --yes @litfamily/litmuse@latest doctor
   It passes with "LitMuse doctor: PASS". Until I approve, "approvals needed" and exit code 1 are expected. A FAIL line is a failed step: show me the lines and stop.
6. Show me this and ask if both ends are round, in the terminal that will show the status card:  LIT 
   Round: nothing to do.
   Boxes or question marks: an installed symbols font alone is no proof that a terminal uses it. For round ends I set my terminal's own font to a full Nerd Font, or add Symbols Nerd Font Mono as its fallback font (iTerm2: Non-ASCII Font, VS Code: terminal.integrated.fontFamily, kitty: symbol_map). Terminal.app has no fallback setting, so it needs a full Nerd Font as its font.
   Over SSH, on a phone, or no answer: leave it.
7. Show me the "Written:" list, anything it refused, and the muse plugins approve commands it printed. Only I run those commands, quit Muse and start it again, sign in, and trust a folder or Git repository.
```

</details>

## Quick start

Open Muse in a project with `muse` and write your request the way you always do. Put `lit` at the start or at the end:

```text
lit fix the date parsing bug in src/dates.js, with a test
```

The reply opens with `🔥 LIT IGNITED · lit-loop 🔥`. Muse writes a test that fails, fixes the bug, runs the test again, and
ends by telling you what it checked and what it could not.

Lost track while it works? Type `lit now`, or just ask "what should I do now?". You get a short answer in your language:
where this session stands, what is happening, and what you do next, which is often nothing. The work goes on.

When you stop for the day, type `lit handoff`. Next time, `lit now` in a new session shows the one thing to pick up across
your recent sessions. `lit adhd` is the same word.

A request without `lit` runs as plain Muse Code. LitMuse adds something in two cases only: you ask
where things stand, or it has a [hint about an extension you installed](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference.md#suggestions-without-lit).

## What you can type

Most days `lit <task>` is all you need. For a bigger job, go step by step; each step leaves a file the next one reads.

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
| Know what to do now | `lit now` | Where this session stands and what you do next; in a new session, the one thing to pick up |
| See all your sessions | `lit now detail` | A board with bars, what is left and what not to forget, then each session |

[More ways to start](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference.md#ways-to-start) · [all 33 skills](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference.md#what-you-get) ·
[every command and setting](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference.md#commands-and-settings)

## What you see

Every picture here is drawn by LitMuse's own code, from made-up projects. The install picture above was taken with a test
stand-in for Muse.

**While it works,** the LIT card shows the stage you are in, the next plan row and the helpers running beside it. Muse leaves
plugins no room on its own screen, so open the card in a second pane, in the same project folder:

```bash
npx @litfamily/litmuse@latest status --card --watch
```

<p align="center"><img src="./docs/assets/showcase/card-work.webp" width="820" alt="The LIT card during a start-work run: a stage map with interview and plan ticked and work lit, task 2/4 with next row 3, Update the changelog, two lanes lit-executor and lit-verifier running, a start-work skill pill, the branch main, the plan file and a pixel sunset." /></p>

Press `q` to close it. Inside Muse, `/lit-status` shows the same record as text.

**When a long run ends,** you get one report: what is done, what is blocked and why, what was skipped, and the line that puts
your files back. The hook writes it, and Muse repeats it to you word for word.

<p align="center"><img src="./docs/assets/showcase/zero-touch-end.webp" width="820" alt="What the Stop hook hands Muse at the end of a run: the plan is complete, four skipped steps (npm version patch, git tag v0.3.1, npm publish --access public, git push origin main --tags) are listed for you to run yourself, and a restore command puts the project back as it was when the run started." /></p>

**When you come back,** `lit now` in a new session reads your recent sessions, plans and Git and answers in about six lines: what
changed, the one thing to do, and the text to type. `lit now detail` opens the board of all sessions.

<p align="center"><img src="./docs/assets/showcase/adhd-verdict-en.webp" width="820" alt="litmuse rewind --lang en: since the last look, 1 finished and 1 waiting on you; do now, in payments-api, answer that session's question; type nothing, answer in payments-api; why, that session waits for your answer, and if not, it keeps waiting; read 2/2 sessions." /></p>

[More screens: the finished card, the inbox, the board of all sessions, the handoff note](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference.md#more-screens)

## Let it run while you are away

Write a plan with `lit plan <task>` and answer `yes`. LitMuse first saves a copy of your project files, then Muse works through
the plan without asking you anything. It will not push, publish, tag, bump a version, read secrets or write outside the
project, and it commits only on a branch that the plan names for it. Those steps are skipped and listed in the report, ready for you to run yourself.

If you don't like the result, run the restore line from the report. Three limits are good to know. The guard is one of the
hooks, so it works only once you have approved them. It is no sandbox, so a script that was already in your project can
still do whatever its author wrote. And in a project over 500 MB or 50,000 files the copy leaves out the largest folders;
the run names them, because changes in there cannot be undone.

Prefer to be asked? `npx @litfamily/litmuse@latest config autonomy ask` collects such steps in one list for you to answer.
[How both runs work](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference.md#long-runs-that-finish-themselves)

## Extensions

Slides, Word reports, Excel sheets, figures, web pages, short films and 3D scenes come from seven extra families on the
[wjgoarxiv-skills](https://github.com/wjgoarxiv/wjgoarxiv-skills) shelf. You don't have to set anything up: ask for a deck
with `lit`, Muse asks once whether to install the skill, and after your `y` it installs it and makes the deck.
The `3dscenes` family has no `lit` word of its own: add it with `npx @litfamily/litmuse@latest extensions install --family 3dscenes`, or say yes to the pack at install.

<table>
<tr><td width="33%" valign="top"><img src="./docs/assets/parity/lit-pptx-deck.png" width="260" alt="A lit-pptx status deck: KPI row and a column chart of suite growth per wave." /><br /><b>lit-pptx</b> · a deck</td><td width="33%" valign="top"><img src="./docs/assets/parity/pid-reactor-feed.webp" width="260" alt="P&amp;ID of a reactor feed train with the equipment drawn in its real shape: feed tank TK-101, pump P-101, heater E-101, stirred reactor R-101, control valves TV-201 and LV-101, relief valve PSV-101, a legend and a title block." /><br /><b>lit-schematic</b> · a P&amp;ID, pack example</td><td width="33%" valign="top"><img src="./docs/assets/parity/3d-lab-rig.webp" width="260" alt="Photoreal render of a gas hydrate lab rig: a red gas cylinder, a bench with a syringe pump, a gas chromatograph and a view cell in a glass water bath, and a chiller joined to the bath by two black hoses." /><br /><b>3d-plant</b> · a 3D render from a P&amp;ID, pack example</td></tr>
</table>

| Family | What it makes |
| --- | --- |
| `decks` | PowerPoint decks |
| `documents` | Word reports, proposals and manuscripts |
| `sheets` | Excel workbooks with live formulas |
| `figures` | Diagrams, P&IDs and cutaways, plots of your data |
| `design` | Web pages, and a visual check of a finished one |
| `video-covers` | Short films and README covers |
| `3dscenes` | 3D scenes: models, looks, assets, web viewers and checks (rendering needs Blender, which is not installed) |

[Installing by hand, updating and removing them](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference.md#extensions)

## Check, update, remove

```bash
npx @litfamily/litmuse@latest doctor      # is everything in place?
npx @litfamily/litmuse@latest update      # get the newest release
npx @litfamily/litmuse@latest uninstall   # take out what LitMuse added
```

A healthy `doctor` ends in `LitMuse doctor: PASS`. `APPROVAL NEEDED` beside a hook or agent means Muse still waits for your
yes, and the line to run is next to it. LitMuse never updates on its own, since an update can need your approval again.
Your plans and `.litmuse/` folders stay after an uninstall.

## Learn more

| Page | What it covers |
| --- | --- |
| [Reference](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference.md) | Every install switch, the card, handoffs, long runs, all skills, commands and settings |
| [Hooks](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference.md#hooks) | What each of the 10 hooks does |
| [Safety](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference.md#safety) | What LitMuse writes, backs up and refuses |
| [Troubleshooting](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference.md#troubleshooting) | Warnings from `doctor`, rules and skills from other tools |
| [The Muse app](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference.md#the-muse-app) | What works in the desktop app, and what belongs to the terminal |
| [Status bar preset](./docs/hud-preset.md) | `/hud` and theme settings that suit the card |
| [Release history](./CHANGELOG.md) | What changed per version |

## LitFamily

LitMuse is one of eight. Each LitFamily product is made for its own coding agent and works on its own, so install only the one you
use: [LitClaude](https://github.com/wjgoarxiv/litclaude), [LitHermes](https://github.com/wjgoarxiv/lithermes),
[LitCodex](https://github.com/wjgoarxiv/litcodex), [LitOpenCode](https://github.com/wjgoarxiv/litopencode),
[LitGrok](https://github.com/wjgoarxiv/litgrok), LitMuse, [LitGravity](https://github.com/wjgoarxiv/litgravity)
and [LitPi](https://github.com/wjgoarxiv/litpi) (for pi and oh-my-pi). The [LitFamily page](https://github.com/wjgoarxiv/litfamily) shows them side by side.

LitMuse is released under the [MIT license](./LICENSE), © LitMuse contributors. It is an independent community project and is not
affiliated with or endorsed by Meta. The LitMuse and LitFamily names, logos and mascot art are covered by
[TRADEMARK.md](./TRADEMARK.md).
