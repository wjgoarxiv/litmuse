# AGENTS.md — LitMuse

LitMuse is the LitFamily package for Meta's Muse Code (`muse`). This repo is independent: its own git history,
npm package `@litfamily/litmuse`, version and tests. It shares ideas with its siblings and no files; re-express
any family feature in Muse's own plugin idiom.

## Layout

- `plugin/` — the Muse plugin bundle that gets installed. `plugin/.muse-plugin/plugin.json` is the native manifest
  (families: skills, commands, hooks; `agents/` is undeclared on purpose because Muse rejects an `agents`
  manifest key but parses `agents/*.md` at install). Skills `plugin/skills/<id>/SKILL.md`, commands
  `plugin/commands/*.md`, hooks `plugin/hooks/<event>.mjs` (one source file per hook id; shared code in
  `plugin/hooks/lib/`), session text `plugin/context/`.
- `lib/` + `bin/litmuse.mjs` — the dependency-free installer, doctor, models, uninstall.
- `lib/install-cards.mjs` — the install and uninstall cards on a person's terminal. Without cards (`cardsFor()` returns null) the
  plain lines stay byte-identical (`test/install-cards.test.mjs`).
  The auto handoff dial (`cards.dial`, an `ask` card with `dial: true`) is the last question before the extensions offer; its answer is the
  user-level `autoHandoffDefault` in `config.json`, read through `plugin/hooks/lib/auto-handoff.mjs` (project file, even an explicit
  `off`, wins; then the default). Changing that file changes every hook digest, so a release that touches it makes Muse ask for all
  ten hook approvals again (`test/handoff-dial.test.mjs`, `test/auto-handoff-default.test.mjs`).
- `lib/card-view.mjs`, `lib/framed-card.mjs`, `lib/card-facts.mjs`, `lib/sunset.mjs` — the status card on a person's terminal: the
  framed card, what it reads, the sunset scene and `--watch`. Muse draws no plugin text, so this is the only surface that
  can move. The scene may use only cells that hold no text, and a part with no record is left out; a pipe, `--json`, NO_COLOR,
  16 colours, a light background and under 64 columns stay byte-identical (`test/framed-card.test.mjs`, `test/sunset.test.mjs`). At 256
  colours the same card is drawn with the nearest palette colours (`nearest256` in `lib/sunset.mjs`; no 24-bit escape is printed
  unless `colourDepth` says truecolor) under the same light/dark rule as truecolor; macOS Terminal.app at 256 colours with no
  `COLORFGBG` keeps the plain card (its default profile is light) unless `COLORFGBG=15;0` or `LITMUSE_CARD=framed` says
  otherwise (`LITMUSE_CARD=plain` never frames). `cardReason` (one `card:` line of `litmuse status`) names why a card is plain
  (`test/card-depth.test.mjs`).
- `lib/glyphs.mjs` — the one rule for round or plain ends (auto only: the terminal, then an installed icon font; the escape
  `LITMUSE_GLYPHS=square`; a saved choice is ignored) and the `ROUND_ENDS:` line; the card and the installer cards both ask it.
  `lib/icon-font.mjs` is the font that `install` and `update` add with no flag and no question when none is here (macOS, Linux).
  `plugin/hooks/lib/font.mjs` is its copy for the session-start hook (a detached install, at most once a day, 60 s limit,
  `font-attempt.json` in the data folder); the staged bundle holds no `lib/`, and `test/round-default.test.mjs` keeps the two equal.
- `lib/ask.mjs`, `lib/extensions.mjs` — extensions install from one y/N answer. In an interactive terminal (stdin and stdout
  TTY, no `CI`) `extensions install|update|remove` print the plan and ask `Install now? [y/N]` (Enter = No); `--yes`,
  `--dry-run`, `--json`, CI and a run with no terminal never ask. At the end of `install` and `update` the person is offered
  the pack once (`packOffer`/`runPackOffer`); a No is kept in `$XDG_DATA_HOME/litmuse/extension-offer.json`, the product's own
  `--yes` is not consent, and a run with no terminal prints one line. The moved-skill stubs tell the agent to ask one y/N and
  run `extensions install <id> --yes` itself. Hook text under `plugin/hooks/` and `plugin/context/` still lists the manual
  lines (the first-session notice and the activation line); changing it forces every user to re-approve the hooks, so it stays
  until a hook release. Tests: `test/extensions-yesno.test.mjs`, `test/moved-stubs.test.mjs`.
