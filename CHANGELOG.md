# Changelog

## 1.1.26 — 2027-01-01

- The status card now says `YOUR TURN` when every open row of the plan has its `BLOCKED:` or `IMPOSSIBLE:` mark on the line below it, which is where start-work writes it. Before, it looked only in the row itself and said that the work went on.

## 1.1.25 — 2027-01-01

- `lit start order-page` and `/start-work order-page` now start the open plan with that name, such as `plans/order-page.md` or `plans/2027-01-01-order-page.md`, as its path does. Before, LitMuse took the word for a task. When two open plans have the name, nothing starts and the reply lists them.

## 1.1.24 — 2027-01-01

- While Muse works and no stage is known, the framed status card (`litmuse status --card`, also with `--watch`) now says a fire word such as `KINDLING` or `FANNING THE FLAMES` where it said `LIVE`. Stage names, `YOUR TURN`, `DONE` and errors stay. `litmuse config spinner off` brings `LIVE` back. Muse's own window cannot show these words today.
- A LitMuse skill you call by its name, such as `/lit-team` or `/litmuse:lit-team`, now lights the LIT banner and the card with that name. Before, only `/lit`, `/start-work`, `/review-plan` and the `lit now` names did. A plain `/rules` stays Muse's own command.
- With `lit` at the end, a skill you name in the prompt (`/lit-team split the migration lit`) now runs. Before, Muse got the instructions of lit-loop.
- When a plan has open rows marked `BLOCKED:` or `IMPOSSIBLE:`, the framed status card now says how many beside the plan's count (`3/22 · 18 blocked`). A card with too little room leaves that out first.
- The hook code changed, so Muse asks you to approve LitMuse's hooks again after the update.

## 1.1.23 — 2026-12-30

- A session you go on with in another folder (`muse resume <id>` typed there) now finds the handoff note it left in the first folder, shows it to the agent once, and is not asked for a second handoff. Before, the note was missed, the request came again, and a note another session had left in the new folder could be read as its own. The first folder and its note stay as they are.
- The hook code changed, so Muse asks you to approve LitMuse's hooks again after the update.

## 1.1.22 — 2026-12-28

- `lit now` now finds the question the assistant closed with, also in bold or italics (`**Shall I push it?**`), shows it, and says that session waits for you. Before, it only looked at your own last message: your question counted as one you had to answer, and the assistant's was missed. The skill check and the planning check at the end of a turn let such a question pass too. The code of the Stop hook changed, so Muse asks you to approve it again.

## 1.1.21 — 2026-12-28

- `lit now` in a new session no longer names a question from days ago as the one thing to do. After a day without an answer it moves to the "next waiting" line with its age, and its session no longer counts as another one at work. A paused workflow still waits however old it is.

## 1.1.20 — 2026-12-27

- On Windows, when a step you approved or the check that ends a run takes too long, everything it started now stops with it, also behind `npm test` or a `bash` script. Before, some of it could go on in the background. The hook code changed, so Muse asks you to approve LitMuse's hooks again after the update.
- Searching the task wiki no longer fails, very rarely, with "unsafe link count" when another session saves a note at that same moment.

## 1.1.19 — 2026-12-27

- On Windows, a run without questions now reads a script the run wrote also when `PATH` or `hash` leads to it by name, when it carries a known program's name (`bin/node`), and when it is called by its whole path, `C:/…` or Git Bash's `/c/…`. Before, a push or publish inside such a script could pass there.
- A run without questions no longer refuses harmless commands such as `own/make all` as "outside the project" when the project's folder name holds a space, `~` or letters outside A-Z, such as `my app` or `한글`.
- A run without questions now also reads a script the run wrote when its name is one that every JavaScript object has, such as `constructor` or `toString`. Before, a push or publish inside `own/constructor` could pass. A `lit plan` turn no longer takes a program with such a name for one that only reads.
- A run without questions now also reads a script the run wrote when a `cd` before it does not last, such as `(cd src); own/ship`, and when the same command gives it a new path with `ln`, or by copying or moving its folder. Before, a push or publish inside it could pass.
- On Windows, the check that ends a run now works when it is `npm test` or another npm, pnpm or yarn script. Before, it could not start there, so a finished run stayed open.
- On Windows, a step you approved with `lit approve` or `lit approve x` now runs, in the `sh` that comes with Git for Windows. Before, it ended with "exit 127" and stayed on the list. Without Git for Windows it still stays there, and the answer says why.
- On Windows with some Node versions (seen on 22.15), `lit team` can lock its state. Before, it could not read its own lock and gave up, because that Node describes one file in two ways.
- The hook code changed, so Muse asks you to approve LitMuse's hooks again after the update.

## 1.1.18 — 2026-12-26

- A plan now says what happens when a new command could overwrite or delete your data, the program's own data file included, and a check tries it. A backup nobody asked for is offered to you and not planned.
- A review rates lost or damaged data at the highest level, also when it was already known. It stays on the list, marked `known`, until the code prevents it or you say to leave it.
- `lit now`, `lit adhd`, `lit 지금`, `lit 현황`, `lit 어디까지`, `lit rewind` and `lit status` are now one word with one answer. In a session that has done work you hear about that session; in a new session you get the card about all your recent sessions.
- Add `detail` or `자세히` to any of them (`lit now detail`) to open the board of all sessions from anywhere. `--here`, `--since` and `--max` give the card from anywhere too.
- `lit recap` is gone, and so are its journey map and `litmuse rewind --recap`. Type `lit now` instead of `lit recap`. `lit recap <something>` is now an ordinary `lit` task, and so is any of the status words with a task after it, such as `lit adhd fix the login bug`.
- The security mode of autoresearch no longer counts a risk as handled because the agent accepted it. Only you can accept a risk; until then it stays open in the number and on the list.
- When the computer's clock is set back during a run, the guard no longer takes a script the run has just written for an old one: from then on it reads every script the run starts. Before, a `git push` inside such a script could pass.
- The restore point a run takes at its start stays when older ones carry a later time, from a clock that ran ahead and was put right. Before, with five such older ones, the new one was deleted at once and the run still said it had one.
- A run without questions no longer refuses a command only because one of its steps lists or reads something outside the project (`npm test; ls ..`). It still refuses when another step could use the names from that list, and secret files stay closed.
- A run without questions refuses to read outside the project after a command points `PATH` at a folder the run can fill (`PATH=$PWD/bin:$PATH ls ~/notes`), since `ls` may then be the run's own program. Folders of the system, of tool installers and `node_modules/.bin` stay fine.
- In a run without questions, a script the run wrote is read before it runs when `PATH` or `hash` leads to it by name (`PATH=$PWD/bin:$PATH ship`), as it is when called by its path. A push or publish inside it stops the command.
- A script the run wrote is also read when it carries the name of a known program and is called by its path (`bin/npm test`, `bin/git status`). It used to be taken for the real program.
- A run without questions no longer stops `export PATH="/opt/homebrew/bin:$PATH"; npm test`. Setting PATH to program folders writes to none of them.
- An inline script (`python3 -c`, or a script typed after `<<`) can no longer write outside the project through a path kept in a variable, such as `p='/other/a.md'; open(p, 'w')`.
- `node $PWD/x.mjs` is read like `node ./x.mjs`: it runs when the script is harmless and stops when the script pushes or publishes.
- The hook code and the agent texts changed, so Muse asks you to approve LitMuse's hooks and agents again after the update.

## 1.1.17 — 2026-12-25

- `lit now` tells you where this session stands and what you do next, in a short answer in your language. `lit 지금`, `lit 현황` and `/lit-now` do the same. In a new session it shows the card of `lit adhd`, about all your recent sessions.
- You can also just ask: a message that is only a question such as `what should I do now?`, `ETA?`, `현재 상황은?` or `내가 뭐하면 돼?` gets the same answer without `lit`. A question about something else, or one with a task in it, is left alone.
- Asking changes nothing. A run goes on in the same turn, and a question that waits for your `yes` still takes it afterwards.
- `lit adhd` and `lit recap` work as before.
- The hook code changed, so Muse asks you to approve LitMuse's hooks again after the update.

## 1.1.16 — 2026-12-25

- A run without questions is stopped less often by mistake. Writing or editing text that mentions `git push` is no push, a name set to a plain value is read as that value, and a Node or Python script the run wrote is judged by the programs it starts. What was refused for a reason stays refused, and several ways around the guard that used to work are now refused too.
- A project over 500 MB or 50,000 files now gets a restore point: it leaves out the largest folders. The run names them at the start and in the report, because changes in there cannot be undone, and it refuses to delete them whole.
- `litmuse restore` deletes nothing. What it replaces or removes is moved to `.litmuse/restored-over/` and named. It writes only the files that differ, byte for byte, and `--exact` leaves files older than the restore point alone.
- In an asking run, a shown list of only `git push` and `git tag` steps still counts after 30 minutes when nothing they send has changed. A step whose file changed after it parked is shown once more and then runs. A held step and a plain `git fetch` or `npm view` no longer keep a finished run open.
- `*.key`, `*.p12`, `*.pfx`, `*.jks` and `*.keystore` files count as secrets in a run.
- The hook code changed, so Muse asks you to approve LitMuse's hooks again after the update.

## 1.1.15 — 2026-12-23

- The skill pack now carries seven 3D scenes skills (`3d-director`, `3d-build`, `3d-lookdev`, `3d-assets`, `3d-web`, `3d-review`, `3d-plant`), 17 skills in all. The question at the end of `install` names them and still defaults to No. Someone who has the ten and never said no is asked only about the seven. Rendering 3D needs Blender, which the pack does not install.
- `install --agent` and the install prompts tell an agent to ask its user about the skill pack. No answer means No, and only an explicit yes installs it, after LitMuse itself is installed.
- `extensions install` gets the newest shelf first when the copy on this computer lacks a skill you asked for. Before, an old copy could stop the install.

## 1.1.14 — 2026-12-23

- `install` stops when the copy that runs is older than the installed LitMuse, says so and changes nothing. Before, `npx` could pick an old global copy and put it over a newer install. `--allow-downgrade` installs the older one on purpose.

## 1.1.13 — 2026-12-23

- Evidence, questions and steering added to one goal record at the same moment are all kept. Before, a later save could write over an earlier one that had already said it worked.
- Notes saved by several sessions or lanes at the same moment all succeed. The first notes of a project could be refused before, and a waiting save could stop with an error.

## 1.1.12 — 2026-12-22

- A parked step is no longer lost when many lanes park at the same moment on a busy machine. When a step cannot be stored, the refusal says so and asks for the same call again.
- A step you approve with `lit approve x` runs once at most: it leaves the list before it runs, and nothing runs while the run record is busy or cannot be written. A call parked again while the same step runs is listed once. An answer that could not be saved says so.
- `lit cancel` says so when the run could not be closed, instead of reporting a run that is still active as cancelled.
- The hook code changed, so Muse asks you to approve LitMuse's hooks again after the update.

