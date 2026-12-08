// Reads that treat "not there" as an answer and report every other failure as a note.
import { type Dirent, readdirSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { isWindows } from '../constants.ts';

export type Notes = Set<string>;

function absent(error: unknown): boolean {
  const { code } = error as NodeJS.ErrnoException;
  return code === 'ENOENT' || code === 'ENOTDIR';
}

export function readText(path: string, notes: Notes): string | undefined {
  try {
    return readFileSync(path, 'utf8');
  } catch (error) {
    if (!absent(error)) notes.add(`cannot read ${path}: ${(error as NodeJS.ErrnoException).code}`);
    return undefined;
  }
}

/** Entries of a folder, sorted by name so the result does not depend on the file system's order. */
export function list(path: string, notes: Notes): Dirent[] {
  try {
    return readdirSync(path, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1));
  } catch (error) {
    if (!absent(error)) notes.add(`cannot list ${path}: ${(error as NodeJS.ErrnoException).code}`);
    return [];
  }
}

export function isFile(path: string): boolean {
  try {
    return statSync(path).isFile();
  } catch (error) {
    if (absent(error)) return false;
    throw error;
  }
}

export function isFolder(path: string): boolean {
  try {
    return statSync(path).isDirectory();
  } catch (error) {
    if (absent(error)) return false;
    throw error;
  }
}

/** The path with links followed; a path that does not exist is only made absolute. */
export function realPath(path: string): string {
  try {
    // .native also returns the on-disk letter case on Windows and macOS
    return realpathSync.native(path);
  } catch (error) {
    if (absent(error)) return resolve(path);
    throw error;
  }
}

/** A key under which two spellings of one path are equal; Windows paths ignore case. */
export function pathKey(path: string): string {
  const real = realPath(path);
  return isWindows ? real.toLowerCase() : real;
}
