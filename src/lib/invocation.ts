// What to start for an entry: this Node for JavaScript, otherwise the program its #! line names.
import { closeSync, openSync, readSync } from 'node:fs';
import { extname, isAbsolute } from 'node:path';
import { isWindows, NODE_EXTENSIONS } from '../constants.ts';
import { findOnPath } from './find-on-path.ts';

export interface Invocation {
  file: string;
  args: string[];
  env?: NodeJS.ProcessEnv;
}

export interface Shebang {
  program: string;
  args: string[];
  env: Record<string, string>;
}

function words(text: string): string[] {
  return text.split(/[ \t]+/).filter(Boolean);
}

/** Reads a `#!` line as cmd-shim does, `/usr/bin/env [-S] [NAME=value]... program [args]` included. */
export function parseShebang(line: string): Shebang | undefined {
  const match = line.match(/^#!\s*(?:\/usr\/bin\/env\s+(?:-S\s+)?((?:[^ \t=]+=[^ \t=]+\s+)*))?([^ \t]+)(.*)$/);
  if (!match) return undefined;
  const env = Object.fromEntries(words(match[1] ?? '').map((pair) => pair.split('=') as [string, string]));
  return { program: match[2], args: words(match[3]), env };
}

function firstLine(file: string): string {
  const buffer = Buffer.alloc(1024);
  const handle = openSync(file, 'r');
  try {
    return buffer.toString('utf8', 0, readSync(handle, buffer, 0, buffer.length, 0)).split(/\r?\n/)[0];
  } finally {
    closeSync(handle);
  }
}

/** macOS and Linux read the `#!` line themselves; Windows has none, so it is read here. */
export function invocation(entry: string, args: string[], windows: boolean = isWindows): Invocation {
  if (NODE_EXTENSIONS.includes(extname(entry).toLowerCase())) return { file: process.execPath, args: [entry, ...args] };
  if (!windows) return { file: entry, args };
  const shebang = parseShebang(firstLine(entry));
  if (!shebang) {
    if (extname(entry).toLowerCase() === '.exe') return { file: entry, args };
    throw new Error(`${entry} has no #! line, so nothing says how to run it`);
  }
  const { program } = shebang;
  const file = isAbsolute(program) && !program.startsWith('/') ? program : findOnPath([`${program}.exe`, program]);
  if (!file) throw new Error(`${entry} needs ${program}, which is not on PATH`);
  return { file, args: [...shebang.args, entry, ...args], env: { ...process.env, ...shebang.env } };
}
