// Parsing and dispatch only. Commands live in src/cli/, one file each, lazy-loaded.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { COMMANDS } from './cli/index.ts';
import { EXIT_ERROR, NAME } from './constants.ts';
import { reportError } from './lib/report.ts';

// __dirname (CJS) or its ESM equivalent; dist/<format>/cli.js is two hops below the package root
// `node -e`, `node -p` and stdin scripts define require and __filename as globals, so a typeof check alone
// sends the ESM build down the CJS branch there; only the CJS build has module-scoped bindings that differ from the globals.
const __dirname = path.dirname(typeof __filename !== 'undefined' && __filename !== global.__filename ? __filename : fileURLToPath(import.meta.url));

function packageVersion(): string {
  const pkg = JSON.parse(readFileSync(path.resolve(__dirname, '..', '..', 'package.json'), 'utf8')) as { version: string };
  return pkg.version;
}

function usage(): string {
  const rows = Object.values(COMMANDS).map((command) => `  ${NAME} ${command.usage.padEnd(36)}${command.summary}`);
  return `usage:\n${rows.join('\n')}\n  ${NAME} --help | -h\n  ${NAME} --version | -v

Looks in the current folder and each folder above it, then in the user install.
Exit codes: 0 done, 1 not found or not linked, 2 anything else. "run" exits with the command's own code.`;
}

export default async function cli(argv: string[]): Promise<void> {
  const [name, ...rest] = argv;
  if (name === '--version' || name === '-v') {
    console.log(packageVersion());
    return;
  }
  if (name === '--help' || name === '-h') {
    console.log(usage());
    return;
  }
  if (name === undefined || !Object.hasOwn(COMMANDS, name)) {
    console.error(`${name === undefined ? '' : `unknown command: ${name}\n`}${usage()}`);
    process.exitCode = EXIT_ERROR;
    return;
  }
  const command = COMMANDS[name];
  // only the arguments before `run`'s command name are agent-bin's
  const help = name === 'run' ? rest.slice(0, 1) : rest;
  if (help.includes('--help') || help.includes('-h')) {
    console.log(`usage: ${NAME} ${command.usage}\n${command.summary}`);
    return;
  }
  try {
    process.exitCode = await command.run(rest);
  } catch (error) {
    process.exitCode = reportError(NAME, error);
  }
}