## 1.1.11 — 2026-12-22

- A parked step that timed out on an earlier answer is held with that reason instead of running again, and the steps after it still run.
- A finished run whose `## Done when` check timed out at the stop says so once. At the next stop in the same state the run closes and asks you to run the check yourself, so it no longer stays open.
- The start-work hook code changed, so Muse asks you to approve LitMuse's hooks again after the update.

## 1.1.10 — 2026-12-21

- Round ends are the only look, and nobody has to choose them. `install` and `update` add the icon font (`SymbolsNerdFontMono-Regular.ttf` and its licence) with no question and no flag on macOS and Linux when no icon font is here; Windows is unchanged. A download that fails prints one `ICON_FONT:` line and the install still ends with exit code 0.
- A session start in an install with no icon font starts the font install in the background, at most once a day, with a 60 second limit and a record in `font-attempt.json`. It never waits for it.
- `--glyphs square` and `--glyphs round`, the saved choice and `config glyphs` are gone. `--glyphs auto` and `--round` are still accepted and say nothing; a choice saved by an older install is read as auto. `LITMUSE_GLYPHS=square` stays as the one escape for a terminal that shows boxes.
- Gauges have no brackets: progress reads `▉▉▉░░ 3/5` and an unknown total `… 3 steps`. Where the ends are not drawn, the card shows the same cells with no ends.
- `ROUND_ENDS:` has no `shown` state and its fixes name no flag. The install guide, both README prompts, `--help` and the docs follow.
- The hooks changed (a new file under `plugin/hooks/lib/`), so Muse asks you to approve every LitMuse hook again after the next install.

## 1.1.9 — 2026-12-20

- A route word counts only as a word of its own. A file name or path after `lit` (`lit continue …/2026-12-19-recap-readme/RESUME.md`, `lit fix docs/review-notes.md`, `lit review.md`) and a joined name (`lit-recap.md`, `recap-oc2닫아줘`) no longer pick a route; `lit recap`, `lit-recap`, `litrecap`, `lit adhd recap` and a closing full stop still do.
- `lit adhd recap en`, `english`, `ko`, `korean`, `영어로` and `한국어로` pick the language of the map and are never read as a session id; a real session id still opens its session, alone or with a language word.
- `goal propose --loop --check` (`goal-propose.mjs --loop`) runs nothing before your yes, like the plan form: the check is not run to prove it fails, the question never says it was run, and a run whose work is already finished asks no goal question. The loop skill, its reference and the activation text say so.
- The card no longer shows a stopped session as running: after Stop, the thread row reads `idle`; a finished start-work run clears its route and its row reads `done` on the plain card, the framed card and the record.
- The lit-loop card can now reach REVIEW and RECORD: the loop skill names `skills/lit-loop/scripts/stage.mjs`, which the model runs when a review starts and when the criterion is recorded.
- `doctor` and `status` no longer offer an older release as an update when this command or the installed plugin is newer than what npm has.
- A full stop, an ellipsis or Korean text right after a dot is punctuation again: `lit... fix this`, `lit-loop... fix this`, `lit-recap...`, `lit.고쳐줘`, `lit review.고쳐줘` and `lit plan.그리고 고쳐줘` keep their route; a dot joins a name only before an ASCII letter, digit, `_` or `-`.
- A language word after `recap` picks English only when nothing but language words and at most one id follow it; `lit recap english homework session` stays Korean.
- A run that is still working no longer reads `idle` after a Stop that sends it on, and a session that stopped after `WAITING-ON-USER` or on a second turn within 30 seconds no longer reads `running`.
- The stage script leaves a start-work run's frame alone, and after RECORD a new test starts the next criterion at RED.
- A start that names a plan that does not exist starts nothing (with or without a run) and leaves your run as it was; starting another plan in the same session says whether the earlier run was finished or replaced (a failed check, open rows or an unreadable plan mean replaced), and that its `Done when` check was not run now.
- The hooks changed, so Muse asks you to approve every LitMuse hook again (all ten digests changed).

## 1.1.8 — 2026-12-20

- `lit crucible` can now read a plan that exists. A plan nobody has started gets a premortem: the likeliest reasons it fails, each tied to a plan row, the rows where the run needs you, and the signs to stop on. A run under way, or a plan with ticked rows, gets a mid-run verdict of `CONTINUE`, `FIX` or `STOP`, decided by a fresh read-only helper. With no plan it writes the planning packet as it always did; with several open plans it asks which, and `lit crucible plans/<name>.md` picks one.
- When a start-work row does not move, the second nudge for it suggests that check, once per row. `lit-plan` brings it up after a plan of eight or more rows, or one with a push, publish, migration or delete step. The hooks changed, so Muse asks you to approve every LitMuse hook again.
- The install dial now recommends 40% for the automatic handoff, down from 80%. The feature stays off until you choose, Enter on an untouched dial changes nothing, and a saved percent still wins.

## 1.1.7 — 2026-12-20

- The ultra-brainstorm launch question reads the whole reply: it launches only on a bare count or an offered option's label (`100`, `40 agents`, `300명 (Recommended)`). A reply that opens with a refusal stops the skill even when it names a number (`No, not 100 agents`), and a number inside a sentence (`100 is too many`) asks again.
- Proposing a plan goal runs nothing from the project: no test, script or version command. An open row keeps the goal false, a plan with no open row gets no goal (`No goal set: <plan> has no open row`), and the check first runs after your answer. The ten hook digests changed again, so Muse asks you to approve every LitMuse hook again.

## 1.1.6 — 2026-12-20

- The installer asks at what percent of context LIT should write a handoff note, with a dial: ←/→ move 5 points, ↑/↓ move 1, a typed number sets it, `o` turns it off and Enter keeps what is set. The answer is a default for every project, saved as `autoHandoffDefault` in LitMuse's `config.json`; a project's own `lit-handoff auto on <percent>` still wins, and so does a typed `lit-handoff auto off`. Without a card the installer asks one plain question. `install --auto-handoff <1-99|off>` (and `update`) sets it without a question; `--yes`, `--dry-run`, `--json`, CI and a run with no terminal never ask and never change it. `litmuse config autoHandoffDefault <percent|off>` changes it later, and `lit-handoff auto status`, `litmuse doctor`, the status card and the Stop hook all read the same value.
- The ten hook digests changed, so Muse asks you to approve every LitMuse hook again (`muse plugins approve litmuse:hook:<id>`): session-start, user-prompt-submit, pre-tool-use, post-tool-use, post-tool-use-failure, stop, subagent-start, subagent-stop, session-end and pre-compact.
- The demo film in the README is new, in English and Korean: one real request from the first word to the finished card.

## 1.1.5 — 2026-12-19

- `lit adhd recap`: a plan marked `Status: dropped` no longer lends its north star to the map, a finished `lit goal` is no longer listed as an open roadmap row, agents that run in herdr panes are named in "Running now", and the Korean next step uses the right particle after a name.
- The README is a short walk through install, the first request, what you can type, what you see, long runs and extensions, in English and Korean. Everything else moved to `docs/reference.md` and `docs/reference_ko-KR.md`, which now open with a list of contents.
- The card and install pictures were drawn again from the current release, and the README shows the `lit adhd recap` map.

## 1.1.4 — 2026-12-19

- `doctor` counts the installed extensions against all ten (it said `10 of 9`), and `extensions check` names a same-name folder once when the project folder and a user folder are the same (run from your home folder), so the count of things to look at is no longer doubled.
- The terminal card `litmuse status --card` shows the version on its LIT pill (`🔥 LIT v1.1.4`); when the top edge is too short for it, the version is dropped first and the pill stays.
- `lit adhd recap` is now a journey map. It draws five sections from records only: the road of finished plans on one route in date order with `k/n` bars, what runs now, what waits on you (unpushed commits of your worktrees, parked start-work steps, sessions that asked something, HANDOFF `Ask` items, a cancelled run), the distance to the north star (bars count only when their measuring plan row is ticked; otherwise `unknown`) with the roadmap total, and one next step in a heavy frame, followed by what could not be read. `--lang ko|en` sets the labels and a plan's `Summary-ko:` line names it in Korean. It draws at 100 columns and degrades to a vertical route down to 60, counts Hangul and emoji-presentation glyphs (`⏳ ✅ ⭐`) as two columns, wears the LIT colours only on a terminal that allows them (truecolor from `COLORTERM`, 256 colours from `TERM`, none with `NO_COLOR` or `TERM=dumb`), and has `--glyphs ascii` (also chosen by a non-UTF-8 locale) and `--format md` for a chat reply. A plan with `Status: dropped` is no longer open work. `lit adhd recap <session>` and `lit adhd detail` keep the per-session cards.
- The hooks are unchanged, so Muse does not ask you to approve them again. The recap command that the activation line names does not yet carry `--format md`; the skill tells the model to add it, and the line itself changes with the next hook release.

## 1.1.3 — 2026-12-19

- Extensions install from one y/N answer. In a terminal, `extensions install`, `update` and `remove` print the plan and then ask `Install now? [y/N]` (`Update now?`, `Remove now?`); Enter is No and a yes does the whole job with no second command. `--yes`, `--dry-run`, `--json`, CI and a run with no terminal never ask. A failed install shows Muse's real error and one next step, and is never reported installed.
- At the end of `install` and `update` in a terminal, LitMuse offers the extensions that need nothing moved aside with one y/N instead of the command list. A No is remembered in LitMuse's own data folder, so the next update does not ask. The product's own `--yes` is not consent: it, and a run with no terminal, print one line.
- The ten moved-skill stubs tell the model to ask one y/N in your language, run `extensions install <id> --yes` itself on a yes, and carry on with the installed skill in the same session (or say a new session is needed). A No is not asked again that session, nothing is installed on an unclear answer, and a same-name skill of yours is never moved or deleted by the model.
- The hooks are unchanged, so Muse does not ask you to approve them again. The activation line and the first-session notice, which live in hook code, still list the manual lines until a hook release.

## 1.1.2 — 2026-12-18

- A start-work run no longer treats a tracked script as written by the run when git already held its exact text before the run started. A worktree checked out during a run no longer blocks its own scripts.
- A `BLOCKED:` note after a finished sentence, or after `- `, under a plan row now marks the row.
- The ten hook digests changed, so Muse asks you to approve the LitMuse hooks again (`muse plugins approve litmuse:hook:<id>`).

## 1.1.1 — 2026-12-17

- The ctx readout on the LitMuse card now follows `lit-handoff auto on <N>`: the percent and its gauge turn yellow from N-10 and red from N, so you see the handoff coming. With auto handoff off, the colours are the same as before.
- On a narrow card the ctx readout stays; the handoff badge has its own row and never pushes ctx out.

