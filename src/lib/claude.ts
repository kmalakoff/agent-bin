// Claude Code's record of installed plugins, read directly: starting `claude plugin list` costs hundreds of milliseconds.
// https://code.claude.com/docs/en/plugins/loading names the file, its location and `scope`, `installPath`, `version`.
import { join } from 'node:path';
import { type Notes, readText } from './fs.ts';
import { harnessHomes } from './paths.ts';

export interface ClaudePlugin {
  installPath: string;
  /** Set for a project or local install; a user or managed install has none. */
  projectPath?: string;
}

/** Every install the record lists; none when there is no record. A record this cannot read is reported as a note. */
export function claudePlugins(notes: Notes): ClaudePlugin[] {
  const file = join(harnessHomes().claudePlugins, 'installed_plugins.json');
  const text = readText(file, notes);
  if (text === undefined) return [];
  try {
    const { version, plugins } = JSON.parse(text) as { version?: unknown; plugins?: Record<string, Partial<ClaudePlugin>[]> };
    if (version !== 2 || !plugins) throw new Error(`unknown format, version ${JSON.stringify(version)}`);
    return Object.values(plugins)
      .flat()
      .filter((row): row is ClaudePlugin => typeof row.installPath === 'string');
  } catch (error) {
    notes.add(`Claude Code plugins were not searched, cannot use ${file}: ${(error as Error).message}`);
    return [];
  }
}
