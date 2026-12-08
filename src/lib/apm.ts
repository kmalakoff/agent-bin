// The two fields needed from apm.lock.yaml. A line reader, so the copied dispatcher needs no node_modules.
import { basename, dirname, resolve } from 'node:path';
import { type Notes, readText } from './fs.ts';

export interface ApmCopies {
  /** Deployed skill folders. */
  skills: string[];
  /** Native plugin folders. */
  plugins: string[];
}

function unquote(value: string): string {
  return value.trim().replace(/^(['"])(.*)\1$/, '$2');
}

/** Folders a lock records; relative paths are relative to `base`. A missing lock records none. */
export function apmCopies(lockFile: string, base: string, notes: Notes): ApmCopies {
  const copies: ApmCopies = { skills: [], plugins: [] };
  const text = readText(lockFile, notes);
  if (text === undefined) return copies;
  let section = '';
  let field = '';
  for (const line of text.split(/\r?\n/)) {
    const top = line.match(/^(\w+):/);
    if (top) {
      section = top[1];
      continue;
    }
    if (section !== 'dependencies') continue;
    const key = line.match(/^(?:- | {2})(\w+):/);
    if (key) {
      field = key[1];
      continue;
    }
    if (field === 'deployed_files') {
      const item = line.match(/^ {2}- (.*)$/);
      if (item && basename(unquote(item[1])) === 'SKILL.md') copies.skills.push(dirname(resolve(base, unquote(item[1]))));
    } else if (field === 'native_plugin') {
      const root = line.match(/^ {4}root: (.*)$/);
      if (root) copies.plugins.push(resolve(base, unquote(root[1])));
    }
  }
  return copies;
}