## 1.1.0 — 2026-12-16

This release moves LitMuse from 0.1.30 to 1.1.0, in step with the other LitFamily products. A start-work run now goes to its end without asking you, `lit` hands the model the key steps of the skills it plans, and a prompt without `lit` is left quiet. Every LitMuse hook changed, so Muse asks you to approve the ten hooks again (`npx @litfamily/litmuse@latest install` offers it, or run `muse plugins approve litmuse:hook:<id>`); an update also re-arms the agent approvals.

### A run that asks nothing, and a way back

- A start-work run you start with `yes`, `go` or `lit start plans/<name>.md` now asks nothing and goes on to the end. When it starts, LitMuse saves a restore point, then runs every local step. It refuses only a push, tag, publish, version bump or release, a Muse host setting, a LitMuse install, a git command that destroys history, a commit outside the run charter, a secret or settings file, a write inside `.git`, LitMuse's own state or outside the project (a folder you granted and the system temp folders stay open), a download piped into a shell, `sudo`, a working child agent the guard cannot follow, and a tool it cannot check. A refused step is never parked. The run lists it in one end report and carries on, and you can run any of them yourself.
- The restore point is a copy of the project's files in `.litmuse/snapshots.git`, a private store that leaves your own git alone. The end report names the run id; `npx @litfamily/litmuse@latest restore <run id>` in the project folder puts the files back, and `--exact` also removes files made since. The last five runs are kept. Left out are `.git`, `.litmuse`, `node_modules`, `.env*`, `*.pem`, `*.key`, `id_*`, files over 5 MB and folders with their own `.git`. A project over 500 MB or 50,000 files gets no restore point, and that run asks as before. A restore cannot take back a step that already left your machine.
- `npx @litfamily/litmuse config autonomy ask` brings back the asking run for the next start-work run (`zero-touch` is the default). The asking run parks a step it cannot check with its folder, ends with one `WAITING-ON-USER:` list, and you answer with `lit approve`, `lit approve x`, `lit deny`, `lit clear`, `lit skip-row [N]`, `lit pause` or `lit resume`. `lit clear` empties the list and refuses nothing. `lit lane-finalize <lane>` closes a helper whose record went stale, so the run can finish.
- A command that prints a stored credential or the whole environment (`printenv`, a bare `env`, `export -p`, `gh auth token`, `git credential fill`, `cat .git/config`, also inside `bash -c`) is refused in both modes and never parked, so `lit approve x` cannot replay it. Code handed to a program as an argument (`awk` with `system()`, `sed` with `e`, `perl -e`, `git -c alias.x=!…`) and a program name built by shell expansion are judged as the code they are.
- In a run without questions, `git merge`, `cherry-pick`, `revert`, `rebase`, `am` and `pull` need the run charter for the current branch, as `commit` does, also inside `bash -c`. A commit after a branch change in the same command is judged on the branch it leads to.
- While another session of the project runs start-work, this one may read and watch and may not change anything. It is told to type `lit cancel` in the other session or wait 15 quiet minutes.
- A finished run closes when its Done-when check is `bash scripts/<name>.sh` or `python3 -m unittest`, or any other check the approval question accepts. A check LitMuse cannot run is handed to the model once, and the run then closes and says that it did not run it.
- `go` answers the plan approval question as `yes` does, from the same record. Its window grew from 30 minutes to two hours, and it also works after an interview answer, a compaction or a planning script run in a nested checkout. A refused start keeps the question, and `go` with nothing waiting names the plan to type.
- `lit approve` shows the list newest first and runs it in parked order. It runs nothing when a step was parked after the list you saw, and drops a step whose named file changed since parking. `lit cancel` finds the run from a nested folder, clears the list, lifts the guard, drops a goal that `yes` armed but had not yet set, and says in one line what it closed. Typing only a pause ("stop here", "잠깐 멈춰") lets a turn end past the skill check and the finished-goal check.
- The start-work guard reads a Bash call by its meaning. During a run, quoted dollar text, reader globs, flat reader loops, a `cd` joined by `&&`, and new-path `touch`, `mkdir`, `cp` and `mv` inside the run's folders go through and are logged. `npm --prefix <folder>` with one folder holding a `package.json` inside the workspace is judged as that folder's own npm call. `pmset -g` and a timed `caffeinate -t N` run. The park message and the start-work skill say to write a script and run it with `node`, and do not ask you to type a step the run can do.

### Skills and helpers

- A prompt that starts or ends with `lit` plans the skills that fit and sends the key steps of seven of them with the plan: debugging, refactor, review-work, litresearch, structural-search, lit-humanizer and lit-crucible. The model writes one line such as `Skills: litresearch use` before its first file change, repeats it in its closing reply, and the end-of-turn check asks for a skill once when it was neither loaded nor skipped. A plain `lit <task>` runs lit-loop with every skill the task fits, up to eight beside the route; `lit +debug` adds debugging, and `lit refactor` is its own route.
- Helpers come in by the shape of the task. A whole-repository read starts one read-only explorer. Work across named packages gets one helper per package, in its own worktree when it writes. A risky change (data, security, login or token code, releases) gets one fresh reviewer, which is told to stop after about five minutes. For dozens of similar items the model asks you once first. A small fix stays a single pass. `litmuse why "<prompt>"` shows the route and skill plan a prompt takes and writes nothing.
- A prompt without `lit` stays quiet. Nothing starts, and the only thing it can get is one suggestion for an extension you installed; with no fitting rule nothing is added. Core skills are offered only after `lit`, and the prose check speaks only once you have typed `lit` in the session.
- A read-only request (explain, describe, review, audit, research, what, why, `설명해줘`, `분석해줘`) gets no goal question, and a `yes` to some other question sets no goal. A `lit` run no longer writes a check script only to have a goal; when a check cannot become a goal, the refusal names commands that can and says to go on.
- Code tasks that say token, table, input, page size or component no longer plan the interface skill, and the word "architecture" no longer plans `lit-crucible`. A code task is offered `lit-docx` only when it names a Word file. A clause about what you will do yourself no longer fires the review-work suggestion. `lit` before a Korean "applied" modifier (`lit 바른게`) is talk about the product and starts nothing. An interface request gets a mode (build, polish, audit or harden), and an audit refuses edits until you ask for a fix. `lit workflow <task>` proposes a helper run and starts none until you type `yes`.
- `lit-plan` writes its draft with `scripts/scaffold-plan.mjs`, a plan can carry `Orchestration:` rows, and `review-plan` checks them. `litgoal` gains a list of unknowns, steering entries and stale-evidence checks, `create-goals` and `steer`, and `lit-init` writes the LitFamily block into a repo's AGENTS.md. The old command names `init-deep` and `korean-ai-slop-remover` open `lit-init` and `lit-humanizer`.

### Handoff and long sessions

- After a compaction, an active start-work run or lit-loop goal is told once to read `.litmuse/handoff/latest.md` and continue the current row. The note names the run's own plan and its first workable row, and a `HANDOFF.md` changed in the last 24 hours. A handoff written with `lit-handoff` stays under the automatic snapshot for 24 hours. A compaction inside a helper writes `child-<session>.md` and leaves the main note alone.
- `lit-handoff auto on <percent>` asks for a handoff when Muse's own context estimate, read from its session log, first reaches the percent (`off` and `status` too). No hook can start a compaction or a turn in Muse, so the note ends with a reminder to type `/compact`, and a compaction while the session is idle resumes at your next message. A model call that failed on the context limit raises one notice to reread the handoff, plan and ledger.
- `lit check-back` reports saved state in a read-only turn; a timer for it is made only after `lit check-back schedule`. A session file idle for 7 days moves to `archive/sessions/` on session start.

### Commands and settings

- `npx @litfamily/litmuse config` lists every setting with its value and choices, and `config <key> <value>` changes one (a wrong key or value exits 64 and changes nothing). The keys are `autonomy`, `agentFile`, `receiptGate`, `verifyNudge`, `parkPing`, `notify`, `glyphs`, `motion`, `look`, `accent`, `appearance`, `band`, `style`, `mark`, `club`, `permissionMode` and `autoHandoff`. A bad value used to exit 2.
- New commands: `restore`, `why`, `prune` (and `lit prune`), `sessions`, `evidence`, `invite` (and `lit invite @id`), `agent-file project`, `public-read <https url>`, `workflow-check`, `workflow-stage`, `path`, `run -- <muse args>` and `extensions prune-versions`. `--dry-run=true`, `=1` and `=yes` are dry runs and any other value exits 64 before anything is written. `install --permission-mode safe|balanced|yolo` saves your pick and prints the Muse flag; LitMuse never writes a Muse permission setting.
- Two turn-end checks are available. `receiptGate` (shadow by default) notes a code edit that no passing check followed and, in `enforce`, holds the turn twice at most. `verifyNudge` does the same for any turn once per edit. A turn that edits a file the browser renders is held until a browser probe passes or the reply says `Interface limitation: <why>`.
- The doctor now says that automatic update is off and why, `path` prints the plugin folder, and an offline read of the package prints one `OFFICIAL_BUILD` line. `npm install -g @litfamily/litmuse` only prints the setup line.

### The status card

- The card shows the model and effort, the window size, the last prompt, `turn +<tokens> · cache <n>%` along its bottom edge, `handoff@60%` while automatic handoff is on, `<n> parked`, `paused · waiting on you` and `paused · approval needed`. A helper silent for 10 minutes turns amber with `quiet for 12m` and `wake it?`. `config accent`, `appearance`, `band`, `motion` and `look` set its look; `config notify finish` sends one terminal notice when LIT work finishes, and `parkPing` sends one per parked step. `litmuse invite @id` gives it a gold club look. Muse stores no 5-hour or weekly limit, so the card shows none.
- The status pill takes the Tokyo Night gradient with tone-on-tone letters; cards carry no version and skill chips no bolt; the installer palette moves to Tokyo Night. Colour stays off with `NO_COLOR`, `TERM=dumb` and a locale that is not UTF-8.

### Fixes

- A reviewer without a time limit could keep trying every key until its command timed out and give no verdict; it now gets one. The end-of-turn skill check no longer asks for a skill that the first-write reminder already named.
- A `yes` typed after a reply that did not show the plan approval question no longer starts the plan. A plan you started with `yes`, `go` or `lit start plans/<slug>.md` counts as approved when you come back to it, whatever its Status header says. The approval question gives the Done-when check 90 s, the same as the check that closes the run.
- The debugging recipe and the Go timing recipe no longer run `git checkout <file>` or `git stash` on your uncommitted edits, debugging cleanup deletes only what its journal lists, and the writing note after an edit tells the model to leave your own text alone.
- A long loop goal ends on its last whole sentence and does not cut a word in half, and a pasted minified line no longer slows the code-task check. The always-on text keeps its clauses, and one lost clause is restored: the go hint again offers `lit adhd` for a fresh brief.
- Stale text corrected in the README, the reference and the doctor: where route state is kept, what happens to a refused step in a run without questions, when a goal is created, the goal check on finished work, the number of commands, how many companion skills a plan may name, and what a planning turn ends on.

