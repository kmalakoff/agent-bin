export type Scope = 'project' | 'user';

/** The record that led to the copy: a skill folder, or what lists the plugin or package. */
export type Source = 'skill-folder' | 'claude-plugin' | 'codex-plugin' | 'apm';

export interface WhichOptions {
  /** Where the project walk starts. Default: the current folder. */
  cwd?: string;
  /** Skip the project and look only at the user install. */
  user?: boolean;
}

export interface Found {
  command: string;
  /** The file that provides the command: JavaScript, or a script its `#!` line runs. */
  entry: string;
  /** The installed skill or plugin folder whose `agent-bin.json` or `package.json` lists it. */
  folder: string;
  scope: Scope;
  source: Source;
  /** `version` from the folder's `package.json`, when it has one. */
  version?: string;
  /** What was skipped or could not be read during the lookup. */
  notes: string[];
}
