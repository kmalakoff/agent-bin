export type Scope = 'project' | 'user';

/** What a copy was found through: a skills folder, Claude Code's or Codex's plugins, or APM's lock. */
export type Installer = 'skills' | 'claude' | 'codex' | 'apm';

export interface WhichOptions {
  /** Where the project walk starts. Default: the current folder. */
  cwd?: string;
  /** Skip the project and look only at the user install. */
  user?: boolean;
  /** Search only this installer. Default: all of them. */
  installer?: Installer;
}

export interface Found {
  command: string;
  /** The file that provides the command: JavaScript, or a script its `#!` line runs. */
  entry: string;
  /** The installed skill or plugin folder whose `agent-bin.json` or `package.json` lists it. */
  folder: string;
  scope: Scope;
  source: Installer;
  /** `version` from the folder's `package.json`, when it has one. */
  version?: string;
  /** What was skipped or could not be read during the lookup. */
  notes: string[];
}
