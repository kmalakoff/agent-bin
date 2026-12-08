import { ancestors, type Candidate, type Lookup, projectCandidates, userCandidates, userSkillRoots } from './candidates.ts';
import { INSTALLERS } from './constants.ts';
import { ConflictError, NotFoundError } from './errors.ts';
import { type ClaudePlugin, claudePlugins } from './lib/claude.ts';
import { assertCommandName } from './lib/command.ts';
import type { Notes } from './lib/fs.ts';
import { harnessHomes } from './lib/paths.ts';
import { provides } from './provides.ts';
import type { Found, Installer, Scope, WhichOptions } from './types.ts';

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
 * `cwd` upwards that has one), then the user install. Synchronous; reads files only, and starts no program.
 *
 * @throws NotFoundError when no copy provides it, ConflictError when different copies at one level do.
 */
export function which(command: string, options: WhichOptions = {}): Found {
  assertCommandName(command);
  const { installer } = options;
  if (installer !== undefined && !INSTALLERS.includes(installer)) throw new Error(`not an installer: ${JSON.stringify(installer)}; one of ${INSTALLERS.join(', ')}`);
  const cwd = options.cwd ?? process.cwd();
  const notes: Notes = new Set();
  let rows: ClaudePlugin[] | undefined;
  const claude = () => {
    rows ??= claudePlugins(notes);
    return rows;
  };
  const lookup: Lookup = { notes, claude, only: installer };
  for (const folder of options.user ? [] : ancestors(cwd)) {
    const found = choose(command, projectCandidates(folder, lookup), 'project', `in ${folder}`, notes);
    if (found) return found;
  }
  const found = choose(command, userCandidates(lookup), 'user', 'in the user install', notes);
  if (found) return found;
  const homes = harnessHomes();
  const wanted = (name: Installer) => !installer || installer === name;
  const searched = options.user ? [] : [`project: ${cwd} and each folder above it`];
  if (wanted('skills')) searched.push(`user skills: ${userSkillRoots().join(', ')}`);
  const plugins = [wanted('claude') && `${homes.claudePlugins} (Claude Code)`, wanted('codex') && `${homes.codex} (Codex)`, wanted('apm') && `${homes.apm} (APM)`].filter(Boolean);
  if (plugins.length) searched.push(`user plugins: ${plugins.join(', ')}`);
  throw new NotFoundError(command, searched, [...notes]);
}