- `lib/flags.mjs`, `lib/agent-guide.mjs` — every flag the CLI takes (an unknown one exits 2) and the `install --agent` guide.
  `test/agent-guide.test.mjs` binds the guide, the flags, the installer's questions and both README prompts.
- `test/` — `node --test`; `test/fixtures/fake-muse.mjs` stands in for the host, so tests never touch the real
  `~/.config/muse` or `~/.local/share/muse`.
- `scripts/` — version lockstep, legacy-token scan, `qa-muse-surface.mjs` (real `muse` in a throwaway HOME) and
  `qa-muse-host.mjs` (`npm run qa:host`: the seven `lit` scenarios against the signed-in `muse`; `--dry` is free and host-free
  and says what `--live` touches; `--hud` draws the status card, the banner and the installer cards in a private tmux server with
  no Muse and no model turn, and writes PNGs through headless Chrome; `--live` costs quota, uses the real HOME (Muse writes its
  session logs and any workspace trust there) and is run only on a brief. `--route tui` drives the interactive `muse` in its own
  tmux server. LitMuse's hook state goes to a folder under `--work` unless `--real-state` is given. A scenario passes only when the
  Muse session log holds an assistant message for the turn; saved files are redacted and `--rejudge <out>` judges them again).

## Gates

```bash
npm test
npm run check:version
npm run scan:legacy-tokens
npm pack --dry-run --json --ignore-scripts   # read [0].files; skills.lock.json pins it (npm run sync:lock)
npm run qa:muse                              # needs muse on PATH; uses an isolated HOME and the echo provider
muse plugins validate plugin --json          # valid:true, diagnostics []
```

`.github/workflows/ci.yml` runs the host-free gates (tests, `check:version`, `check:digests`, `scan:legacy-tokens`, the pack
list against `skills.lock.json`) on every push and pull request to `main`, on Node 22 and 24, with no `muse`
on the runner. The tests that would need the host use `fake-muse.mjs`. `npm run qa:muse` and `muse plugins validate` stay on a maintainer's machine. The suite also passes inside a herdr
pane; to rehearse CI, run it with `HERDR_ENV` unset, a temp HOME and `muse` off PATH.

## Host facts (probed on Muse Code 1.4.10, re-checked on 1.4.11 and 1.4.20; re-probe on a new build)

On 1.4.11 (2026-10-20) these held unchanged: approvals survived the launcher update, hook events and their
order, the 33 active tool names, `plugins validate`, and the hook refusal path. Only the catalog changed (below).

Re-checked on 1.4.20 (2026-11-16), offline, in a throwaway HOME with a copy of the bundle (no live model call):

- `muse agents` does not exist (the word is taken as a prompt); the top-level commands are resume, exec, config, export,
  trace, model-profile, skills, voice, plugins, sandbox, schema, serve, mxp, attach, acp, session-message, sessions, mcp,
  auth, login, logout, usage, init. `--agents <JSON>` supplies one ephemeral agent-definition overlay. The binary carries
  `subagent_spawn` with `subagent_type`, `task_name`, `fork_context`, `worktree_isolation` and `output_schema`, and a
  `workflow` call shape with per-child `agentType`, `model`, `effort` and `isolation`; no team command exists.
