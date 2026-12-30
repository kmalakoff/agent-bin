import { delimiter, isAbsolute, join } from 'node:path';
import { isFile } from './fs.ts';

/** The first of `names` in a PATH folder. Relative PATH entries are ignored, so a project cannot supply the program. */
export function findOnPath(names: string[]): string | undefined {
  for (const folder of (process.env.PATH ?? '').split(delimiter)) {
    if (!isAbsolute(folder)) continue;
    const found = names.map((name) => join(folder, name)).find(isFile);
    if (found) return found;
  }
  return undefined;
}
