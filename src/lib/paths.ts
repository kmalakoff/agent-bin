import { homedir } from 'node:os';
import { join } from 'node:path';
import { isWindows, NAME } from '../constants.ts';

/** Where launchers go: `~/.local/bin` on every OS. */
export function userBinDir(): string {
  return join(homedir(), '.local', 'bin');
}

/** The folder agent-bin owns, holding the dispatcher the launchers run. */
export function dataDir(): string {
  if (isWindows) return join(process.env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local'), NAME);
  return join(homedir(), '.local', 'share', NAME);
}

/** The homes each harness reads, honouring the variable that moves it. */
export function harnessHomes() {
  const { env } = process;
  const home = homedir();
  // Hermes itself defaults to %LOCALAPPDATA%\hermes on Windows; the installers write ~/.hermes there
  const hermes = env.HERMES_HOME ? [env.HERMES_HOME] : [join(home, '.hermes'), ...(isWindows && env.LOCALAPPDATA ? [join(env.LOCALAPPDATA, 'hermes')] : [])];
  const claude = env.CLAUDE_CONFIG_DIR || join(home, '.claude');
  return {
    home,
    claude,
    claudePlugins: env.CLAUDE_CODE_PLUGIN_CACHE_DIR || join(claude, 'plugins'),
    codex: env.CODEX_HOME || join(home, '.codex'),
    apm: env.APM_HOME || join(home, '.apm'),
    hermes,
  };
}
