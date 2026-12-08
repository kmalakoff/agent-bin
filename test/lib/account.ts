// A disposable home and the folders under it, as real files.
// In the system temp directory, not .tmp/: the lookup walks up from the current folder, so nothing of this repository may be above it.

import { chmodSync, mkdirSync, mkdtempSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { safeRmSync } from 'fs-remove-compat';

export interface Account {
  root: string;
  home: string;
  project: string;
  remove: () => void;
}

export function makeAccount(prefix: string): Account {
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), `agent-bin-${prefix}-`)));
  const home = join(root, 'home');
  const project = join(root, 'project');
  mkdirSync(home);
  mkdirSync(project);
  return { root, home, project, remove: () => safeRmSync(root, { recursive: true, force: true }) };
}

/** The variables that decide where things are found, moved into the account. PATH is `path`, then `base`. */
export function environment(home: string, path: string[] = [], base: string = process.env.PATH ?? ''): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (!/^(path|claude.*|anthropic.*|codex.*|hermes_home|apm_.*|xdg_.*|profile|zdotdir)$/i.test(key)) env[key] = value;
  }
  return Object.assign(env, {
    PATH: [...path, base].filter(Boolean).join(delimiter),
    HOME: home,
    USERPROFILE: home,
    APPDATA: join(home, 'AppData', 'Roaming'),
    LOCALAPPDATA: join(home, 'AppData', 'Local'),
  });
}

/** Makes `process.env` equal `env` until the returned function is called. */
export function useEnvironment(env: NodeJS.ProcessEnv): () => void {
  const before = { ...process.env };
  const apply = (next: NodeJS.ProcessEnv) => {
    for (const key of Object.keys(process.env)) delete process.env[key];
    Object.assign(process.env, next);
  };
  apply(env);
  return () => apply(before);
}

export function write(file: string, content: string, executable = false): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
  if (executable) chmodSync(file, 0o755);
}

export interface Skill {
  /** `package.json`; omitted when undefined. */
  packageJson?: object;
  agentBin?: object | string;
  files?: Record<string, string>;
}

/** Writes an installed skill folder `<skills>/<name>` and returns it. */
export function writeSkill(skills: string, name: string, { packageJson, agentBin, files = {} }: Skill): string {
  const folder = join(skills, name);
  write(join(folder, 'SKILL.md'), `---\nname: ${name}\ndescription: test skill\n---\n`);
  if (packageJson) write(join(folder, 'package.json'), JSON.stringify(packageJson));
  if (agentBin) write(join(folder, 'agent-bin.json'), typeof agentBin === 'string' ? agentBin : JSON.stringify(agentBin));
  for (const [file, content] of Object.entries(files)) write(join(folder, file), content, true);
  return folder;
}

/** Writes Claude Code's install record, in the shape Claude Code 2.1 writes it. */
export function claudeRecord(home: string, rows: { installPath: string; scope: string; projectPath?: string }[]): void {
  write(join(home, '.claude', 'plugins', 'installed_plugins.json'), JSON.stringify({ version: 2, plugins: rows.length ? { 'alpha@market': rows } : {} }));
}

/** A skill whose `hi` command prints `says`. */
export function hiSkill(skills: string, name: string, says: string): string {
  return writeSkill(skills, name, { packageJson: { name, bin: { hi: 'hi.mjs' } }, files: { 'hi.mjs': `console.log(${JSON.stringify(says)});\n` } });
}