## 0.1.30 — 2026-12-13

- `lit-xlsx` (Excel workbooks with live formulas) is now a LitFamily extension in the new `sheets` family of wjgoarxiv-skills, wired like `lit-docx`: a same-name stub that hands over to the installed copy or gives the one-skill install line, a `lit` route, the `lit +xlsx` and `lit +excel` aliases and a catalog entry. LitMuse now lists 43 skills and ten extensions. Its hook code changed, so Muse asks you to approve the ten hooks again.

## 0.1.29 — 2026-12-04

- `npm run qa:host`: the follow-up after a park-only turn now also sees a `git -C <dir> push` (and `-c <name=value>` before it) as a push already parked, so it stops there.
- Tests pin that a chain with a `cd` part before an exit-code label keeps parking as tier X, and that the same chain without the `cd` stays tier B. No hook changed, so Muse asks for no new approval.

## 0.1.28 — 2026-12-04

- Every LitMuse hook changed, so Muse asks you to approve the ten hooks again.
- During a start-work run, the plugin's own `goal-propose.mjs` now runs on one plain `plans/<name>.md` path instead of parking. `--loop`, any flag, a second word or another path still parks. Because goal-propose runs the plan's `## Done when` check once, the call runs only when the plan is a plain file inside the project (no link on its path) whose check would itself run without parking; a plan with a check such as `node ../x.mjs` or `npm run deploy` keeps parking.
- During a run, a chain of reads (`git status`, `git branch`, `git rev-parse`, `git remote get-url`, plain `echo` labels) that contains one `git ls-remote [--heads|--tags|--refs|-q|--exit-code] <remote name>` now parks as tier B, not as an outward tier X step. The park reply tells the model to go on with the next step of the row (for example the push), a finished run is no longer held open by it, and `lit approve` replays exactly that chain. A URL, `ext::`, `--upload-pack`, `-c`, two operands, or any other step in the chain keeps today's verdict, and `git push` stays tier X.
- During a run, a chain of reads may also end each read part with the exit-code label models like to add, exactly `; echo "<label>:$?"` (a literal word label, `$?` the only `$`, nothing after the closing quote). It is read like the `&&` chain: reads run, and a `git ls-remote` part parks it as tier B with the same go-on reply. Any other `;` or `$`, a label after a label, `echo -e`, a redirect or pipe after the label, a part that is not a read, and a push with the label stay as they were. The start brief and the park reply now also say: run the row's own command; do not wrap it in extra check chains.
- The plan-start-park scenario of `npm run qa:host` seeds a local bare origin and one committed change ahead of it, and its first request asks to check that change and push current HEAD (no new edit, no commit). On `--route tui`, after the start turn ends with parked steps and no push, the script types `continue` in the same session while the turn budget lasts; the verdict is unchanged.

## 0.1.27 — 2026-12-03

- Every LitMuse hook changed, so Muse asks you to approve the ten hooks again (`litmuse install` offers it, or `muse plugins approve litmuse:hook:<id>`).
- During a start-work run, a row that needs a push, tag, publish or version bump is now called, not written off. The guard parks the call with its command and folder, the end-of-run list shows it, and the run goes on. `BLOCKED:` is kept for a row no call can finish. The skill text and the hook messages now say the same thing.
- The plugin's own helper scripts that the skills tell the model to run (`next-row`, `ledger-append`, `check-plan`, `check-goal`, `check-lanes`) now run during a start-work run instead of parking as a script outside the workspace. A helper runs only in a folder the run may write, and only as the first word after `node`. Any other script outside the workspace still parks. During a run, `node` with `--eval=`, `--print=`, `-pe`, `--require`, `-r`, `--import`, `--loader` or `--experimental-loader` before the script is now held, in both the `--flag value` and the `--flag=value` form. An interpreter (`node`, `python3`, `perl`, `ruby`, `php`, `tsx`) with no script word, which reads its code from a pipe, `<` or `-`, is held, except the version, help and `node --test` forms.
- `yes`, `lit start plans/<name>.md` and a bare `lit start` typed from a sub folder of the project now find the plan at the project root. Before, `yes` answered "was not found".
- A suggestion note that fires leaves one record in the session's stage file (`suggested.rules` and `suggested.at`), so a test or a QA script can read that it fired. A catalog line, a `lit` prompt and a slash command leave none.
- The start-work guard now lets `subagent_send_message` and `report_progress` through. `monitor` is checked as a shell step when it carries exactly one command key, and passes when it only names a job (`id`, `job`, `job_id`, `task_id`, `timeout`, `timeout_ms`); two command keys or any other key park it, and `work_stop` still parks.
- A lit-loop with a test command now does its work first. The goal question comes at the end of that turn's work, not instead of it, so a one-shot run still edits the file.
- `litmuse doctor` now says in its closing line that Muse does not run the hooks and agents that still wait for approval, and that an update asks again for every hook whose code changed. The README says the same for hooks, not only agents.
- Every install and doctor line the installer, the doctor and the README print now reads `npx @litfamily/litmuse@latest install` or `@latest doctor`, so a copy of an older LitMuse kept in npx's cache cannot write the older rules block back. `litmuse install` starts with `update: <version> available (…@latest install)` when npm has a newer one, and the doctor row for a rules block written by a newer LitMuse says the running command is the older one.
- `litmuse extensions` now reads the `$CODEX_HOME/skills/...` paths Muse prints (`CODEX_HOME`, else `~/.codex`), so a same-name skill in the Codex folder is no longer looked for under the project. Any other `$NAME` placeholder is no longer taken for a folder under the project; `check` names the path it could not read.
- A step the guard parks is now filed under the row the run is working on (the row the last `next-row.mjs` call printed, while it is still open), not always the first open row. A row ticked while a step is still parked under it is sent back to be unticked, and `lit skip-row N` can skip such a row.
- A parked step now says its number, and a `BLOCKED: step #N: <reason>` line under a row files step #N under that row, wherever the guard first filed it. The wrap-up list, the nudge for a ticked row, the "remove BLOCKED" nudge after an answer and `lit skip-row N` all read the step through that line. Before, a `git push` made after the commit but before row 1 was ticked stayed filed under row 1, so the list and `lit skip-row` pointed at the wrong row. Without the line, the stored row still stands.
- A lit-loop with a test command now ends its work by running `goal-propose.mjs --loop`, which runs the check again. A check that already passes means the work is finished, so no goal question is asked and the question recorded at the start is dropped; before, `yes` could arm a goal for finished work.
- The prompt hook now puts the run's real objective into that `goal-propose.mjs --loop` command, and the model ends its reply with the line the script prints. Before, the model typed the objective itself, so the question you saw could differ from the goal your `yes` armed.
- `litmuse status --card --watch` now waits about four times as long as a slow read took before it reads again, and keeps the project root, the branch folder and sibling project keys for a minute instead of walking to the folder root on every tick. A fast read and what the card shows are unchanged.
- A session opened inside LitMuse's own install folder (the stage folder under `$XDG_DATA_HOME/litmuse`, Muse's plugin cache, or the plugin folder the hooks run from) no longer leaves a `.litmuse/` state folder there. Before, the install saw that extra folder as an edit by hand and refused to update unless `--discard-modified` was given. The hooks now write no ledger, workflow stack, goal record, handoff snapshot or `go` record in those folders. The skill scripts the model runs (`ledger-append`, `lit-team`, `wikify`, `lit-hijack` and the `lit-adhd` rewind collector) now refuse the same folders, so a script run from there stops with a message instead of leaving a `.litmuse/` folder.

## 0.1.26 — 2026-12-01

- Every LitMuse hook changed, so Muse asks you to approve the ten hooks again (`litmuse install` offers it, or `muse plugins approve litmuse:hook:<id>`).
- The one-shot record behind `go` is now claimed by one hook only. Before, two hooks running at the same moment could both take it.
- The prose check now judges a file by its path inside the project. Before, a project kept under a folder named `plans`, `evidence` or a dot folder had every file skipped.
- A `.git` that sits inside an internal folder such as `plans` no longer makes that folder the project. A name that is not absolute (text from stdin, `-` or a relative file) is judged as written, not against the folder the check runs in.

## 0.1.25 — 2026-12-01

- No hook changed, so Muse does not ask you to approve the hooks again after this update.
- The framed status card now also draws in a terminal with 256 colours, not only in a truecolor one. It is the same card in the nearest palette colours, under the same rule as before: a dark background and at least 64 columns.
- macOS Terminal.app (256 colours, light by default, no hint about its background) keeps the plain card. If your Terminal.app profile is dark, set `COLORFGBG=15;0` or `LITMUSE_CARD=framed` to get the framed card. `LITMUSE_CARD=plain` turns the frame off in any terminal.
- No row of the card is wider than your terminal any more. A row that has to be cut ends in `…`.
- `litmuse status` prints one new line, `card: framed` or `card: plain, <the reason>`, so a plain card never has to be guessed at.
- The README shows real LitMuse output: the install question, the LIT card, the end-of-run list and the lit-adhd verdict. The route words listed in the Quick start are now `lit adhd` and `lit humanize`.
- For maintainers, not packed: `npm run qa:host` runs the seven `lit` scenarios and the status card against a signed-in Muse. `--dry` is free and does not start Muse.

## 0.1.24 — 2026-11-30

