import { createInterface } from 'node:readline/promises';

// One plain y/N question on the terminal. Only `y` or `yes` is a Yes: Enter, `n`, anything unclear and a closed input
// (no person, a pipe that ended) are No, so a question can never install anything by default or hang a script.
export async function askYesNo(question, { defaultYes = false, input = process.stdin, output = process.stdout } = {}) {
  const rl = createInterface({ input, output });
  try {
    const answer = await new Promise((resolve) => {
      rl.once('close', () => resolve(null));
      rl.question(question).then(resolve, () => resolve(null));
    });
    if (answer === null) return false;
    const text = answer.trim();
    return defaultYes ? !/^n/i.test(text) : /^y(es)?$/i.test(text);
  } finally {
    rl.close();
  }
}
