// Puts the user bin folder on PATH for the current user, by the rules of `volta setup`. "Volta" lines below cite
// https://github.com/volta-cli/volta/blob/5eedd5fb2f682baceb47a242289111fcd79435a5/src/command/setup.rs

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import writeFileAtomic from 'write-file-atomic';
import { isWindows, NAME } from './constants.ts';
import { isFile } from './lib/fs.ts';
import { userBinDir } from './lib/paths.ts';

export interface SetupResult {
  /** Files, or the Windows user variable, that were changed (with `dryRun`: would be). */
  changed: string[];
  /** Those that already had the folder. */
  unchanged: string[];
  /** The text added to each changed profile, or the folder prepended to the Windows `Path`. */
  addition: string;
  /** What could not be done; the other places were still set up. */
  warnings: string[];
}

const START = `# >>> ${NAME} >>>`;
const END = `# <<< ${NAME} <<<`;
const BLOCK = new RegExp(`${START}\\n[\\s\\S]*?${END}\\n`);

// $HOME rather than the folder's full path (Volta L195-205); the export lines are Volta L207-223
const shBlock = `${START}\nexport PATH="$HOME/.local/bin:$PATH"\n${END}\n`;
const fishBlock = `${START}\nset -gx PATH "$HOME/.local/bin" $PATH\n${END}\n`;
const blockFor = (file: string) => (file.endsWith('.fish') ? fishBlock : shBlock);

/**
 * The profile files Volta edits (L93-177). A listed file that does not exist is created (L93-95). Volta's one early exit, when
 * VOLTA_HOME is set and on PATH (L45-56), has no counterpart: there is no variable here that only setup writes.
 */
export function profiles(home: string, env: NodeJS.ProcessEnv): { files: string[]; warnings: string[] } {
  const shell = env.SHELL ?? '';
  const warnings: string[] = [];
  // always ~/.profile, and $PROFILE when set (L99-107)
  const files = [join(home, '.profile')];
  if (env.PROFILE) files.push(env.PROFILE);
  // zsh: .zshenv when zsh is the shell or the file exists, else an existing .zshrc (L116-133)
  const zdotdir = env.ZDOTDIR || home;
  const zshenv = join(zdotdir, '.zshenv');
  const zshrc = join(zdotdir, '.zshrc');
  if (shell.includes('zsh') || isFile(zshenv)) files.push(zshenv);
  else if (isFile(zshrc)) files.push(zshrc);
  // bash: only files that exist, since a new one can stop ~/.profile from being read (L136-168)
  const bash = [join(home, '.bashrc'), join(home, '.bash_profile')].filter(isFile);
  files.push(...bash);
  if (shell.includes('bash') && !bash.length) {
    const suggested = process.platform === 'darwin' ? '~/.bash_profile' : '~/.bashrc';
    warnings.push(`you use bash and have no bash profile; if linked commands are not found, create ${suggested} and run "${NAME} setup" again`);
  }
  // fish (L170-176)
  const fish = join(home, '.config', 'fish', 'config.fish');
  if (shell.includes('fish') || isFile(fish)) files.push(fish);
  return { files: [...new Set(files)], warnings };
}

/** `contents` with exactly one current block: an old one is replaced where it is, otherwise it goes at the end. */
export function withBlock(contents: string, block: string): string {
  if (BLOCK.test(contents)) return contents.replace(BLOCK, () => block);
  const separator = contents === '' || contents.endsWith('\n') ? '' : '\n';
  return `${contents}${separator}${block}`;
}

export function setupProfiles(home: string, env: NodeJS.ProcessEnv, dryRun: boolean): SetupResult {
  const { files, warnings } = profiles(home, env);
  const result: SetupResult = { changed: [], unchanged: [], addition: shBlock, warnings };
  for (const file of files) {
    // a file that cannot be changed is reported and the others still are (L61-80)
    try {
      const contents = isFile(file) ? readFileSync(file, 'utf8') : '';
      const next = withBlock(contents, blockFor(file));
      if (next === contents) result.unchanged.push(file);
      else {
        // write-file-atomic follows a symlinked profile and keeps its mode
        if (!dryRun) writeFileAtomic.sync(file, next);
        result.changed.push(file);
      }
    } catch (error) {
      warnings.push(`could not change ${file}: ${(error as Error).message}`);
    }
  }
  // none written at all is a failure (L82-90)
  if (!result.changed.length && !result.unchanged.length) throw new Error(`no shell profile could be changed:\n  ${warnings.join('\n  ')}\nAdd to your profile:\n  export PATH="$HOME/.local/bin:$PATH"`);
  return result;
}

// Volta prepends to the user Path unless it already contains the folder (L236-264). It writes with `setx`, which cuts a value
// at 1024 characters, so the registry is written here: whole value, same type, %VARIABLES% left unexpanded.
// Setting a user variable (here: removing one that does not exist) tells running programs the environment changed.
const WINDOWS_SCRIPT = `
$ErrorActionPreference = 'Stop'
$key = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Environment', $true)
$path = $key.GetValue('Path', $null, 'DoNotExpandEnvironmentNames')
if ($null -eq $path) { throw 'cannot read the user Path environment variable' }
if ($path.Contains($env:AGENT_BIN_DIR)) { 'unchanged'; exit }
if ($env:AGENT_BIN_DRY_RUN -ne '1') {
  $key.SetValue('Path', $env:AGENT_BIN_DIR + ';' + $path, $key.GetValueKind('Path'))
  [Environment]::SetEnvironmentVariable('AGENT_BIN_SETUP', $null, 'User')
}
'changed'
`;

function setupWindows(folder: string, dryRun: boolean): SetupResult {
  // by full path, so nothing on PATH or in the current folder stands in for it
  const powershell = join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const env = { ...process.env, AGENT_BIN_DIR: folder, AGENT_BIN_DRY_RUN: dryRun ? '1' : '' };
  const output = execFileSync(powershell, ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(WINDOWS_SCRIPT, 'utf16le').toString('base64')], { env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const name = 'the user Path environment variable';
  const changed = output.trim() === 'changed';
  return { changed: changed ? [name] : [], unchanged: changed ? [] : [name], addition: folder, warnings: [] };
}

export function setup({ dryRun = false }: { dryRun?: boolean } = {}): SetupResult {
  return isWindows ? setupWindows(userBinDir(), dryRun) : setupProfiles(homedir(), process.env, dryRun);
}