- Every LitMuse hook changed, so Muse asks you to approve the ten hooks again (`litmuse install` offers it, or `muse plugins approve litmuse:hook:<id>`).
- A plan with a `## Done when` check and no `goal: native` line now asks `Approve plan and start work? (yes / yes goal / no)`. `yes` starts the work as before; `yes goal` also sets Muse's goal for that check.
- A start-work run is found from a sub folder or a nested checkout of its project, so the guard, the inbox and the closing line follow it there. A linked worktree is still a project of its own.
- A run charter can name a repository outside the project when a writable `Scope roots:` line covers it: `git -C <repo> add <files>` and `git -C <repo> commit` on the chartered branch then run. A `-F` message file must sit in that repository, the project or the temp folder.
- A commit reached by `cd <repo> && git commit` follows the same rule as `git -C <repo> commit`: an outside repository that only a read-only Scope root covers parks, also when a link inside the project leads there.
- During a run, plain reads run: a `gh api` GET, `gh pr list`, `gh pr view`, `gh run view`, `ps`, `muse plugins validate` and `git -C <dir>` reads in a granted folder. A git read outside every grant is refused with a hint to add a `Scope roots:` line. `npm run scan:*` runs as a check, and `npm run sync:*` parks as a local step.
- Those `gh` reads stay on github.com: `--hostname`, a `-R`/`--repo` value of the form `HOST/OWNER/REPO` and a URL on another host park as outward steps.
- A held step keeps a run open only when one of its commands goes outward (a push, a publish, a network tool), so a held search for the word `check:version` lets the run close.
- A held step behind a wrapper or shell keyword (`nohup`, `time`, `timeout`, `if`, `for` and the like), inside `( )` or `{ }` (also `(git push)`), after `!`, after a flag of `sudo`, `env` or `command` (`sudo -u root npm publish`), typed into a running shell, or a `find` with `-delete` or `-exec` counts as outward and keeps the run open. A held step from another tool (cron, an MCP server) does not, so check what such a tool did before you answer.
- The parked list keeps held steps apart from the steps an answer can run and drops a step once the same command ran in an allowed form. The inbox numbers the newest eight steps of each tier, outward ones first.
- Every start-work refusal opens with "Not a crash: LitMuse's start-work guard stopped this call on purpose." The inbox shows a folder only when it differs from the project root, counts held steps on one line and puts each answer on its own line. The closing line is one sentence; more than three set-aside steps are counted and left in the session's ledger.
- Text Muse relays from an agent, a notification or another session is read as data. Only the words you typed pick a route, answer an approval or draw a suggestion.
- A tag in your own words stays part of the request: `lit add a <Notification /> badge` keeps its text. Relayed blocks match in the lower case Muse writes, and only an agent or session message that never closes is cut to the end of the prompt.
- A suggestion for a skill that moved to the extension shelf names the read_skill id of your installed copy when you have one.
- A plain `lit <task>` runs lit-loop with every skill that fits the task in its skill plan (up to eight companions). The Stop hook holds the turn once until each planned skill was loaded or named on a `SKIP <skill>: <reason>` line.
- The context gauge on the card moves at every percent: the cell being filled fades in, and round ends draw eighth blocks.
- The card shows a running shell command with its clock, and `waiting on you` when a run waits on your answer. Secrets in the command (URL credentials, the values of token, key and password flags, `NAME=value` assignments) are masked before it is stored.
- The masking also covers `-u user:password`, query parameters such as `access_token=`, an attached `-H'Authorization: …'`, mysql's `-p<password>` (after `cd … &&` or `sudo` too), a token read from a redirect after a token flag, and token-shaped words (`ghp_…`, `sk-…`, `AKIA…`, long base64 or hex runs other than commit ids). `--author` is no longer masked as if it held `auth`.
- `/lit` prints the LIT banner only when the hook routed the prompt. Without the hooks it says they still wait for approval, names `npx @litfamily/litmuse doctor` and runs the skill anyway.
- `litmuse update` asks the registry first. When a newer LitMuse exists it names that version, prints `npx @litfamily/litmuse@latest update` and exits 1. `--offline` skips the check and says so, and `doctor` names the same line.
- A registry answer that is not a plain version number (`1.2.3` or `1.2.3-beta.1`) counts as no answer: it is neither printed nor cached.
- The inbox's "list was full" count is cleared once parked steps are run or dropped, and a running command on the card keeps no control characters or bidi marks.
- From a sub folder or a nested checkout, the running task and the `waiting on you` mark land on the card of the project the run belongs to.
- Plans say who runs each row: `Orchestration: single lane`, or a dependency matrix and an `## Orchestration` section with seven parts (Executors, Isolation, Concurrency, Hand-back, Watchdog, Courier rows, Guard notes), which `check-plan.mjs --check` checks. Plan review audits it, and `review-plan plans/<slug>.md` (or `lit review plan`, `/review-plan`) opens the read-only plan review.

## 0.1.23 — 2026-11-27

- start-work can now finish a long run with nobody at the keyboard. A step the run guard will not let through (a push, a delete, an install, a file made in a folder the plan grants only for reading) is parked with its command and folder, and the run goes on with the next row. When every row is ticked and the plan's `## Done when` check exits 0, the run closes itself with one line. Otherwise it ends with one inbox that starts with `WAITING-ON-USER:` and lists the parked steps, the waiting rows and the answers: `lit approve` runs the shown local steps, `lit approve x` (typed exactly) also runs pushes, tags, publishes and other outward steps, `lit deny` drops them, `lit skip-row [N]` skips a row, `lit pause` / `lit resume` stop and restart the driving, and `lit cancel` ends the run (a damaged state file too, which still refuses protected reads until then). A row the model cannot do carries `IMPOSSIBLE: <reason>`. Secrets and the real host home are still refused and never parked; a reader's glob in the workspace (`cat .env*`) is expanded and every match checked, and git index paths (`git show :.env`) count as paths.
- A plan line `Run charter: commit on <branch> in <repo>` lets the run commit on that branch after your `yes`. Amend, `--no-verify`, `git add -A`, push and tag stay out of it, and a charter edited after the start grants nothing.
- Muse's native goal is armed only for a plan with a `goal: native` line, and its objective always ends itself on a `WAITING-ON-USER:` reply or after 30 turns. Other plans are driven by the start-work hooks alone.
- A prompt without `lit` now gets a short suggestion when it clearly fits a skill ("plot this csv" names lit-scientific-visualization), always with "none of these", and the model decides. When no rule fires, one compact catalog line is added instead. Slash commands get nothing. Each rule shipped only after it reached recall of at least 0.85 and near-miss false positives of at most 0.10 on a sealed held-out set, scored once with `node scripts/routing-eval.mjs heldout --record`; `npm run eval:routing` now scores only the dev half.
- Muse shows no hook text to the user, so the completion line and the inbox reach you only through the model's reply: the hook asks the model to repeat them exactly. A child lane follows the run guard only when Muse names the child session in its SubagentStart payload. Replays run through `/bin/sh`.
- The run guard reads past harmless-looking readers: a sed script with w, r or e commands, awk with `system` or `>`, `rg --pre`, `sort -o` and `git diff --output` outside the workspace are held or parked, and a tool it cannot read (cron, MCP servers) is held. Replays and the done check run in their own process group, so a timeout also stops background children, and injected messages are capped.
- During a run the guard parks by default. It runs readers, the plan's Done-when check, the repo's own test and check commands and scripts inside the project; a verb it does not know (`dd`, `ln`, `chmod`, `go run`, `awk` and the like) and a shell redirect into the workspace park as X, and a file the shell makes there parks as B. Write files with the file tools. A script inside the project can still do anything its author wrote; the reference says so. Link chains are followed to the end, a loop is refused, and a shell write into the real host home is refused.
- The run record is sealed with an HMAC whose key stays in LitMuse's state folder. A record changed outside the hooks loses its parked steps and grants, and the inbox shows a digest of its list that replay checks.
- Injected messages now fit Muse's 16 KiB hook output limit: each stays within 12 KiB after JSON escaping, and the inbox lists only the parked steps that fit; `lit approve` runs only those, and the rest are counted. A plain prompt in the middle of a run no longer switches the run guard off. During a run only read-only `litmuse/*` child agents start, because Muse does not name the child session to the hooks. An absolute path in a prompt (`/Users/me/data.csv`) is no longer taken for a slash command.
- The run guard also refuses moves and removes that would take the run state with them (`mv .litmuse x`, `rm -rf .`), checks secret names case-insensitively and inside `git show REV:path`, holds `grep -f` with an outside pattern file, and after `lit approve x` runs a BLOCKED row's step it tells the model to clear the BLOCKED line and finish the row.
- The guard reads `sort` and `file` options from an allowlist (clusters and abbreviations included), refuses recursive reads over a folder that holds secrets (`grep -r x ~`), refuses writes into any `.git` folder, and keeps `lit deny` answers when a run record fails its seal.
- During a run the guard fails closed: a call it cannot read or check is denied, and a step over 2000 characters is refused without being stored.
- The UserPromptSubmit and Stop hooks now allow up to 110 s and 100 s, to fit one replay and one done check.
- The hook code changed, so Muse asks you to approve the LitMuse hooks again after the update: run `muse plugins approve litmuse:hook:<id>` for each one doctor lists.

## 0.1.22 — 2026-11-26

- `litmuse install --agent` (or `--agent`) prints an install guide for coding agents. It writes nothing, starts nothing and needs no Muse. `--help`, the first line of an install without a person, and the plan card point to it; the README prompts carry the same steps.
- `install --yes` never waits for an answer, at a terminal too. Approvals stay with you: the commands are printed, and only `--approve` approves without a question.
- An unknown flag, a missing value or a wrong value ends the run with exit code 2 before anything is written.
- `install --round` adds the symbols-only Nerd Font to your own font folder when no icon font is here (macOS, Linux). `--glyphs auto|round|square` saves the ends of pills and gauges; `round` holds over SSH. `LITMUSE_GLYPHS` takes `auto` too and still wins. `uninstall` removes the font files LitMuse added and left unchanged.
- `install`, `update` and `doctor` end with one `ROUND_ENDS:` line (`shown`, `ready`, `check` or `square` with a reason and a fix), and the install says to restart Muse.
- No hook or context file changed, so Muse asks for no new hook approval.

## 0.1.21 — 2026-11-25

- `litmuse status --card` and `--watch` draw a framed card in a dark truecolor terminal of 64 columns or more (it was 90): workflow and state on the top edge, a stage map with the current stage as a pill, the plan or goal with a gauge and the next row, the tool that finished last, aligned rows for threads and child agents, skill chips, and context, git branch, plan file and time on the bottom edge. A part with no record is left out. The version moved from the pill to the bottom edge, and a finished plan shows `DONE ✓` there in place of the `✨` line. `--json`, a pipe, `NO_COLOR`, 256 or fewer colours, a light background and narrower terminals print what they did before.
- The context figure is Muse's own estimate of its last prompt, as a share of the model catalog's window when every listed model has the same one.
- One rule decides round or square ends for the card and the installer: `LITMUSE_GLYPHS` (`round` or `basic`), then the terminal, then, off SSH, whether an icon font is installed. The card no longer shows `[ ]` gauges.
- `litmuse install` centres the mark over its cards, shows the work in one card that folds to a single row, and closes with one card of what was installed and what comes next. The approvals question shows a count; `l` prints every hook and agent before you answer. A failed install names the stage, the reason and the next step. The questions, their order, their defaults and the stored answers are unchanged, and the plain lines of `--yes`, `--dry-run`, a pipe, CI and small windows are too.
- The README cover is a new loop: a terminal in the sunset look with the watched status card, a pixel LITFAMILY wordmark and a striped half-sunk sun, in place of the seven robot panels. The still for reduced motion is its first frame; the packed files are smaller.
- The README demo is a new silent loop of one request with the watched status card in its own pane (plan and goal counts, lanes, `DONE ✓`, the sunset), replacing the old still of three commands; the Korean page has its own copy, kept out of the package. The Muse screen around the card is redrawn.
- At a terminal, `litmuse install`, `update` and `uninstall` draw the plan, the questions, each finished step and the closing summary as cards. A question card names its step, says what Yes does and what No leaves alone, and marks the default: `y` or `n` answers at once, the arrow keys or Tab move, Enter takes the highlight, Esc answers nothing. The questions, their order, their defaults and the stored answers are unchanged, and Ctrl+C still ends with the same message and exit code 1.
- A failed install shows what went wrong in a red card, with the remedy below it as text you can copy. The `muse plugins approve` lines stay one per line too.
- `NO_COLOR` keeps the cards without colour; a locale without UTF-8 draws them in ASCII. `--yes`, `--dry-run`, `TERM=dumb`, `LITMUSE_AGENT_FILE`, a pipe, CI and a window under 40 columns or 12 rows print exactly what they printed before.
- No hook or context file changed, so Muse asks for no new hook approval.
- The test suite runs in a throwaway home; before, a SessionStart test could claim the waiting first-session notice in the real `~/.local/share/litmuse`.

