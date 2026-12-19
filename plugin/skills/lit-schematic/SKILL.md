---
name: lit-schematic
description: "P&ID/PFD schematics: LitFamily extension (figures); hands over or gives install line."
---

# lit-schematic is now a LitFamily extension

LitMuse's core works on its own, and this skill is now a LitFamily extension that you add when you need it. It drew physical schematics of real equipment: P&IDs with ISA-5.1 tags and control loops, PFDs and equipment layouts, isometric cutaways and journal apparatus figures, as millimetre-sized SVG with PDF and 600 dpi PNG, checked by a QA gate and by looking at the render.

The full skill, with its references, scripts and engines, lives in wjgoarxiv-skills, the LitFamily extension shelf.
Installed alongside LitMuse, the extensions you use give you the full LitFamily experience. This folder is a
same-name stub. It keeps the `lit-schematic` id, its catalog entry, its doctor row and every `lit` route that reaches it, and
it does one of two things: hand over to the installed copy, or say how to install it. It builds nothing itself.

## Where it lives

- Repository: wjgoarxiv-skills
- Family: `figures`
- Shared body: `plugins/figures/skills/lit-schematic/`
- Muse edition (the folder to install): `variants/litmuse/lit-schematic/`

## Install it in Muse (this one skill)

The repository is public at https://github.com/wjgoarxiv/wjgoarxiv-skills; clone it once and point the install line
at that clone. Run the three steps from the project you work in, one line each; zsh and bash both take them.

1. Look first. This line only reads. It prints each folder Muse could load as `lit-schematic`: your Muse user skills, the
   personal folders `~/.claude/skills` and `~/.codex/skills` that Muse also loads, and the project's `.agents/skills`
   and `.claude/skills`.

```bash
command ls -d "${XDG_CONFIG_HOME:-$HOME/.config}/muse/skills/lit-schematic" "$HOME/.claude/skills/lit-schematic" "$HOME/.codex/skills/lit-schematic" .agents/skills/lit-schematic .claude/skills/lit-schematic 2>/dev/null
```

2. If the first of those paths was printed, move that folder aside whole. It goes to a dated folder under
   `extension-backups/` beside Muse's skills, where Muse does not look, with every file you added still inside. When
   nothing is there, the line does nothing.

```bash
D="${XDG_CONFIG_HOME:-$HOME/.config}/muse/skills/lit-schematic"; B="${XDG_CONFIG_HOME:-$HOME/.config}/muse/extension-backups/$(date +%Y%m%d-%H%M%S)"; [ -e "$D" ] && mkdir -p "$B" && mv "$D" "$B/" && echo "moved to $B/lit-schematic"
```

3. Install:

```bash
muse skills install <path to your wjgoarxiv-skills clone>/variants/litmuse/lit-schematic --scope user
```

`muse skills install` copies that folder into Muse's user skills (`$XDG_CONFIG_HOME/muse/skills/lit-schematic/`, else
`~/.config/muse/skills/lit-schematic/`) and records the source folder, the time and each file's hash in its own lock,
`$CONFIG_DIR/skills/.muse/lock.json`, so no other receipt is needed. The next session lists it in the catalog as
`lit-schematic`, scope `user`, next to this stub. Muse refuses to install over a folder that is already there (`skill already
installed`, or `install would overwrite unmanaged files` when only your own files are left in it); step 2 is the way
past that. A personal copy in `~/.claude/skills/lit-schematic/` or `~/.codex/skills/lit-schematic/` ranks below the user skill, so after
the install Muse loads this one and reports those as shadowed. A project copy in `.agents/skills/lit-schematic/` or
`.claude/skills/lit-schematic/` ranks above it inside that project; move or rename that one to use the extension there.

### Or let LitMuse run the lines