- `muse plugins validate` accepts the hook events PostToolBatch, Notification, StopFailure, PostCompact and
  PermissionRequest and refuses an unknown one (`unsupported-hook-event`). `muse plugins hook test` runs a StopFailure hook
  offline (it must be installed and approved first, so it is only testable in a throwaway HOME). The binary's own text
  says `StopFailure` and `PostToolBatch` are "staged schema values" that "remain production-dark until their downstream
  runtime acceptance lands", so a real session does not fire them yet. LitMuse therefore ships no StopFailure hook (it
  would be inert; the payload fields in the binary are `error_details` and `last_assistant_message`). Re-probe, and if
  the host starts firing it, add one `stop-failure.mjs` that calls `writeSnapshot` (SessionStart already re-injects the
  snapshot for `source: resume` as well as `compact`); it is a new hook id, so only that one approval is new.
- `plugins validate` checks agent frontmatter keys: `model`, `effort`, `maxTurns`, `permissionMode`, `background`,
  `isolation`, `memory`, `skills`, `initialPrompt` and `disallowedTools` pass clean; `color` passes with the warning
  "key was ignored"; an unknown key warns "ignored unknown keys"; `effort` accepts any value (`bogusvalue` passes), so
  validate proves the key is known, not that it is honored or that its value is legal. No LitMuse agent sets `model` or
  `effort`: they inherit the user's choice, and honoring cannot be proven without a live spawn.
- Agent definitions do not appear in `plugins inspect` (hooks, commands and skills do); the approval target is
  `litmuse:agent_definition:litmuse/<name>`.

Re-checked on 1.4.23 (2026-11-18), offline, binary strings and `--help` only:

- Muse has a native session goal: model tools `create_goal {objective, token_budget?}` (fails while another goal is
  unfinished), `update_goal` (status `complete` or `blocked`), `get_goal` and `report_progress`, and the user command
  `/goal` with `clear`, `pause`, `resume` and `edit`. Hooks cannot call these tools, so the plan-approval goal pipeline
  (`plugin/hooks/lib/goal.mjs`) steers the model and guards `[lit:<id>]` objectives in PreToolUse.
- The `workflow` tool in a live 1.4.23 session advertises Workflow API V1 (`export default async function workflow(host)`,
  `host.parallel([...])`, `host.agent({input, schema, effort?, model?, label, phase})`, `host.args`, `host.readResult`),
  even though the binary also carries a V2 shape (`Agent.start`); a real 100-agent ultra-brainstorm run proved V1 on
  2026-11-18. At most 16 active children and 1000 agent calls per workflow. Effort tiers are minimal, low, medium, high, xhigh and
  max. The model catalog has no price field, so ultra-brainstorm names no cheapest model.
- `subagent_spawn` with `worktree_isolation: true` gives a child its own worktree; Muse removes it when clean and keeps
  it when dirty, so lit-team merges from it with `git -C <wt> diff | git apply --3way`.
- A plugin command id may not equal a skill id (`duplicate-capability-id`), so ultra-brainstorm ships as a skill only;
  `/ultra-brainstorm` is Muse's skill slash. An unknown skill frontmatter key (`goal: never`) validates clean.

- UserPromptSubmit and SessionStart `hookSpecificOutput.additionalContext` reach the model. Hook stdout cap 16 KiB.
- UserPromptSubmit gets the typed text also for a plugin command (`/lit-now in English`); the TUI gives the model the
  expanded body, `muse exec` the typed text. `transcript_path` is null, so `lit now` finds the session log by its id. A
  slash command writes no `user_intent` record there, only `run` / `started` with the typed prompt; a fork opens with
  `session.fork.turn` records; `/clear` starts a new session id (probed on 1.5.5, 2026-12-25).
- Hooks and agent definitions need `muse plugins approve litmuse:hook:<id>` and
  `litmuse:agent_definition:litmuse/<name>`; skills and commands work without approval. `muse plugins remove`
  clears the approvals.
