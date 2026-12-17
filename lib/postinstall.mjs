// X41: a global npm install only prints the setup line. It writes no host file and registers nothing.
const line = 'npx @litfamily/litmuse@latest install';
process.stdout.write(`LitMuse is downloaded. Set it up with: ${line}\n`);