`npx --yes @litfamily/litmuse@latest extensions install lit-schematic` runs steps 1 to 3 for you. It prints the plan, names any same-name skill in another folder Muse
reads (that one is never touched), and in a terminal asks `Install now? [y/N]` (Enter = No); a yes installs, with no
second command. `--yes` installs without asking; with no terminal and no `--yes` it only prints the plan. It moves an
occupied folder aside into `extension-backups/` and calls `muse skills install`. `--from <clone>` uses your own clone. `extensions update`, `remove`, `check`, `list` and `prune-backups` cover the rest.

### Update

Run steps 1 to 3 again; the old copy lands in a new dated folder. Leave out `--force` and `muse skills update lit-schematic`:
both rewrite the shipped files in place and keep every other file, so anything a newer edition dropped would stay
behind.

### Remove

Run step 2, then `muse skills uninstall lit-schematic`. With the folder already moved it deletes nothing and only drops Muse's
record, so a later `muse skills update` cannot bring the copy back. Run on its own, `muse skills uninstall` deletes the
files it copied and leaves the ones you added in a folder Muse no longer lists, which then blocks the next install
until you move it aside.

The Muse edition is this skill rewritten to stand alone in Muse. It carries its own helpers, fonts and lockfiles, works with Muse's own tools, and needs no LitMuse hook, agent or approval.

The copy and this stub do not collide. The stub is the plugin skill `plugin:litmuse:lit-schematic`, which the LitMuse installer owns. The copy is the user skill `lit-schematic` in `$CONFIG_DIR/skills/lit-schematic/`, a folder the LitMuse installer and uninstaller never write or remove, so `npx @litfamily/litmuse install`, a plugin update and `muse plugins update` all leave it alone, and `doctor` reports it as `INFO moved` rather than an overlap. To take a newer edition, follow Update above.

## What to do when this stub loads

1. Look at the hook context or the catalog. The LitMuse activation line says whether `lit-schematic` is installed here;
   without it, a user-scope `lit-schematic` in the catalog (or in `muse skills list --source user`) means it is.
2. **Installed:** load it with read_skill id `lit-schematic` (the user skill, without the `plugin:litmuse:` prefix) and
   follow it for the whole request. This stub adds no rules of its own.
3. **Not installed:** offer it with one y/N, never a list of commands for the user to type. First run
   `npx --yes @litfamily/litmuse@latest extensions install lit-schematic` with no `--yes`; it only prints the plan. Then say in a few lines, in the user's
   language, what the skill makes, that it is a LitFamily extension in the `figures` family of wjgoarxiv-skills, and what the plan would move aside, or the STOP it printed. Ask one question,
   yes or no, with Muse's question tool if this session has one, else in plain text. Several missing extensions: name
   them all and ask once.
4. **Yes, said in words:** run `npx --yes @litfamily/litmuse@latest extensions install lit-schematic --yes` yourself. Muse's own permission prompt
   still applies. Add no `--allow-shadow` unless the user agrees to the folder it names. On a failure show the real
   error and its next step, then go to 5. On success carry on with the original request: read_skill id `lit-schematic`; if
   this session does not list it yet, read_file `${XDG_CONFIG_HOME:-$HOME/.config}/muse/skills/lit-schematic/SKILL.md` with the
   real path filled in and follow it, its relative paths from that folder; if neither loads, say in one line that a new
   Muse session picks it up.
5. **No, unclear, or a failed install:** install nothing more and do not ask again this session. Build nothing and write
   no files in its place. Asked directly: say in one line that `npx --yes @litfamily/litmuse@latest extensions install lit-schematic` adds it later. Inside a lit workflow:
   record in the ledger that `lit-schematic` is not installed, leave its deliverable open (never mark it done), name that line
   once in the final report, and carry on with the rest of the work.

## Hard stops

- Never make a P&ID, PFD or cutaway SVG by hand in place of the skill. A stand-in made without the skill is not its output.
- Never claim a render, QA or done verdict the moved skill did not produce.
- Never install without an explicit yes in this conversation; the default is No. Never move, rename or delete a same-name skill of the user's yourself: only the command does, and the question says so first.