- Agent frontmatter: `tools:` (allowlist), `disallowedTools:` (denylist) and `model:` are parsed. Read-only agents use `tools:` allowlists; a live spawn of `litmuse/lit-planner` resolved to `effective_grant.work_tools = [read_file, search]` and the child reported no write access. Write-capable tools in 1.4.10: write_file, edit_file, apply_patch, delete_file, and the shell tools bash, bash_input, exec_command, shell.
- `subagent_spawn` args are `{command_id, objective, role, subagent_type?}`; without `subagent_type` the child is general-purpose with every work tool, and its tool calls carry the child's own session id. A live lit-plan run used such a child to `cp` a refused file, so lit-plan only allows read-only `litmuse/*` children. A live session also offers `workflow`, `cron_*`, `monitor` and `image_generation`.
- Hook trust is keyed on the manifest declaration: after `muse plugins update` with changed hook script content, the trusted definition hash stayed the same and the hook stayed approved.
- `muse plugins update` re-arms agent-definition approvals (package digest changes); hook approvals survive while their definition hash is unchanged. `muse exec --json` stdout carries no hook events; hook effects show in Muse's session log.
- Skill catalog cap 32 KB. On overflow Muse keeps bundled descriptions, then fills plugin descriptions in id
  order, and compacts the rest (mostly personal skills) to id + path; compacted entries still cost bytes. With
  ~70 personal skills and 155 B descriptions, 10 LitMuse descriptions were compacted; at ≤ 110 B all 31 fit.
  Keep every description ≤ 120 B (a test pins it). The SessionStart route table lists every skill anyway.
  1.4.11 added two bundled skills and lengthened two bundled descriptions (+1.9 KB of bundled text), so on the
  same Mac 13 of 31 LitMuse descriptions (`lit-pptx` onward in id order) were compacted again. Routes and
  `read_skill` by id still work; doctor's catalog WARN says so. Shortening further would not keep up with
  bundled growth, so the cap is treated as host budget, not a LitMuse defect.
- Muse loads `~/.claude/CLAUDE.md`, `~/.claude/skills` and `~/.codex/skills` as foreign personal context; it
  ignores `~/.claude/plugins` and `~/.claude/agents`. LitMuse leaves this on and steers through SessionStart.
- `/hud` is nine fixed on/off fields; plugins cannot add to it. `docs/hud-preset.md` is the shipped answer, and the
  hook-kept stage record behind `/lit-status` / `litmuse status --card` carries the live LIT card.
- Hook `systemMessage` is recorded in the session log but not shown in the 1.4.11 TUI or in `muse exec --json`, so a
  hook cannot draw the LIT banner. PreCompact output may only be `systemMessage` (or `continue:false`); it cannot inject
  context or block, so the PreCompact hook writes the handoff itself and SessionStart (`source: compact`) re-injects it.
  `muse plugins hook test <plugin>:<hook> --fixture f.json` (`{"event", "stdin"}`) checks a hook offline.
- `muse plugins install` copies the whole package directory into its content-addressed cache
  (`~/.local/share/muse/plugins/cache/local/litmuse/<hash>/package/`), undeclared `lib/` and every skill resource
  included, and `plugins validate` accepts them. Skills therefore reach their own files as `<skill-dir>/...` and the
  shared engine code as `<skill-dir>/../../lib/...`.
- Hook cost (probed on 1.4.14, 2026-11-03): plugin hooks take only `{id, event, command, timeoutMs?, statusMessage?}`, so there
  is no tool matcher and every PreToolUse/PostToolUse spawns. Inside Muse an empty `/usr/bin/true` hook takes ~35 ms and an
  empty Node hook ~72 ms; LitMuse's hooks run at that Node floor plus a few ms. SessionStart `additionalContext` becomes a
  `dynamic_turn` context block (order 900000) that is rebuilt on every resume and sits before the history, so it must be
  byte-stable within a session; UserPromptSubmit context is appended to the history instead. Stop's refusal text also
  lands in the context lane until the next turn.
- There is no LSP, diagnostics or browser tool. The `lsp` skill drives checker CLIs through `bash`; browser work drives
  the Chrome already on the machine.
- `muse schema generate-ts --out <dir> --experimental` (offline) shows the goal block `{objective, status,
  percentComplete, currentWork?, nextWork?}` and the context-usage triple; hook payloads carry no context usage.
