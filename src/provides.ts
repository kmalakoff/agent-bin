// Whether an installed folder lists a command, in agent-bin.json or else package.json "bin", and with which file.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { MANIFEST } from './constants.ts';
import { isFile, type Notes, readText, realPath } from './lib/fs.ts';

export interface Provider {
  entry: string;
  version?: string;
  /** Equal for installs of the same files, wherever an installer copied them. */
  fingerprint: string;
}

interface Json {
  name?: unknown;
  version?: unknown;
  bin?: unknown;
}

function parse(file: string, text: string, notes: Notes): Json | undefined {
  try {
    return (JSON.parse(text) ?? {}) as Json;
  } catch {
    notes.add(`not JSON: ${file}`);
    return undefined;
  }
}

function fromMap(bin: unknown, command: string): unknown {
  return typeof bin === 'object' && bin !== null && Object.hasOwn(bin, command) ? (bin as Record<string, unknown>)[command] : undefined;
}

/** npm's form: a string `bin` is named for the package, without its scope. */
function fromPackage({ name, bin }: Json, command: string): unknown {
  if (typeof bin !== 'string') return fromMap(bin, command);
  return typeof name === 'string' && name.replace(/^@[^/]+\//, '') === command ? bin : undefined;
}

export function provides(folder: string, command: string, notes: Notes): Provider | undefined {
  const packageFile = join(folder, 'package.json');
  const packageText = readText(packageFile, notes);
  const ownFile = join(folder, MANIFEST);
  const ownText = readText(ownFile, notes);

  // agent-bin.json, when there is one, is the whole list: package.json "bin" is then not read
  const file = ownText === undefined ? packageFile : ownFile;
  const text = ownText ?? packageText;
  if (text === undefined) return undefined;
  const manifest = parse(file, text, notes);
  if (!manifest) return undefined;
  const path = ownText === undefined ? fromPackage(manifest, command) : fromMap(manifest.bin, command);
  if (typeof path !== 'string') return undefined;

  const entry = resolve(folder, path);
  const within = relative(folder, entry);
  if (within === '..' || within.startsWith(`..${sep}`) || isAbsolute(within)) {
    notes.add(`${file}: "bin" for ${command} points outside its folder`);
    return undefined;
  }
  if (!isFile(entry)) {
    notes.add(`${file}: "bin" for ${command} names a missing file, ${path}`);
    return undefined;
  }
  const version = packageText === undefined ? undefined : parse(packageFile, packageText, notes)?.version;
  const fingerprint = createHash('sha256').update(text).update('\0').update(readFileSync(entry)).digest('hex');
  return { entry: realPath(entry), version: typeof version === 'string' ? version : undefined, fingerprint };
}
