<p align="center"><picture><source media="(prefers-reduced-motion: reduce)" srcset="./docs/assets/cover-motion-still.webp" /><img src="./docs/assets/cover-motion.webp" width="100%" alt="LitFamily motion cover: a terminal in a sunset look. The round-cornered card of litmuse status --card for a start-work route frames the screen with its stage map, task gauge, skill pills and lanes, a pixel LITFAMILY wordmark and a striped half-sunk sun fill the middle, the row of eight product names lights LITMUSE, and a shell prompt holds the command at the bottom." /></picture></p>

<h1 align="center">LitMuse</h1>
<p align="center"><strong>Keep the work lit.</strong></p>
<p align="center">LitMuse is an add-on for Muse Code, Meta's terminal coding agent. Write <code>lit</code> before a request, and Muse tests its work and tells you what it checked. Its scripts and helper agents run only after you approve them.</p>

## Install

```bash
npx @litfamily/litmuse@latest install
```

Run it once, from any folder. You need Node.js 20 or newer, and Muse Code, signed in once.

- **Look first:** `npx @litfamily/litmuse@latest install --dry-run` prints the plan and writes nothing.
- **Take it out:** `npx @litfamily/litmuse@latest uninstall` removes what LitMuse added to Muse.

**Then do this:**

1. **Press `y` at the question "Approvals".** Enter means **No** there. LitMuse works through hooks, small scripts that
   Muse starts at certain moments, and one of them reads the word `lit`. Muse runs none of them before you approve them, so
   after a No the word `lit` stays off.
2. Answer up to three more questions. Enter adds a short LitFamily block to Muse's own rules file, leaves the automatic
   handoff note as it is (off at first), and says **No** to the 17 extra skills. If you have no icon font, the installer
   adds a small one without asking (macOS and Linux).
3. Quit Muse and start it again.
4. Open a project and put `lit` in front of your next request.

<p align="center"><img src="./docs/assets/showcase/install-ask.webp" width="820" alt="The first install question, LIT 1/3, Approvals [y/N]: Muse runs plugin hooks and agents only after you approve them; Yes approves these 21 (10 hooks, 11 agents) now, No prints the commands for later. Two buttons, with No as the default, and a key line where l lists all 21." /></p>

Pressed Enter too fast? Run the install line again and press `y`. **After an update you are asked again:** for all the
agents, and for every hook whose code changed. Until you say yes, those stay off.