- `--no-foreign-personal-context` exists only on `muse exec`; the interactive `muse` rejects it (1.4.11).
- Muse owns a user rules file, `$XDG_CONFIG_HOME/muse/AGENTS.md` (else `~/.config/muse/AGENTS.md`; the binary calls it
  `$CONFIG_DIR/AGENTS.md`). Probed on 1.4.14 in a throwaway HOME: the session log records it as a `rules_file` developer
  reminder, `scope: user`, `source_kind: native`, `trust_admitted: true`, even in an untrusted workspace. A file past
  32 000 bytes is cut ("startup context limit"), so the tail is never read. `/rules import` copies the foreign
  `~/.claude/CLAUDE.md` and `$CODEX_HOME/AGENTS.md` into it and offers overwrite or append. No native Muse setting adds
  an AI co-author line to commits or pull requests (no such string or settings key in the 1.4.14 binary).

## Rules for changes

- After any change under `plugin/hooks/`, `plugin/context/` or a skill file listed in `DIGEST_EXTRAS` (`plugin/hooks/lib/digest.mjs`; today the lit-humanizer `scripts/core.mjs` and `rules.json`), run `npm run sync:digests` (the hook commands carry a code digest; `test/hooks.test.mjs` fails on drift). Each extra belongs to the one hook that loads it (`EXTRAS_BY_HOOK`: humanizer → post-tool-use); a hook that starts loading a skill file must be added there, and a test pins where those loads live.

- The installer writes only under `$XDG_DATA_HOME/litmuse` and through the `muse` CLI, plus one marked block in Muse's
  own user rules file (`lib/agent-file.mjs`: consent first, add-then-remove returns the original bytes, a backup
  goes to `$XDG_DATA_HOME/litmuse/backups`; `test/agent-file.test.mjs` pins it) and the icon font:
  exactly `SymbolsNerdFontMono-Regular.ttf` and `SymbolsNerdFontMono-LICENSE.txt` in `~/Library/Fonts` (macOS) or
  `${XDG_DATA_HOME:-~/.local/share}/fonts` (Linux), from the pinned archive, never over an existing file
  (`assertFontPath` in `lib/guard.mjs`; `test/icon-font.test.mjs` pins it). `--yes` never approves and never asks;
  only `--approve` approves without a question. Never write `~/.claude`,
  `~/.codex`, or Muse's credential file; `lib/guard.mjs` and the install tests enforce it. The block text is
  `lib/agent-file-block.md` (≤ 1 200 bytes, names only LitMuse and Muse); it is not a hook or context file, so
  changing it needs no `sync:digests` and no hook re-approval.
- `lit` re-entry lives in `plugin/hooks/user-prompt-submit.mjs` with `lib/reentry.mjs` and the intent flags from `detectRoute`; `test/reentry.test.mjs` pins it. A continue note stays under 600 bytes and never repeats the skill re-read line; unreadable state falls back to the full activation. The writing rule (`plugin/context/writing-prose.md`, `lib/lit-session.mjs`) rides once on a session's first `lit` prompt and on the first one after PreCompact; the 600-byte cap measures the note without it.
- A session where the user never typed `lit` stays quiet: the suggestion tier offers only skills that load now (a moved skill only with its installed copy; when nothing is left, it sends no line), and the humanizer post-edit advisory speaks only once the route journal shows a `lit` activation (`test/quiet-no-lit.test.mjs`).
- Add a skill on all four surfaces at once: manifest, `plugin/hooks/lib/routes.mjs`, the skill folder, and the
  description budget. `test/bundle.test.mjs` fails on an orphan.
