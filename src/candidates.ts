// Every installed skill and plugin folder at one level: a project folder, or the user install.
import { dirname, join } from 'node:path';
import { HARNESS_FOLDERS } from './constants.ts';
import { apmCopies } from './lib/apm.ts';
import type { ClaudePlugin } from './lib/claude.ts';
import { isFile, isFolder, list, type Notes, pathKey, realPath } from './lib/fs.ts';
import { harnessHomes } from './lib/paths.ts';
import type { Installer } from './types.ts';

export interface Candidate {
  folder: string;
  source: Installer;
}

export interface Lookup {
  notes: Notes;
  claude: () => ClaudePlugin[];
  /** Look only through this installer; the others are not read. */
  only?: Installer;
}

const wants = ({ only }: Lookup, installer: Installer) => only === undefined || only === installer;

function isSkill(folder: string): boolean {
  return isFile(join(folder, 'SKILL.md'));
}

/** Skill folders in a `skills/` root; Hermes also allows category folders in between. */
function skillsIn(root: string, nested: boolean, notes: Notes): string[] {
  const found: string[] = [];
  for (const entry of list(root, notes)) {
    const folder = join(root, entry.name);
    // a link (or a Windows junction) to a skill folder counts
    if (entry.name === 'node_modules' || !(entry.isDirectory() || entry.isSymbolicLink()) || !isFolder(folder)) continue;
    if (isSkill(folder)) found.push(folder);
    else if (nested && entry.isDirectory()) found.push(...skillsIn(folder, true, notes));
  }
  return found;
}

/** A plugin folder carries commands in its own `package.json` or in a skill's. */
function plugin(folder: string, source: Installer, notes: Notes): Candidate[] {
  return [folder, ...skillsIn(join(folder, 'skills'), false, notes)].map((found) => ({ folder: found, source }));
}

/** Plugins Claude Code loads from a skills folder (`<name>@skills-dir`); its install record does not list them. */
function skillsDirPlugins(root: string, notes: Notes): Candidate[] {
  return list(root, notes)
    .map((entry) => join(root, entry.name))
    .filter((folder) => isFile(join(folder, '.claude-plugin', 'plugin.json')))
    .flatMap((folder) => plugin(folder, 'claude', notes));
}

function fromApm(lockFile: string, base: string, notes: Notes): Candidate[] {
  const copies = apmCopies(lockFile, base, notes);
  return [...copies.skills.filter(isSkill).map((folder) => ({ folder, source: 'apm' as const })), ...copies.plugins.flatMap((folder) => plugin(folder, 'apm', notes))];
}

/** The `skills/` roots of the user install. */
export function userSkillRoots(): string[] {
  const homes = harnessHomes();
  return [join(homes.home, '.agents'), homes.claude, ...homes.hermes, join(homes.home, '.cursor'), homes.codex].map((folder) => join(folder, 'skills'));
}

export function projectCandidates(folder: string, lookup: Lookup): Candidate[] {
  const { notes, claude } = lookup;
  const homes = harnessHomes();
  // walking up from a folder under home passes home itself, whose folders are the user install
  const userRoots = new Set([...userSkillRoots(), ...HARNESS_FOLDERS.map((name) => join(homes.home, name, 'skills'))].map(pathKey));
  const found: Candidate[] = [];
  for (const name of wants(lookup, 'skills') ? HARNESS_FOLDERS : []) {
    const root = join(folder, name, 'skills');
    if (userRoots.has(pathKey(root))) continue;
    found.push(...skillsIn(root, name === '.hermes', notes).map((skill) => ({ folder: skill, source: 'skills' as const })));
  }
  if (wants(lookup, 'apm') && pathKey(folder) !== pathKey(homes.home) && pathKey(folder) !== pathKey(homes.apm)) found.push(...fromApm(join(folder, 'apm.lock.yaml'), folder, notes));
  if (wants(lookup, 'claude')) {
    for (const row of claude()) if (row.projectPath && pathKey(row.projectPath) === pathKey(folder)) found.push(...plugin(row.installPath, 'claude', notes));
    const root = join(folder, '.claude', 'skills');
    if (!userRoots.has(pathKey(root))) found.push(...skillsDirPlugins(root, notes));
  }
  return found;
}

export function userCandidates(lookup: Lookup): Candidate[] {
  const { notes, claude } = lookup;
  const homes = harnessHomes();
  const found: Candidate[] = [];
  for (const root of wants(lookup, 'skills') ? userSkillRoots() : []) {
    const nested = homes.hermes.some((hermes) => root === join(hermes, 'skills'));
    found.push(...skillsIn(root, nested, notes).map((folder) => ({ folder, source: 'skills' as const })));
  }
  if (wants(lookup, 'claude')) {
    for (const row of claude()) if (!row.projectPath) found.push(...plugin(row.installPath, 'claude', notes));
    found.push(...skillsDirPlugins(join(homes.claude, 'skills'), notes));
  }
  const cache = join(homes.codex, 'plugins', 'cache');
  for (const market of wants(lookup, 'codex') ? list(cache, notes) : []) {
    for (const name of list(join(cache, market.name), notes)) {
      for (const version of list(join(cache, market.name, name.name), notes)) {
        if (version.isDirectory()) found.push(...plugin(join(cache, market.name, name.name, version.name), 'codex', notes));
      }
    }
  }
  if (wants(lookup, 'apm')) found.push(...fromApm(join(homes.apm, 'apm.lock.yaml'), homes.home, notes));
  return found;
}

/** `start` and each folder above it. */
export function ancestors(start: string): string[] {
  const folders = [realPath(start)];
  while (dirname(folders[folders.length - 1]) !== folders[folders.length - 1]) folders.push(dirname(folders[folders.length - 1]));
  return folders;
}