## 0.1.20 — 2026-11-25

- `litmuse status --card` shows a sunset beside the words in a truecolor terminal of 90 columns or more: a half-sunk sun, stars and a sea, drawn only in cells that hold no text. It is dim with no route, amber on `YOUR TURN` and rainbow for `lit-adhd`. The version pill runs orange to pink there, thread branches turn neon and the current stage is filled violet to cyan. Row count, words and widths are unchanged, and a pipe, `--json`, `NO_COLOR`, 256 or fewer colours, a light background (`COLORFGBG`) and narrower terminals print what they did before.
- New: `litmuse status --card --watch` keeps the card open in a neon frame. The scene moves while your Muse session works and holds still when it stops; `LITMUSE_MOTION=off` keeps it still. `q` or Ctrl+C leaves and restores the terminal.
- No hook or context file changed, so Muse asks for no new hook approval.

## 0.1.19 — 2026-11-24

- A lit-team lock folder that has no owner record yet is judged only after it is at least 5 seconds old, whatever stale window the caller passes. Before, a stale window of 0 could move aside a lock another process had just created, and that process then failed with `lock ownership receipt failed`.
- Both READMEs explain the LIT mark (where it appears and what a terminal without colour, a pipe or a narrow window gets), that a request ending with `lit`, `lit-loop` or `litwork` works like one starting with it, and what to do when lit-team stops with `team state lock timed out`. The Korean reference now also describes the lit-loop goal question.

## 0.1.18 — 2026-11-24

- `litmuse install`, `update`, `doctor` and `--help` now print the synthwave LIT mark above their output, and `litmuse status --card` in a truecolor terminal shows a gradient version pill on the stage card. Output to a pipe gets a plain one-line mark instead, and `doctor --json` and `status --card --json` get none.
- A request that ends with `lit` (`로그인 버튼 고쳐줘 lit`, `… 부탁해 lit`) now gets the lit-loop goal question, with the words before `lit` as the objective. A closing `lit-loop` or `litwork` runs that route the same way it does at the start. `lit`, `lit continue` and `lit resume` alone still ask nothing.
- A lit-team state lock left by a crashed process no longer blocks the team forever: a lock with no readable owner record, a takeover claim a crashed contender left behind, and a lock held for more than ten minutes (even when its pid now belongs to another process) are reclaimed. A timeout now names the lock path and its holder.
- The hook code changed, so Muse asks you to approve the LitMuse hooks again after the update.

## 0.1.17 — 2026-11-22

- Both READMEs now open with a plain one-line pitch, a short before-and-after story and a "Two ways to use it" section: the easy way is your usual request with `lit` at the start or the end; the full workflow is a six-step table (explore, clarify, plan, build, review, hand off) with the line to type for each step, followed by the one install line.
- Every goal question now comes with an answer guide under it, so a first-time user sees what to type and what each answer does. The question line itself and the accepted answers are unchanged. `goal-propose.mjs` prints the guide after a blank line, and the prompt hook passes it with the lit-loop question; it is a short Markdown block: a title, the goal, one row per answer (`yes` / `edit` / `no` for a plan with a goal, `yes` / `no` for start only and for a lit-loop) and `Type the word alone.` The model words it in your language and keeps the answer words in English. Muse shows no hook text, so the guide, like the question, depends on the model repeating it.
- The hook code changed, so Muse asks you to approve the LitMuse hooks again after the update.

## 0.1.16 — 2026-11-21

- A lit-loop or litwork run with no plan can now get a Muse goal too, asked once. When the project has a test command (`npm test`, `pytest`, `cargo test` or `go test ./...`) and the prompt names an objective, the prompt hook records one question at the run's first activation and tells the model to end its first reply with `Set goal for this lit-loop: /goal <check> exits 0 and this is done: <objective>? (yes / no)`. Muse shows no hook text, so that is the model's job and cannot be forced. An exact `yes` arms the goal, and the model sets it with `create_goal` the way a plan's goal is set, but starts no start-work; `no`, `edit` or any other prompt drops the question. With no test command the model asks after its failing check through `goal-propose.mjs --loop --check "<check>" <objective>`, which runs the check once and prints `No goal set: <reason>` when it already passes, cannot run or is not an allowlisted test command. A repeat of `lit`, `lit goal`, a plan, and a session that already holds an open goal or a pending question ask nothing.
- The hook code changed, so Muse asks you to approve the LitMuse hooks again after the update.

## 0.1.15 — 2026-11-18

- `lit-adhd` now answers "so what do I do now?" with a verdict card of about six lines: what changed since your last look in this project, the one thing to do with the exact text to type, why and what skipping it costs, what else waits on you, and what was not read. A versioned rule table picks the action from proven records only (a ticked plan, a finished start-work run, a commit), a push is always a question for you, and a card whose action rested on records that moved says the old action is withdrawn. `lit adhd detail` opens the KPI board and the per-session brief; `litmuse rewind --json` carries the card under `verdict`.
- lit-recap moved into lit-adhd as its recap view, `lit adhd recap [session]`. `lit recap`, `litrecap`, `/litmuse:lit-recap` and `lit status` keep working, and the view they print starts with one line saying where it moved.
- A start-work run whose plan has every row ticked now always reads finished in lit-adhd, even while another plan is open, so the card never offers to continue it. Every start (`yes` at approval, `lit start`, `/start-work`, `go`) records the exact plan on the run record, using the one open plan when none is typed; only an old record without a plan falls back to "no open plan in the folder".
- `lit adhd` is Korean by default, also for an English-looking prompt. The hook picks the language in code and passes the exact `--lang` flag; English only for `--en`, `--lang en`, "in English" or 영어로.
- `lit adhd` now runs the collector shipped with the plugin instead of the `litmuse` bin on PATH, which can be an older package that prints the old board.
- ultra-brainstorm reads the count from a picked option's whole label as well as from a typed number, so `(Recommended) 100 (recommended minimum)` or `300명 (Recommended)` launches; an answer with two different numbers, such as `100 or 300?`, asks again. The reply reaches the reader only as quoted heredoc data on stdin, so shell syntax in it never runs.
- ultra-brainstorm's cost line is now a measured range: 100 agents read `≈ 3.8M–9.2M tokens` instead of `≈ 0.39M`. Each child carries about 33k tokens of host prompt before its task and makes at least two calls, which the old per-agent average left out.
- ultra-brainstorm's Workflow script now uses the Workflow API V1 that live Muse 1.4.23 sessions advertise (`host.parallel`, `host.agent`), and merges same-name clusters from different reducers before the judge scores them.
- The "other work here" count in lit-adhd now includes only herdr agents whose working folder is inside this repo; an agent of another repo in the same herdr workspace no longer holds `go` back.
- New `ultra-brainstorm` skill: asks how many idea agents first (100 or 300, with a token estimate), runs them at minimal effort through a Muse Workflow, folds the ideas with reducers and one judge, and hands you a scored top list to pick from. `lit ultra <topic>` and `/ultra-brainstorm` start it, and a plain `no` to the count question ends it at once.
- Only the session that was asked can answer the plan-approval question: a `yes` typed in another session starts nothing and shows one line saying the approval was not recorded and which `lit start` command to run. After a one-shot `muse exec` run, start the plan with `lit start plans/<f>.md`, or resume that session and type `yes`.
- One `yes` at plan approval starts the work and sets a Muse goal. A plan with a `## Done when` check gets the question `Approve plan, start work and set goal: /goal …? (yes / edit / no)`, and a plan that cannot carry a goal gets `Approve plan and start work? (yes / no)` with the one reason. An exact `yes` starts start-work on the plan (the same start as `lit start plans/<f>.md`) and arms the goal; a refused start (another live run on the plan, no open row) arms nothing and says why, PreToolUse refuses any other LitMuse-tagged goal, a goal of your own is left alone, and the Stop hook asks for the check once every row is ticked. Read-only skills carry `goal: never`. See `docs/reference.md`.
- `lit +viz`, `+research`, `+ast` and other `+` words put companion skills beside a route, and LitMuse adds an obvious one itself, three skills at most.
- `lit-team` now makes this session the orchestrator: it splits the work, picks subagents, a Workflow, herdr panes or isolated worktrees, merges and re-verifies, and reports once.
- The hook code changed, so Muse asks you to approve the LitMuse hooks again after the update.

## 0.1.14 — 2026-11-16

- `install` now prints the LitFamily extensions notice (and the fixed "Muse refuses a folder that is already there" line after it) once per text. Each printed text leaves a hash and a time as one line in `~/.local/share/litmuse/shown.jsonl`; a later install whose notice would be the same leaves it out, while the live "N things need a look" line and the status line still print. A new text (for example the leftover-engines line after an upgrade) is printed and appended. A missing, corrupt or symlinked record prints the notice as before. No hook, context or manifest file changed, so the hook digests stay the ones 0.1.13 shipped and Muse does not ask you to approve the hooks again.

## 0.1.13 — 2026-11-14