[Each question and what Enter does](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference.md#install-questions) ·
[each place the installer writes to](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference.md#what-install-does) ·
[every switch](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference.md#install-switches)

You can also hand the job to a coding agent. Paste it the prompt below. It shows you what would change and waits for your
yes. The approvals stay with you.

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

<p align="center">
<a href="https://www.npmjs.com/package/@litfamily/litmuse"><img src="https://img.shields.io/npm/v/@litfamily/litmuse?color=FF6337&amp;label=npm" alt="npm version" /></a>
<a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license" /></a>
<a href="https://github.com/wjgoarxiv/litmuse/stargazers"><img src="https://img.shields.io/github/stars/wjgoarxiv/litmuse?style=flat" alt="GitHub stars" /></a>
</p>

<p align="center"><a href="#install">Install</a> &nbsp; <a href="#what-you-see">What you see</a> &nbsp; <a href="#quick-start">Quick start</a> &nbsp; <a href="#limits">Limits</a> &nbsp; <a href="https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference.md">Reference</a> &nbsp; <a href="https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference.md#safety">Safety</a> &nbsp; <a href="./README_ko-KR.md">한국어</a></p>

## What you see

**Before.** You ask Muse for a feature. It writes the code and says it is finished. A day later you find that the tests
never ran. In a new session you explain the whole project again.

**With `lit`.** You send the same request with one word in front. Muse first writes down what "finished" means for this
task. It adds a test that fails, changes the code, and runs the test again. The reply ends with what Muse checked and what
it could not check.

Here is one whole request. Muse works in the upper pane. The lower pane is a second terminal with LitMuse's status card,
which follows the work step by step:

<p align="center"><img src="./docs/assets/readme/demo.webp" width="960" alt="A silent loop of Muse Code with a second pane running `litmuse status --card --watch`, in eight captioned steps. After the prompt &quot;lit fix the --shout flag so it prints capitals, with a test&quot;, the reply opens with LIT IGNITED · lit-loop and the card lights its map at PIN. Writing the test moves it to RED, the fix moves it to GREEN, and the passing test with node greet.js --shout Ada printing HELLO, ADA! moves it to VERIFY. A second reader, lit-verifier, shows up as a lane on the card and finishes, and the summary lists what was checked." /></p>

<p align="center"><sub>The film shows an earlier release and stops while the card is at VERIFY. The card is LitMuse's own output. The Muse screen around it is redrawn, and the last scene is fifteen minutes later.</sub></p>

## Quick start

Open Muse in a project with `muse` and write your request the way you always do, with `lit` at the start or at the end:

```text
lit fix the date parsing bug in src/dates.js, with a test
```

The reply opens with `🔥 LIT IGNITED · lit-loop 🔥` and ends with a short report. Most days this is all you need. These are
the other words worth knowing:

| Type this | What you get |
| --- | --- |
| `lit plan <task>` | A written plan in `plans/`. No code changes until you answer `yes` |
| `lit review` | A review from five angles, problems first |
| `lit research <question>` | An answer with its sources |
| `lit handoff` | What was built, how it was checked and what is left, saved to a file |
| `lit now` | Where the work stands and what you do next, which is often nothing |
| `lit cancel` | The run stops |

Without `lit`, no LitMuse workflow starts and Muse works as usual. There are two exceptions. Ask only "what should I do now?"
and you get the `lit now` answer. And if you installed one of the [extensions](#extensions), Muse can get
[a hint that it fits your request](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference.md#suggestions-without-lit).

[Every word you can type](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference.md#ways-to-start) ·
[every command and setting](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference.md#commands-and-settings)

## What it is good at

### You decide what runs

LitMuse brings 10 hooks and 11 helper agents, and each one waits for your approval. Press `l` at the install question to
read the whole list before you answer. You can also say No and approve them one at a time later, with the
`muse plugins approve …` lines that the installer prints.

Your yes counts for the code you approved. Each hook carries a fingerprint of its code. If the code on your disk is a
different one, the hook refuses to run. LitMuse also never updates itself. New code comes only when you run the update, and
then you are asked again.

You can use a part of LitMuse without approving anything. The skills and commands work right away, for example
`/lit plan <task>`. The word `lit` on its own, the stop before a push, the saved copy of your files and the automatic
handoff note need the approved hooks. [What each hook does](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference.md#hooks)

### Let it run while you are away

Type `lit plan <task>`, read the plan, and answer `yes`. LitMuse saves a copy of your project files, and Muse works through
the plan row by row. LitMuse asks you nothing on the way. It stops Muse from pushing, publishing, tagging, raising a version,
reading secrets or writing outside the project. Such a step is skipped and written down for you.

At the end you get one report. In this one the plan is complete, and four steps are left for you:

<p align="center"><img src="./docs/assets/showcase/zero-touch-end.webp" width="820" alt="What the Stop hook hands Muse at the end of a run: the plan is complete, four skipped steps (npm version patch, git tag v0.3.1, npm publish --access public, git push origin main --tags) are listed for you to run yourself, and a restore command puts the project back as it was when the run started." /></p>

<p align="center"><sub>Muse does not show a script's text to you. LitMuse hands it this report, and Muse repeats it word for word.</sub></p>

If you do not like the result, paste the last command of the report into a terminal in the project folder. It puts the saved
files back as they were when the run began. What it replaces is kept in `.litmuse/restored-over/`.

Four things to know before you walk away:

- The stop before a push and the saved copy work only with approved hooks.
- Muse's own permission questions can still appear, and one of them can hold the run until you answer.
- The saved copy needs Git. Without it, LitMuse holds risky steps for your answer at the end.
- The run commits only when the plan has the line `Run charter: commit on <branch> in <repo>`.

Would you rather be asked each time? `npx @litfamily/litmuse@latest config autonomy ask` collects such steps in one list for
you to answer. [How both kinds of run work](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference.md#long-runs-that-finish-themselves)

### Stop today, go on tomorrow

Type `lit handoff` before you stop. Muse writes down what was built, how it was checked and what is left, and tells you where
the file is. Next time, open a new session and type `lit now`. LitMuse looks through your recent sessions, plans and Git, and
names the one thing to do next:

<p align="center"><img src="./docs/assets/showcase/adhd-verdict-en.webp" width="820" alt="litmuse rewind --lang en: since the last look, 1 finished and 1 waiting on you; do now, in payments-api, answer that session's question; type nothing, answer in payments-api; why, that session waits for your answer, and if not, it keeps waiting; read 2/2 sessions." /></p>

When a chat gets too long, Muse shortens it by itself. With approved hooks, LitMuse saves a short note just before that and gives
it back to Muse afterwards. You can have a fuller note earlier: choose a percentage at install or later, 40 is a good start.
When the chat is that full, Muse writes the note and reminds you to type `/compact`. This automatic handoff note is off until
you choose ([automatic handoff](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference.md#automatic-handoff)).

### Watch it from a second pane

Muse leaves add-ons no room on its own screen. So LitMuse draws its status card in a second terminal window or pane. Open one
in the same project folder and run:

```bash
npx @litfamily/litmuse@latest status --card --watch
```

<p align="center"><img src="./docs/assets/showcase/card-work.webp" width="820" alt="The LIT card during a start-work run: a stage map with interview and plan ticked and work lit, task 2/4 with next row 3, Update the changelog, two lanes lit-executor and lit-verifier running, a start-work skill pill, the branch main, the plan file and a pixel sunset." /></p>

The card shows the stage, the next step of the plan and the helpers at work, which it calls lanes. Press `q` to close it. The
frame needs a dark terminal with 256 colours and at least 64 columns. Anywhere else you get the same facts as plain text,
and so does macOS Terminal.app at first. Inside Muse, `/lit-status` prints them too.
[More about the card](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference.md#the-status-card)

<p align="center"><sub>The pictures come from made-up projects and are drawn by LitMuse's own code. The install question was taken with a test program in place of Muse.</sub></p>

## It also does this

- **Finds the weak spots of a plan.** `lit crucible` says where a plan is likely to fail. Once the work is under way, it
  answers `CONTINUE`, `FIX` or `STOP`.
- **Clears up a vague idea.** `lit interview <idea>` asks questions until the goal is clear.
- **Shows all your sessions.** `lit now detail` puts them on one board, with what is left and what not to forget.
- **Smooths stiff text.** `lit humanize <file>` reworks Korean or English prose and keeps the facts.

[All 33 skills](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference.md#what-you-get) ·
[more screens](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference.md#more-screens)

### Extensions

17 extra skills make files, pictures and 3D scenes. They come from
[wjgoarxiv-skills](https://github.com/wjgoarxiv/wjgoarxiv-skills) in seven families. Ask for a deck with `lit`, and Muse asks
once whether to install the skill. After your `y` it installs it and makes the deck.

<p align="center"><img src="./docs/assets/parity/lit-pptx-deck.png" width="270" alt="A lit-pptx status deck: KPI row and a column chart of suite growth per wave." /> <img src="./docs/assets/parity/pid-reactor-feed.webp" width="270" alt="P&amp;ID of a reactor feed train with the equipment drawn in its real shape: feed tank TK-101, pump P-101, heater E-101, stirred reactor R-101, control valves TV-201 and LV-101, relief valve PSV-101, a legend and a title block." /> <img src="./docs/assets/parity/3d-lab-rig.webp" width="270" alt="Photoreal render of a gas hydrate lab rig: a red gas cylinder, a bench with a syringe pump, a gas chromatograph and a view cell in a glass water bath, and a chiller joined to the bath by two black hoses." /><br /><sub>A slide from <code>lit-pptx</code>, a plant drawing from <code>lit-schematic</code>, and a 3D render that <code>3d-plant</code> made from such a drawing. The last two are examples from the pack.</sub></p>

| Family | What it makes |
| --- | --- |
| `decks` | PowerPoint decks |
| `documents` | Word reports, proposals and manuscripts |
| `sheets` | Excel workbooks with live formulas |
| `figures` | Diagrams, plant drawings (P&IDs) and plots of your data |
| `design` | Web pages, and a visual check of a finished one |
| `video-covers` | Short films and README covers |
| `3dscenes` | 3D models, scenes and web viewers. Rendering needs Blender, which you install yourself |

Muse does not offer `3dscenes` by itself. Say yes to the extensions at install, or run
`npx @litfamily/litmuse@latest extensions install --family 3dscenes`.
[Installing by hand, updating, removing](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference.md#extensions)

## Limits

- **Muse can still be wrong.** LitMuse makes it test and report. Read the report before you rely on the work.
- **The stop before a push is no sandbox.** While Muse works through a plan alone, a guard reads each command as text. A script
  that was already in your project can still do whatever its author wrote.
- **The saved copy leaves some files out:** files over 5 MB, `node_modules`, `.env` files and keys. In a project over 500 MB or
  50,000 files it also leaves out the largest folders. The run names them, because changes in there cannot be undone.
- **Muse passes on what LitMuse says.** Muse shows no text from a hook, so the `lit now` answer and the end report reach you in
  Muse's own reply.
- **It is made for the terminal.** In the Muse desktop app a skill you call by name loads. Whether the hooks run there is untested
  ([the Muse app](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference.md#the-muse-app)).

## Check, update, remove

```bash
npx @litfamily/litmuse@latest doctor
```

A healthy `doctor` ends in `LitMuse doctor: PASS`. `APPROVAL NEEDED` beside a hook or agent means that Muse still waits for your
yes, and the line to run is next to it. To get a new release, run `npx @litfamily/litmuse@latest update` and press `y` at
Approvals again. To take LitMuse out, run `npx @litfamily/litmuse@latest uninstall`. Your plans and the `.litmuse/` folders in your
projects hold your own records, so they stay. If something looks wrong, start with
[troubleshooting](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference.md#troubleshooting).

## Learn more

| Page | What it covers |
| --- | --- |
| [Reference](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference.md) | Every install question and switch, the card, long runs, all skills, commands and settings |
| [Hooks](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference.md#hooks) | What each of the 10 hooks does |
| [Safety](https://github.com/wjgoarxiv/litmuse/blob/main/docs/reference.md#safety) | What LitMuse writes, backs up and refuses |
| [Status bar preset](./docs/hud-preset.md) | Settings for Muse's own status bar that suit the card |
| [Release history](./CHANGELOG.md) | What changed per version |

## LitFamily

LitMuse is one of eight. Each LitFamily product is made for its own coding agent and works on its own, so install only the one
you use: [LitClaude](https://github.com/wjgoarxiv/litclaude), [LitHermes](https://github.com/wjgoarxiv/lithermes),
[LitCodex](https://github.com/wjgoarxiv/litcodex), [LitOpenCode](https://github.com/wjgoarxiv/litopencode),
[LitGrok](https://github.com/wjgoarxiv/litgrok), LitMuse, [LitGravity](https://github.com/wjgoarxiv/litgravity)
and [LitPi](https://github.com/wjgoarxiv/litpi) (for pi and oh-my-pi). The [LitFamily page](https://github.com/wjgoarxiv/litfamily)
shows them side by side.

If LitMuse saves you from explaining the same project twice, a star on GitHub helps other Muse Code users find it. Questions and
bug reports go to the [issues page](https://github.com/wjgoarxiv/litmuse/issues).

LitMuse is released under the [MIT license](./LICENSE), © LitMuse contributors. It is an independent community project and is not
affiliated with or endorsed by Meta. The LitMuse and LitFamily names, logos and mascot art are covered by
[TRADEMARK.md](./TRADEMARK.md).