- `skills.lock.json` is the one pin file. `npm run sync:lock` writes its generated half (each skill's SKILL.md and
  whole-folder sha256, bytes and file count, and the `npm pack` file list); run it after any change to a skill or to
  what ships, and `test/skills-lock.test.mjs` fails while it is stale. Its `policy` (family floor, moved stubs, closure and
  host-name exemptions) and `budgets` (per skill: SKILL.md min/max bytes, min/max files, max total bytes) are
  hand-owned: sync keeps them and refuses to write while any skill is outside its budget, a skill has no budget, or a
  budget has no skill. `--accept-new <id>` seeds a new skill's budget (its current size as the floor, 1.5x as the
  ceiling) and `--drop <id>` removes an orphan one; both are repeatable and print each id. Only git-tracked files are
  measured, so `git add` a new skill before syncing. Raise a budget deliberately when a skill grows;
  never lower one to pass. `test/depth.test.mjs` checks reference closure (every relative path a skill document names
  exists) and that no file in `plugin/` names a sibling product or host outside verbatim third-party legal files.
- Six content families moved to wjgoarxiv-skills (decks: lit-pptx; documents: lit-docx; sheets: lit-xlsx; figures: lit-diagram-drawer,
  lit-schematic, lit-scientific-visualization; design: frontend-ui-ux, visual-qa; video-covers: lit-typographic-motion,
  readme-studio). Each id keeps a same-name stub, `SKILL.md` only, on all four surfaces, listed in the lock's
  `policy.movedStubs` (exempt from the family floor, held to a stub budget). `plugin/hooks/lib/moved.mjs` is the one map
  of id → family, the folder `muse skills install` copies, and the id the copy answers to; the prompt hook uses it to
  hand a moved route to an installed user-scope copy (`$XDG_CONFIG_HOME/muse/skills/<id>/`) or give the install line,
  SessionStart lists the moved ids, and doctor reports an installed copy as `INFO moved`, not an overlap. The folder is
  always the self-contained Muse edition `variants/litmuse/<id>` of wjgoarxiv-skills, installed under the same id; the
  shared body under `plugins/<family>/` reaches family helpers outside its folder and is not installable alone. The
  installer and uninstaller never write `$CONFIG_DIR/skills/`, so an upgrade keeps the copy.
  `litmuse extensions <verb>` (`lib/extensions.mjs`, `test/extensions-cli.test.mjs`) is the one writer there, and only
  with `--yes`: it moves a folder into `$CONFIG_DIR/extension-backups/<stamp>/`, wraps `muse skills install` and
  `uninstall` (Muse's lock is the receipt), and keeps a sparse source clone in `$XDG_CACHE_HOME/litmuse/extensions-src`.
  Keep its text out of `plugin/hooks/lib/`: a change there changes every hook digest and re-arms all ten approvals.
  `test/moved-stubs.test.mjs` pins all of it, including that install, reinstall and uninstall leave a copy byte for byte. The motion done gate, the office runtime, every pinned engine and the
  `litmuse runtime` command left with these families; never port a body back into a stub.
- Bump versions only with the user's approval, in `package.json`, `plugin/.muse-plugin/plugin.json` and
  `CHANGELOG.md` together.
- No publish, tag or push without explicit approval. Re-check Meta's brand terms for "Muse" before the first publish.
- Always-on text keeps its clauses. `test/always-on-preservation.test.mjs` pins every model-facing sentence of the 0.1.29
  session context, SessionStart, prompt and PostToolUse hooks, run guard text, start-work and lit-plan skills
  (`test/fixtures/always-on-baseline.json`, hashed and checked against the release commit when git history is there). Each
  stays verbatim or is mapped to the clauses that now carry it, with the row that changed it; restore a lost clause rather
  than map it away.
- The suite leaves no temp folders: `npm test` preloads `test/support/suite-temp.mjs`, which points TMPDIR (TEMP, TMP) at
  one short `lmu-XXXXXX` folder (short for socket path limits), passes `LITMUSE_SUITE_TMP` to the test-file processes and
  removes it when the runner exits; `sandbox()` hands it to spawned hooks. `test/suite-temp.test.mjs` pins it.
- Local state stays untracked: `.litmuse/`, `.litclaude/`, `HANDOFF.md`, `evidence/`, `plans/`.