- The nine extension stubs and both READMEs now give three lines for installing an extension safely. The first only reads: it prints every folder Muse could load under that id (Muse's user skills, the personal `~/.claude/skills` and `~/.codex/skills` that Muse also loads, and the project's `.agents/skills` and `.claude/skills`). The second moves an existing copy in Muse's user skills, whole and with any file you added, into a dated folder under `$CONFIG_DIR/extension-backups/`, which Muse does not scan. The third is the `muse skills install` line. Muse 1.4.15 refuses to install over a folder that is already there, and `--force` and `muse skills update` rewrite the shipped files in place while keeping every other file, so the stubs no longer suggest `--force` for a newer edition: an update is the same three lines again.
- Removing an extension is now the move-aside line followed by `muse skills uninstall <id>`, which then only drops Muse's record. Run on its own, uninstall leaves the files you added in a folder Muse no longer lists, and that folder blocks the next install.
- Muse already records every install (source folder, time and file hashes) in `$CONFIG_DIR/skills/.muse/lock.json`, so LitMuse adds no receipt file of its own.
- The install notice now says that Muse refuses an occupied folder and names the verb that moves the old copy aside first. That line is printed by the installer, so no hook code changed: the hook digests are the ones 0.1.12 shipped, and Muse does not ask you to approve the LitMuse hooks again.
- New `npx @litfamily/litmuse extensions <verb>` runs the stubs' lines for you. `list` shows each of the nine as not installed, installed (with the source and time from Muse's lock), user-managed or competing with a same-name skill elsewhere (`--json` too). `check` lists what needs a look, each with the line that fixes it, and exits 1 when something does. `install <id...|--family f|--all>` stops and names a same-name skill in another folder Muse reads (`--allow-shadow` installs anyway and only warns), moves an occupied folder aside into a dated `$CONFIG_DIR/extension-backups/` folder, then calls `muse skills install`. `update` reinstalls only the installed extensions whose files differ from what Muse recorded. `remove` moves the folder aside and runs `muse skills uninstall`, and refuses a folder Muse did not install from a wjgoarxiv-skills edition. `prune-backups [--older-than <days>]` lists the backups with sizes and deletes them only with `--yes`.
- Every write verb is a dry run until you add `--yes`. `--from <clone>` uses your own wjgoarxiv-skills clone; without it LitMuse keeps a shallow, sparse clone of `variants/litmuse` in `~/.cache/litmuse/extensions-src`, and stops before any change when git or the network is missing.
- `doctor` runs the same check and prints one line (`INFO extensions` when clean, `WARN extensions` with the `extensions check` hint otherwise), and `install` adds a line pointing at `extensions check` when it finds something. Nothing changes on its own. The stubs and both READMEs name the verbs next to the manual lines.
- `extensions check` and `doctor` no longer flag a same-name skill of your own while that extension is not installed; `list` still shows it and `install` still stops on it. A file symlink inside an edition is compared by the content it points to, the way Muse records it, so `update` no longer reinstalls such an extension every time. When `muse skills list` fails, every verb stops with that error instead of reporting a clean slate. A dry run says whether it compared with the cached clone (`--yes` fetches first, so the result may differ) or will compare after the first fetch. When the same files come from a new folder, `update` reports `current` and writes nothing; Muse's lock keeps the old path. If that recorded folder is gone but the installed copy matches the current source (the cached clone, or `--from`), `check` shows it as INFO and exits 0, with the remove-then-install line that makes Muse record the new path; when there is nothing to compare with, it stays a finding.
- Both READMEs are shorter and easier to scan. Reference detail (hooks, the live record and the rules-file block) moved to `docs/reference.md` (and `docs/reference_ko-KR.md`).

## 0.1.12 — 2026-11-11

- LitMuse's core is complete and works on its own. The nine skills that make files are now LitFamily extensions, kept on the extension shelf wjgoarxiv-skills (https://github.com/wjgoarxiv/wjgoarxiv-skills); install the ones you use alongside LitMuse to get the full LitFamily experience. They are `lit-pptx` (decks), `lit-docx` (documents), `lit-diagram-drawer`, `lit-schematic` and `lit-scientific-visualization` (figures), `frontend-ui-ux` and `visual-qa` (design), and `lit-typographic-motion` and `readme-studio` (video-covers). To add one, clone the repository once (`git clone https://github.com/wjgoarxiv/wjgoarxiv-skills`) and install that skill's Muse edition: `muse skills install <path to your wjgoarxiv-skills clone>/variants/litmuse/<skill> --scope user`. The Muse edition carries its own helpers, fonts and lockfiles and sets up any engine it needs on first use, so it needs no LitMuse hook, approval or runtime command.
- `install` and `update` now say this in a short block before the closing status line, and the first Muse session after a new version says it once more: Muse does not show a hook's own message, so the SessionStart context asks the model to pass it on in its first reply, and a resume of that session keeps the same text. On an upgrade the block also names `~/.local/share/litmuse/runtime/` when an earlier LitMuse left engines there. A dry run, a preview without `--yes` and every `--json` output carry none of it.
- An upgrade over a bundle with edits inside one of those skills still stops with `FAIL destination modified`, and now also says that the skill became a LitFamily extension, gives its install line and names the user-skill folder (`~/.config/muse/skills/<skill>/`) to carry the edits into.
- `doctor` shows an `INFO leftover` row while `~/.local/share/litmuse/runtime/` is still there.
- Each moved skill keeps a same-name stub that calls it a LitFamily extension: its `lit` routes, catalog entry and doctor row stay. The stub hands over to the copy you installed, or gives the install line and builds nothing in its place. `doctor` reports an installed copy as `INFO moved`, not as an overlap, and LitMuse install, update and uninstall leave these user copies alone.
- Removed with those skills: the office runtime, the `diagram`, `readme`, `sciviz` and `motion` engines, the `litmuse runtime` command (and `npx @litfamily/litmuse runtime install all`), and the motion done-check in the Stop hook. `doctor` no longer lists LibreOffice, pandoc, Poppler, xelatex, ffmpeg or libwebp. The old engine caches under `~/.local/share/litmuse/runtime/` (or `$XDG_DATA_HOME/litmuse/runtime/`) are no longer used and can be deleted.
- `lit-scientific-visualization` now installs under its own id instead of `scientific-visualization`. A copy installed under the old id is no longer picked up: install the Muse edition and remove the old copy with `muse skills uninstall scientific-visualization`.
- The hook code changed, so Muse asks you to approve the LitMuse hooks again after the update, and `muse plugins update` asks again for the agents; `npx @litfamily/litmuse install` lists them and asks once.
- `skills.lock.json` replaced the pinned skill-depth and pack-list fixtures.

## 0.1.11 — 2026-11-11

- `lit adhd` now opens with a KPI board instead of the per-session brief. The board shows, in your language: the one thing to do now and the exact text to type (`go`, `lit continue`, `lit approve`, a `lit start` command, or what to wait for), a done / in progress / waiting on you / left count with an overall bar, up to four milestone rows with ten-cell bars, the last five things finished, the next seven still to do, and up to five reminders such as a session waiting on you, uncommitted changes or unpushed commits, lanes still working, or a plan untouched for a week. The collector computes and prints the board itself (`litmuse rewind --lang ko|en`), so the numbers never come from the model. The old per-session brief stays one word away: `lit adhd 자세히` / `lit adhd detail` (`--detail`).
- The prompt hook text changed, so Muse asks you to approve the LitMuse prompt hook again after the update.

## 0.1.10 — 2026-11-09

- TypeScript language-server install hints pin `typescript@6`. TypeScript 7 ships no `lib/tsserver.js`, which `typescript-language-server` loads.

## 0.1.9 — 2026-11-06

- lit-schematic QA catches three more drawing faults: a symbol that touches no line (a vent floating above a tank roof), a label pressed against a line or a circle with no air around it, and a line drawn straight through an open symbol. Tank tags can sit to the right of the tank. The legend rows have more room, and the dosing-skid example was relaid so the relief line no longer crosses pump A.
- lit-schematic arrows can point any way, tags of vertical inline parts sit beside the pipe instead of on it, and the PSV symbol is redrawn.

## 0.1.8 — 2026-11-04

- `install --approve` no longer prints a stale waiting list computed before approving. It now says it is approving the capabilities, then reports what was approved and lists only what is really still waiting (or says none are). Without `--approve` the waiting list stays as it was.

## 0.1.7 — 2026-11-03

- Muse keeps the cached conversation across turns more often. The once-a-day suggestion to run `lit adhd` used to sit in the session-start text, which Muse rebuilds on every resume and places before the whole conversation; the line appeared on one resume and vanished on the next, so the cached history behind it was thrown away twice. The suggestion now rides on the first plain prompt instead, once per day as before and never while a route is live, and the session-start text stays the same for the whole session.
- Each hook now checks the code digest of only the files it runs. Before, every hook call also read the motion engine and the humanizer detector; now only Stop and PostToolUse do. A hook call is about a millisecond faster; most of its time is Muse starting Node, which LitMuse cannot change.
- The hook code changed, so Muse asks you to approve the LitMuse hooks again after the update.

## 0.1.6 — 2026-11-01

- `lit-typographic-motion` can lay real keyed footage over a stage film. A stage declares chroma-keyed clips in `stage/clips/clips.json` (an id, a folder, a frame count and a rate), the frames are 8-bit RGBA PNGs with real transparency, and the page registers each clip once with `LitStage.clip` and calls the returned function from `render(t)`; the frame shown is a plain function of film time, so a cue is `start = cue - (N - 1) / fps` and the flash audit and determinism replay see the final pixels. A declared clip is held to its own caps (12 clips, 360 frames in one and 1500 in all, 40 MB in one and 128 MB in all, 720 px on the long side, 30 fps) and no longer trips the flipbook rule; an undeclared frame folder is still refused with exit 17. Cover mode takes no clips. The manifest and the report list each clip.

## 0.1.5 — 2026-10-31

- `lit-adhd` counts the other sessions and herdr agents at work before it offers this session's own next step. Before, the session that had started them was still told to type `lit continue` (a paused workflow) or `go` (its own start-work run) while they worked, and its own card showed `lit continue`. Now it says to wait for them and keeps `go` silent; a pending approval is still offered, and `lit continue` typed by hand still works.
- LitMuse can now leave a short block of ground rules in Muse's own user rules file, `~/.config/muse/AGENTS.md`, which Muse loads at the start of every session. The hooks keep carrying the full guidance; the block only says that `lit` is LitMuse's activation word, where plans and handoffs live, that nothing is pushed, published, tagged or version-bumped without a yes, and that work counts as done after its tests pass and the changed surface was checked. It is yours to decide: an interactive install asks once (a No is remembered), `--yes` adds it, an install with no terminal and no `--yes` never writes it, `--no-agent-file` skips one run, and `litmuse config agentFile off|on` removes or restores it at once. Only the marked lines are LitMuse's; your text stays byte for byte, removing the block (or `uninstall`) returns the file as it was, and a copy of your file is saved the first time. A symbolic link, a non-UTF-8 file, a damaged marker pair or a file past Muse's 32,000-byte load limit is left alone and reported. `doctor` and `status` show the state.
- `lit-adhd` no longer tells you to type `go` while other sessions or herdr agents are still working in this repo: it says to wait for them, or to answer the one waiting on you, and ends with "Do not type `go` until they finish." It offers `go` only for a step `go` actually runs and only for this session's own work, so an approval step or another session's run never carries it. Its handoff suggestion skips items already marked done and reads the newest handoff file. A `go` typed after the brief first checks that the step still holds, and starts nothing if it does not.
- The hook code changed, so Muse asks you to approve the LitMuse hooks again after the update.
- A new `ci.yml` workflow checks every push and pull request to `main`: the tests, the version, hook-digest and legacy-token checks, and the packed file list, on Node 22 and 24 with no `muse` on the runner. One `lit-adhd` test no longer fails when it runs inside a herdr pane.

