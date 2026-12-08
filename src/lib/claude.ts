// Claude Code's own list of installed plugins: the only record of each plugin's scope and current version folder.
import { execFileSync, execSync } from 'node:child_process';
import { isWindows } from '../constants.ts';
import { findOnPath } from './findOnPath.ts';
import type { Notes } from './fs.ts';

export interface ClaudePlugin {
  installPath: string;
  /** Set for a project or local install; a user or managed install has none. */
  projectPath?: string;
}

export const CLAUDE_MISSING = 'claude is not on PATH: Claude Code plugins were not searched';

export function claudePlugins(notes: Notes): ClaudePlugin[] {
  const bin = findOnPath(isWindows ? ['claude.exe', 'claude.cmd'] : ['claude']);
  if (!bin) {
    notes.add(CLAUDE_MISSING);
    return [];
  }
  const options = { encoding: 'utf8' as const, maxBuffer: Number.POSITIVE_INFINITY, stdio: ['ignore', 'pipe', 'pipe'] as ['ignore', 'pipe', 'pipe'] };
  try {
    // Node starts a .cmd file only through a shell, which then needs the path quoted
    const output = bin.endsWith('.cmd') ? execSync(`"${bin}" plugin list --json`, options) : execFileSync(bin, ['plugin', 'list', '--json'], options);
    const rows = JSON.parse(output) as Partial<ClaudePlugin>[];
    // built-in plugins have no installPath
    return rows.filter((row): row is ClaudePlugin => typeof row.installPath === 'string');
  } catch (error) {
    notes.add(`claude plugin list --json failed, Claude Code plugins were not searched: ${(error as Error).message.split('\n')[0]}`);
    return [];
  }
}
