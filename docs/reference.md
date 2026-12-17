# LitMuse reference

**English** · [한국어](./reference_ko-KR.md) · [Back to the README](../README.md)

This page holds the detail a first install does not need: what each hook does, how the live record behind the status
card lists sessions, the two ways a start-work run goes and its restore point, the goal set at plan approval, companion
skills, the short block LitMuse can add to Muse's own rules file, and every setting and command.

## Hooks

LitMuse ships 10 hooks. Muse runs them only after you approve them, and each hook's declared command carries a digest
of its code, so an update that changes a hook asks you again.

| Hook | What it does |
| --- | --- |
| SessionStart | LitMuse context and routes. After a compaction it re-injects the saved handoff once and, when a start-work run or lit-loop goal of this session is active, tells the model once to read the handoff and continue the current row. It adds the answer style you chose with `litmuse style`. |
| UserPromptSubmit | `lit` activation. A later `lit` while its route is active continues it, `lit <other route>` switches, a bare `lit` resumes a started plan, and `lit new` or `lit restart` starts over. During a start-work run it answers `lit approve`, `lit approve x`, `lit deny`, `lit clear`, `lit skip-row [N]`, `lit pause`, `lit resume`, `lit lane-finalize <lane>` and `lit cancel`; it also answers `lit-handoff auto`, `lit check-back`, `lit prune`, `lit invite @id` and `lit workflow`. For a `lit` work prompt it plans the skills, sends the key steps of seven of them and, when the prompt's words show the shape, one helper line (explore, parallel, fan-out or review). A prompt without `lit` gets one suggestion note, or nothing. Deadline 110 s, for one replay. |
| PreToolUse | During lit-plan: writes through write_file, edit_file, apply_patch or delete_file stay inside `plans/` and `.litmuse/`, shell commands are read-only, and only read-only LitMuse agents may be spawned. During a start-work run: skips (`zero-touch`) or parks (`ask`) the steps the run guard will not let through, refuses secrets, host homes and credential printers in both modes, and allows `create_goal` for a `goal: native` plan and after you answered `yes goal` (or `yes` to a goal question), and refuses any other goal. On every route: guards against clustered negations and clustered hedges that a write adds to Markdown or text prose. |
| PostToolUse | The tool ledger, plus the whole-line comments an edit added for comment-checker and an advisory lit-humanizer check on written prose. It moves the card's stage (a test file written, a row ticked, a plan saved), records code edits and check runs for the receipt gate, names the skill plan on the first file change, and, after an edit in a lit session, adds only the checks that edit earned. |
| PostToolUseFailure | Ledger. |
| Stop | A lit-plan turn ends after its plan file exists, and a one-word `go` in the same session within 2 hours then starts that plan with start-work. An approved start-work run is driven by one decision per stop (continue, wrap-up, done, impossible) with the Done-when check capped at 90 s; a run without questions ends with its report instead of a wrap-up inbox. It also asks once for a planned skill that was neither loaded nor skipped, runs the receipt and interface-probe checks below and the automatic handoff; litgoal keeps going while criteria are open, at most 3 holds in a row without progress. After a compaction that SessionStart did not answer, the first of these continuations also says to read the handoff; it is the same held turn, never a second one. Deadline 100 s. |
| PreCompact | Writes `.litmuse/handoff/latest.md` before Muse compacts; a compaction inside a helper writes `child-<session>.md` and leaves the main note alone. Hooks cannot ask for a compaction or start a turn, so a compaction while the session is idle resumes at your next message (`litmuse doctor` says so); `lit-handoff auto on <percent>` (below) asks for a handoff before that. |
| SubagentStart | The return format for child agents. During a start-work run, a child session the payload names follows its parent's run guard. |
| SubagentStop | Ledger lines. |
| SessionEnd | Ledger lines. |

### Checks around a turn

- **Automatic handoff.** `lit-handoff auto on <percent>` (1-99; no default), `off`, `status`, per project in
  `.litmuse/handoff/auto.json`. Stop reads Muse's own context estimate from the session log and, the first time a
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

