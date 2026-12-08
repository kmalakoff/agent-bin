import { ancestors, type Candidate, type Lookup, projectCandidates, userCandidates, userSkillRoots } from './candidates.ts';
import { ConflictError, NotFoundError } from './errors.ts';
import { type ClaudePlugin, claudePlugins } from './lib/claude.ts';
import { assertCommandName } from './lib/command.ts';
import type { Notes } from './lib/fs.ts';
import { harnessHomes } from './lib/paths.ts';
import { provides } from './provides.ts';
import type { Found, Scope, WhichOptions } from './types.ts';

/** The one copy at a level that provides the command, or nothing. */
function choose(command: string, candidates: Candidate[], scope: Scope, level: string, notes: Notes): Found | undefined {
  const copies = new Map<string, { found: Found; entry: string }>();
  for (const { folder, source } of candidates) {
    const provider = provides(folder, command, notes);
    if (!provider) continue;
    const { entry, version, fingerprint } = provider;
    // links to one file, and identical copies of one package, are one copy; the first found stands for it
    if ([...copies.values()].some((copy) => copy.entry === entry)) continue;
    if (!copies.has(fingerprint)) copies.set(fingerprint, { entry, found: { command, entry, folder, scope, source, version, notes: [] } });
  }
  const [first, ...rest] = [...copies.values()].map((copy) => copy.found);
  if (rest.length)
    throw new ConflictError(
      command,
      level,
      [first, ...rest].map((found) => found.folder)
    );
  return first && { ...first, notes: [...notes] };
}

/**
 * Finds the installed skill or plugin whose `agent-bin.json` (or `package.json` `bin`) provides `command`: the project first (the nearest folder from
 * `cwd` upwards that has one), then the user install. Synchronous; runs `claude plugin list --json` when `claude` is on PATH.
 *
 * @throws NotFoundError when no copy provides it, ConflictError when different copies at one level do.
 */
export function which(command: string, options: WhichOptions = {}): Found {
  assertCommandName(command);
  const cwd = options.cwd ?? process.cwd();
  const notes: Notes = new Set();
  let rows: ClaudePlugin[] | undefined;
  const lookup: Lookup = {
    notes,
    claude: () => {
      rows ??= claudePlugins(notes);
      return rows;
    },
  };
  const searched: string[] = [];
  if (!options.user) {
    for (const folder of ancestors(cwd)) {
      const found = choose(command, projectCandidates(folder, lookup), 'project', `in ${folder}`, notes);
      if (found) return found;
    }
    searched.push(`project: ${cwd} and each folder above it`);
  }
  const found = choose(command, userCandidates(lookup), 'user', 'in the user install', notes);
  if (found) return found;
  const homes = harnessHomes();
  searched.push(`user skills: ${userSkillRoots().join(', ')}`);
  searched.push(`user plugins: Claude Code, ${homes.codex} (Codex), ${homes.apm} (APM)`);
  throw new NotFoundError(command, searched, [...notes]);
}