## 0.1.4 — 2026-10-28

- The interface check now starts its headless Chrome with a stand-in keychain, so macOS no longer pops up "keychain not found" while it runs.
- Releases are now built and published from GitHub Actions with npm provenance. The npm page shows a green check that links each version to this repository and the commit it was built from, so a copy published under another name cannot claim to be this one.

## 0.1.3 — 2026-10-28

- After you save a plan, typing `go` within 30 minutes starts it. A plan saved by another session, or an older one, does not.
- lit-plan checks that every command touching a path outside the project is covered by a `Scope roots:` line, and start-work points to that check. A command quoted in a code block or inline code is treated as text and does not count.
- The LIT card is clearer about other sessions: running ones come first, then idle ones, each named by its skill and, inside herdr, its pane. A finished start-work stays as done for a minute and then leaves. When a newer LitMuse is installed than the one this session loaded, the card says `restart to <version>`.
- `lit-adhd` reads your plans before transcripts, keeps finished plans as complete, picks up the `## Next` section of this worktree's handoff, marks sessions as done or idle, and opens with a three-line summary. Its next step no longer repeats one that is already done.
- A linked git worktree keeps its own `.litmuse` state instead of writing into the main checkout's.
- New `TRADEMARK.md`: the code stays MIT; the LitMuse and LitFamily names and art are covered there.
- The hook code changed, so Muse asks you to approve the LitMuse hooks again after the update; `npx @litfamily/litmuse install` lists them and asks once.

## 0.1.2 — 2026-10-27

- Three new skills, so LitMuse now has 42. `lit-schematic` draws P&IDs with ISA-5.1 tags and control loops, apparatus figures for papers and isometric cutaways, as editable SVG with a QA gate. `lit-hijack` studies a tool you point it at and rebuilds what you want from it clean-room, with a gate after each phase. `lit-adhd` (also `lit-rewind`) is a briefing across your recent Muse sessions: what each one asked, did and is waiting on, with a single next step that a bare `go` picks up.
- Workflow stacks: a lit route started inside another one pauses the first, and `lit continue` picks it back up. start-work waits for a typed `lit start plans/<name>.md` before it acts on a plan, and a bare `go` follows the next step the brief suggested.
- The LIT card (`/lit-status`, `litmuse status --card`) shows a row per open thread, an amber `YOUR TURN` headline when Muse waits on you, and a rainbow headline for every way of opening `lit-adhd` (`/lit-adhd`, `/litmuse:lit-adhd`, `lit-rewind`).
- Slides: five new tonalities (`bauhaus`, `computational-brutalism`, `neo-brutalism`, `newsroom`, `riso`), hero and decoration on every pack, grid zones, and JetBrains Mono as a face for titles and labels beside Pretendard. The slide, document, interface, diagram, schematic, README and film skills ask which theme or style you want before building, unless you already named one or said to choose.
- Films: house styles, a storyboard board you see before the full render, a 3D stage and an original layered score made for each film.
- The README has a gallery of real renders from these skills.
- Security fixes from review: the session brief masks secrets more reliably, including those in URLs and environment values; streamed downloads have size caps; three.js is pinned; and `lit-hijack` and the film asset downloads connect only to the address they checked and re-check every redirect, which closes a DNS-rebinding gap.
- The hook code changed, so Muse asks you to approve the LitMuse hooks again after the update; `npx @litfamily/litmuse install` lists them and asks once.

## 0.1.1 — 2026-10-26

- The README studio's HyperFrames and Remotion cover templates pin newer `hono` and `fast-uri` in their lockfiles, picking up upstream fixes. A fresh template setup installs these versions.
- Both READMEs are rewritten with real Muse Code captures of the LIT card, the handoff and a short demo, plus tables for how LitMuse adds to the host, the session lifecycle and the skills. The six captures ship in the package, so the npm page shows them too.
- The hook code is the same as 0.1.0, so hook approvals carry over. `muse plugins update` asks you to approve the LitMuse agents again; `npx @litfamily/litmuse install` lists them and asks once.

## 0.1.0 — 2026-10-22

First release of LitMuse, the LitFamily member for Meta's Muse Code (built and probed against Muse Code 1.4.10).

- Muse plugin `litmuse`: 39 skills, 4 commands (`/lit`, `/lit-korean`, `/lit-status`, `/lit-hud`), 10 hooks and 11 agents.
- Bare `lit` activation through the UserPromptSubmit hook; SessionStart context steers lit routes to LitMuse skills when Muse also loads personal rules and skills from other tools.
- lit-plan gate: PreToolUse keeps write_file, edit_file, apply_patch (including patch targets and moves) and delete_file inside `plans/` and `.litmuse/` after resolving `..` and symlinks, allows only provably read-only shell commands, lets only read-only LitMuse agents be spawned (workflows, schedules and image generation wait), and Stop holds the turn once until `plans/<slug>.md` exists. A negation-cluster guard counts only the negations a write adds to Markdown and stays off on the lit-humanizer route. A session ledger of tool events lives under `.litmuse/ledger/`.
- `/lit <route>` and `/litmuse:lit` activate routes like a bare `lit` prompt.
- `lit` re-entry: the first `lit` of a session sends the full activation; a later `lit` while the same route is active sends a note under 600 bytes without the skill re-read line and keeps the route state (so the lit-plan gate does not restart); `lit <other route>` switches with a full activation; a bare `lit` or `lit continue` resumes a plan already started with start-work; `lit new` and `lit restart` start over; a bare `lit` with nothing active or resumable asks what to run. Unreadable state falls back to the full activation.
- During lit-plan every tool goes through an allowlist (read-only tools; plans/ writes; one plain read-only shell command with per-program flag lists; read-only `litmuse/*` children); MCP and unknown tools are refused. Route state lives outside the workspace under `$XDG_STATE_HOME/litmuse/`, with a journal so a missing or damaged state file keeps a planning limit on.
- Each hook's declared command carries a digest of its code (`--digest`); a hook whose code differs refuses to run, and an update that changes a hook makes Muse ask for approval again.
- `npx @litfamily/litmuse install` stages an owned bundle, backs up the Muse files it changes, installs at user scope, lists the 21 hook and agent approvals and asks once; `--dry-run`, `--yes` and `--approve` cover previews and scripts. Symlinked, foreign or edited destinations (bundle, backups, receipt, update cache) stop the install before its first write, with the exact command to move them aside; `uninstall --discard-modified` clears an edited bundle. An install that finds LitMuse registered from another path explains it instead of updating that copy.
- `doctor` reports every approval, skill enrollment, catalog bytes against the 32 KB cap, overlaps with personal skills, and missing runtimes for the document and tooling skills. `models` lists the host catalog. `uninstall` removes the plugin and the bundle.
- Every skill ships at full family depth with its own references, scripts, templates and data inside its folder: the slide and document engines (shared `plugin/lib/` office runtime), the diagram engine with 61 types, the interface design corpus with its contract validator and browser probe, the humanizer rules and scanners, per-language code references, and research, conference and wiki modes. New skills: `lit-brainstorm` (divergent ideation that scores a shortlist and hands off to deep-interview or lit-plan), `lit-team`, `autoconference`, `rules`, `lit-burnoff-file`, `lsp` and `lsp-setup` (checker CLIs, since Muse has no LSP tool). `review-work` runs plan review or work review, picked from what exists and forceable; `litgoal` sets and keeps the finish line on Muse's native goal while lit-loop and start-work run toward it.
- Pinned engines (`office`, `diagram`, `readme`, `sciviz`) install on first use into `$XDG_DATA_HOME/litmuse/runtime/<name>` only; `npx @litfamily/litmuse runtime status|install <name|all>` checks or pre-warms them, and `doctor` lists each with its pre-warm command. The Python environments (office, sciviz and the motion audio tier) build from the newest `python3.X` between 3.10 and 3.14 on PATH, so a newer `python3` that the pinned wheels do not cover yet is passed over; `LITMUSE_OFFICE_PYTHON`, `LITMUSE_SCIVIZ_PYTHON` and `LITMUSE_MOTION_PYTHON` name one interpreter instead.
- Continuation and resilience hooks: Stop keeps start-work going while plan rows (including F1–F4) are open and litgoal while criteria are open, at most 3 holds in a row without progress, released by a pause word or a BLOCKED/PAUSED/CANCELLED ledger note and never on an unapproved plan; PreCompact writes a redacted `.litmuse/handoff/latest.md` and SessionStart re-injects it once after compaction (Muse gives hooks no context percentage, so there is no percent trigger). PreToolUse refuses a write that adds a hedge cluster to Markdown or text prose; PostToolUse passes added whole-line comments to comment-checker and runs an advisory lit-humanizer check on written prose. The hooks keep a live stage record (route, plan rows, running child agents, goal) shown by `/lit-status` and `litmuse status --card`; `litmuse style eli5|asd-ste100|off` adds an answer style through SessionStart, since Muse rejects plugin output styles.
- `lit-typographic-motion`: a film director that writes a treatment, then renders through the bundled deterministic stage renderer (HTML/SVG/Canvas/WebGL pages, 16:9 or 9:16) or the WebGL2 type engine (kinetic type, lyric and quote videos, title sequences), with a generated sound bed, look rounds on the rendered frames and a QA gate (flash audit, legibility, determinism, sound). Cover mode makes a silent, seamless README loop: one `renderFrame(t)` page with a loop kit that refuses clocks and entropy during capture, 2x capture, animated WebP, and a gate on the decoded file (G0–G6, flash, seek order, base-art SSIM) whose `--strict` TARGET includes 2 MiB; three recipes with pinned gate rows, four slide-like negatives that must keep failing, a timestamped defect log with window re-renders, and an asset list that stops on a missing file. `lit motion|film|video|영상` and film-making tasks route to it; PostToolUse records renders and the images `read_file` opened, and Stop holds the turn until the skill's done-check passes. Its `motion` engine installs only from a terminal (`npx @litfamily/litmuse runtime install motion`); `doctor` adds ffmpeg and libwebp rows.
- `/hud` preset documented in `docs/hud-preset.md`.
- README cover: the seven-member LitFamily motion film with LitMuse in the sixth bay, plus a still for reduced motion.