The full planning-turn allowlist that PreToolUse enforces is in the README under
[What a planning turn may do](../README.md#what-a-planning-turn-may-do).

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
- **Settings.** `config look`, `motion`, `accent`, `appearance` and `band` set the card (`LITMUSE_CARD`, `LITMUSE_MOTION`,
  `LITMUSE_ACCENT`, `LITMUSE_HUD_APPEARANCE` win when set). A light appearance keeps the framed scene off. `NO_COLOR`,
  `TERM=dumb` and a locale that is not UTF-8 draw no colour escapes, and `NO_COLOR` wins over a forced depth.
- **Notices.** `config notify finish|finish+sound` sends `LIT complete · <detail>` when a plan or goal finishes, or `LIT turn
  finished · <title> · <duration>` when a turn of 3 minutes or more ends; `finish+sound` adds a terminal bell. `config
  parkPing` sends one notice per parked step. Each is recorded before it is sent, so a retry never sends it twice, and none
  approves or runs anything.
- **Evidence.** `litmuse evidence [--tab criteria|lanes|gates] [--json]` prints the goal criteria with their evidence, the
  helper lanes and the gate outcomes as plain text, and writes nothing.

Round ends on pills and gauges are decided once, in this order: `LITMUSE_GLYPHS` (`auto`; `round` or `nerd`; `basic`
or `square`); the choice saved by `install --glyphs` in `config.json`, over SSH too; then, on `auto`, Windows Terminal,
VS Code, WezTerm, Ghostty and kitty draw them; over SSH they are off; otherwise on when an icon (Nerd) font file is in the
system's font folders. Only file names are read, at most 4000 of them, three folders
deep. The installer's cards follow the same rule.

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
  and a script this run wrote or changed (read as text, also when it is written and run in one command or piped into an
  interpreter). A shape it cannot resolve (a program built from an expansion, a preload or loader flag, a program-picking
  setting such as `GIT_SSH_COMMAND` or `NODE_OPTIONS=--require`, a zsh glob qualifier) is skipped as a call the guard
  cannot check, and an upload, a remote copy, a registry or `gh` write, and a secret read are refused. Limits: it is
  not a sandbox against hostile code. A script a written script imports, a program the run compiled, a `conftest.py`,
  `pytest.ini` or `sitecustomize.py` the run wrote, and a bare git repository whose config the run wrote are not
  followed, and an old script keeps running whatever it holds.
- **`ask`.** The default is to park, as the bullets below say.
- **The restore point** is a commit `refs/runs/<run id>` in `.litmuse/snapshots.git`, a private bare store written through
  a private index, so the project's own git (its index, refs and hooks) is never touched. It holds ignored files too
  (plans, handoffs, evidence). Left out: `.git`, `.litmuse`, `node_modules`, `.env*`, `*.pem`, `*.key`, `id_*`, any file over
  5 MB, and a folder that holds its own `.git`. A project over 500 MB or 50,000 files, no git, or a store that cannot be
  written gives no restore point, and the run then asks and says so. The last five run refs stay.
  `litmuse restore <run id> [--exact]` run in the project folder puts the saved files back; `--exact` also removes files
  made since, and never removes anything inside a folder that has its own `.git`. It exits 1 with a reason when the store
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
  no shell, 90 s cap; a timeout is kept for the turn) exits 0, no lane runs and nothing outward is parked (an X step,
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
  as timed out; its output tail reaches the model labelled untrusted inert data. A step that exits non-zero stays
  parked and stops only the later steps parked in the same turn; steps parked in other turns still run, and the reply
  names every failed step. An answer to a list drawn more than 30 minutes ago runs nothing and draws the list again,
  which the next answer runs. A parked step not asked for again in 12 hours is dropped when the run record is read
  (counted in `expired`); path boundaries stay. `lit deny` drops every parked step and
  keeps those commands refused; `lit clear` (`lit 비우기`) empties the list, held steps and paths too, and refuses
  and grants nothing, so a step may park again (a full list names it beside `lit deny`); `lit skip-row [N]` ticks row N with a `SKIPPED (lit skip-row):` note.
- **Host gaps.** Muse shows no hook text to the user, so each message meant for the user (completion line, inbox,
  impossible list) comes to the model as a block that asks it to reply with the text exactly and stop. A child lane is
  bound to the run only when SubagentStart names the child session. Replay needs `/bin/sh`.

## Suggestions without `lit`

A prompt without `lit` and without a slash command gets a note only when a rule fits an installed extension:
`plot this csv` names your copy of lit-scientific-visualization next to "none of these", and the model decides from the
request. Core skills are offered only on the `lit` path, and a prompt no offered rule fits gets nothing. Text in code fences, inline code and host notifications is not read. The rules are in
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
characters, and it runs the check once to prove the objective is still false. The approval question then reads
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
once (it runs the check again, and a check that already passes means the work is finished: it drops the question) and, only when
that still prints the question, end the reply that closes the work with
``Set goal for this lit-loop: /goal `npm test` exits 0 and this is done: <objective> [lit:4c7a9a52]? (yes / no)``. Muse shows no
hook text, so the question depends on the model repeating it, together with the answer guide the hook hands over (`yes`
sets the goal and the loop goes on, `no` goes on without one). An exact `yes` from the asking session, on the next prompt
only, arms the goal and tells the model to set it with `create_goal`; it starts no start-work. `no`, `edit` and any other
prompt drop the question. Without a test command the model asks after its failing check with
`goal-propose.mjs --loop --check "<check>" <objective>`, which runs the check once and prints `No goal set: <reason>` when
it already passes, cannot run or is not an allowlisted test command. A request that ends with `lit`, `lit-loop` or `litwork` asks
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
| `style` | eli5, asd-ste100, off | the answer style from the next session start |
| `receiptGate`, `verifyNudge`, `parkPing`, `notify` | see "Checks around a turn"; `notify`: off/finish/finish+sound | the turn-end checks, wait notice (`on`/`osc777`/`off`) and finish notice |
| `mark` | on, meta, off | files the extension engines make: visible mark and metadata, metadata only, or neither; from the next session start, the model runs each engine with `LITCLAUDE_MARK=<value>` |
| `club` | on, off | the card's club look after an invite |
| `permissionMode` | safe, balanced, yolo | nothing in Muse: LitMuse prints the Muse flag for it (`muse --approval-mode on-request`, `muse --yolo`) |
| `autoHandoff` | off, 1-99 | this project's handoff percent, the same as `lit-handoff auto` |
| `autoUpdate`, `attribution` | off (host-no) | an update asks for hook approvals again, so LitMuse never updates by itself; Muse adds no co-author line |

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
  it approves nothing. `litmuse workflow-stage <family> <stage>` sets the stage the card shows.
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

LitMuse ships one package and no separate app edition. A side chat in the Muse app loaded the lit skills, so a skill you
name (`/lit-brainstorm`) works there. Hooks in the app are untested, so everything a hook does belongs to the terminal: the
`lit` route and skill plan, the run guard and its restore point, the plan limits, the handoff note and the status record.
The app has no editor for LitMuse options; use `litmuse config` in a terminal. `litmuse doctor` says the same in its `app` row.
