// Launchers in the user bin folder. Each runs a stub in agent-bin's folder, never a package's folder.

import { copyFileSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { delimiter, dirname, isAbsolute, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import cmdShim from 'cmd-shim';
import writeFileAtomic from 'write-file-atomic';
import { NAME, RESERVED_COMMANDS } from './constants.ts';
import { ConflictError, NotFoundError } from './errors.ts';
import { assertCommandName } from './lib/command.ts';
import { pathKey } from './lib/fs.ts';
import { dataDir, userBinDir } from './lib/paths.ts';
import type { Source } from './types.ts';
import { which } from './which.ts';

const __dirname = dirname(typeof __filename !== 'undefined' ? __filename : fileURLToPath(import.meta.url));
// dist/<format>/link.js: the dispatcher copy is always the CommonJS build
const BUILD = join(__dirname, '..', 'cjs');

export interface Linked {
  launcher: string;
  binDir: string;
  onPath: boolean;
}

const stubFile = (command: string) => join(dataDir(), 'commands', `${command}.cjs`);
const launcherFiles = (command: string) => ['', '.cmd', '.ps1'].map((suffix) => join(userBinDir(), `${command}${suffix}`));

/** The launcher files that exist; throws before anything changes when one of them is not agent-bin's. */
function ownLaunchers(command: string): string[] {
  // every launcher names its stub, so that path marks the file as ours
  const mark = `${NAME}/commands/${command}.cjs`;
  return launcherFiles(command).filter((file) => {
    const stats = lstatSync(file, { throwIfNoEntry: false });
    if (!stats) return false;
    if (!stats.isFile() || !readFileSync(file, 'utf8').replace(/\\/g, '/').includes(mark)) throw new Error(`${file} was not written by ${NAME}; it is left as it is`);
    return true;
  });
}

/** Copies the build's JavaScript, each file renamed into place so a running command reads a whole file. */
function copyDispatcher(from: string, to: string): void {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    const source = join(from, entry.name);
    const target = join(to, entry.name);
    if (entry.isDirectory()) copyDispatcher(source, target);
    else if (entry.name.endsWith('.js') || entry.name === 'package.json') {
      const staged = `${target}.${process.pid}.tmp`;
      copyFileSync(source, staged);
      renameSync(staged, target);
    }
  }
}

function isOnPath(folder: string): boolean {
  return (process.env.PATH ?? '').split(delimiter).some((entry) => isAbsolute(entry) && pathKey(entry) === pathKey(folder));
}

/** How the command is installed now. A command that cannot be resolved yet can still be linked. */
function installedBy(command: string): Source | undefined {
  try {
    return which(command).source;
  } catch (error) {
    if (error instanceof NotFoundError || error instanceof ConflictError) return undefined;
    throw error;
  }
}

export async function link(command: string): Promise<Linked> {
  assertCommandName(command);
  if (RESERVED_COMMANDS.includes(command.toLowerCase())) throw new Error(`"${command}" cannot be linked: ${NAME} or its launchers run it`);
  ownLaunchers(command);
  const stub = stubFile(command);
  const binDir = userBinDir();
  // cmd-shim writes the stub's path relative to the launcher, which cannot cross Windows drives
  if (isAbsolute(relative(binDir, stub))) throw new Error(`${binDir} and ${dataDir()} must be on the same drive`);
  copyDispatcher(BUILD, join(dataDir(), 'dispatcher'));
  mkdirSync(dirname(stub), { recursive: true });
  const source = installedBy(command);
  const call = `${JSON.stringify(command)}, process.argv.slice(2)${source ? `, ${JSON.stringify(source)}` : ''}`;
  await writeFileAtomic(stub, `#!/usr/bin/env node\n// written by ${NAME} link\nrequire('../dispatcher/dispatch.js')(${call});\n`);
  const launcher = join(binDir, command);
  await cmdShim(stub, launcher);
  return { launcher, binDir, onPath: isOnPath(binDir) };
}

/** Removes the command's launchers and stub. Returns the files removed; none when it was not linked. */
export function unlink(command: string): string[] {
  assertCommandName(command);
  const files = ownLaunchers(command);
  for (const file of [...files, stubFile(command)]) rmSync(file, { force: true });
  return files;
}
