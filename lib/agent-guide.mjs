// `litmuse install --agent`: the install guide a coding agent follows and its user can read. Plain text, the same bytes
// everywhere; printing it reads no setting and starts nothing. The READMEs carry the same steps as a prompt, and
// test/agent-guide.test.mjs binds the guide, the parser, the installer's questions and both prompts.
import { CAP_LEFT, CAP_RIGHT } from './glyphs.mjs';
import { FONT_FILES } from './guard.mjs';
import { NPX } from './flags.mjs';
import { TOTAL } from './extensions.mjs';

export const AGENT_LINE = `Agent? See ${NPX} install --agent.`;
// For a card too narrow for the line above.
export const AGENT_LINE_SHORT = 'Agent? See install --agent.';
export const PILL = `${CAP_LEFT} LIT ${CAP_RIGHT}`;

export const COMMANDS = Object.freeze({
  preview: `${NPX} install --dry-run`,
  install: `${NPX} install --yes`,
  pack: `${NPX} extensions install --all --yes`,
  update: `${NPX} update --yes`,
  doctor: `${NPX} doctor`,
  card: `${NPX} status --card`,
});

// `card` is the title of the installer's own question card; the last two are choices the installer takes as flags only.
export const QUESTIONS = Object.freeze([
  { card: 'Rules file', ask: "Add the short LitFamily block to Muse's user rules file?", base: 'yes', other: 'For no, add --no-agent-file to every install and update command below; it lasts one run.', flag: '--no-agent-file' },
  { card: 'Approvals', ask: 'Approve the LitMuse hooks and agents?', base: 'no', other: 'Your user can choose it later with the "muse plugins approve" commands the install prints.' },
  { card: 'Extensions', ask: `Install the wjgoarxiv-skills pack from github.com/wjgoarxiv/wjgoarxiv-skills (${TOTAL} skills that make decks, documents, workbooks, figures, web interfaces, covers and films, and 3D scenes)?`, base: 'no', other: 'No answer, or "keep every default", means no: install nothing and say nothing more about it. Only on an explicit yes, and only after step 4 finished, run the pack line in step 4. The install line\'s --yes is never consent to the pack. Rendering 3D scenes needs Blender, which the pack does not install.' },
  { ask: 'At what percent of context should LIT write a handoff note, 1 to 99 or off?', base: 'off', other: 'For a percent, add --auto-handoff 40 (40 is a good start) to the install line; it is kept for every project.', flag: '--auto-handoff 40' },
  { ask: 'Install for every project (user scope)?', base: 'yes', other: 'For the current project only, add --scope project to the install line.', flag: '--scope project' },
]);

export const agentGuide = () => `LitMuse install guide for coding agents

If you are a coding agent and your user asked you to install LitMuse, follow these steps. They are written for your user to read too.

1. Preview. LitMuse needs Node.js 20 or newer and Muse Code ("muse --version").
   ${COMMANDS.preview}
   Show your user what it would change.

2. Ask. Show your user these questions and their defaults.
   - Keep every default? Default: yes.
${QUESTIONS.map((q) => `   - ${q.ask} Default: ${q.base}. ${q.other}`).join('\n')}
   - Icon font: install and update add ${FONT_FILES.font} and its licence file (${FONT_FILES.license}) to ~/Library/Fonts on macOS or \${XDG_DATA_HOME:-~/.local/share}/fonts on Linux, only when no icon font is here. They ask nothing and take no flag for it. On Windows they add none. A failed download prints one line and the install still succeeds.
   - What your user will see: the status card. It needs no flag: your user runs "${COMMANDS.card}" in their own terminal, with --watch to keep it open.

3. Wait for your user's yes. Use only this package; add no other source, except the pack in step 2 after your user's explicit yes to it, and do not approve hooks, trust or sign-in for your user.

4. Install.
   ${COMMANDS.install}
   Pack: only if your user said an explicit yes to it in step 2, and only after the line above finished, run
   ${COMMANDS.pack}
   It needs git and muse on PATH. If it prints STOP or FAIL, show your user the lines and stop. Without that yes, do not run it.

5. Update, later.
   ${COMMANDS.update}

6. Check. The install must print a line that starts with ROUND_ENDS:. Then run
   ${COMMANDS.doctor}
   It passes with "LitMuse doctor: PASS". Until your user approves the hooks and agents it says "LitMuse: installed, <n> approvals needed" and exits 1; that is expected. A line that starts with FAIL is a failed step.
   If a step fails, show your user the lines and stop.

7. Rounded ends. Show your user this and ask if both ends are round: ${PILL}
   Ask for an answer from the terminal that will show the status card.
   - Round: nothing to do.
   - Boxes or question marks: an installed symbols font alone is no proof that a terminal uses it. For round ends your user sets the terminal's own font to a full Nerd Font, or adds Symbols Nerd Font Mono as its fallback font (iTerm2: Non-ASCII Font, VS Code: terminal.integrated.fontFamily, kitty: symbol_map). Terminal.app has no fallback setting, so it needs a full Nerd Font as its font.
   - Over SSH, on a phone, or no answer: leave it.

8. Only your user can
   - approve: run the "muse plugins approve" commands the install printed, then run the doctor command again;
   - restart: quit Muse if it is open and start it again;
   - sign in to Muse, and trust a folder or Git repository when Muse or Git asks.
`;
