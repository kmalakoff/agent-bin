export const NAME = 'agent-bin';

export const EXIT_OK = 0;
/** Not found, or nothing to unlink. */
export const EXIT_NOT_FOUND = 1;
/** Bad usage, a conflict, a file agent-bin did not write, or any other failure. */
export const EXIT_ERROR = 2;

export const isWindows = process.platform === 'win32' || /^(msys|cygwin)$/.test(process.env.OSTYPE ?? '');

/** The folders whose `skills/` the installers and harnesses write, in a project and in the home folder. Order breaks ties. */
export const HARNESS_FOLDERS = ['.agents', '.claude', '.hermes', '.cursor', '.codex'];

/** Names that cannot be linked: the launcher runs `node`, and a `claude` launcher would stand in for Claude Code. */
export const RESERVED_COMMANDS = [NAME, 'node', 'claude'];

export const INSTALLERS = ['skills', 'claude', 'codex', 'apm'] as const;

/** Lists a folder's commands for any language; without it, `package.json` is read. */
export const MANIFEST = 'agent-bin.json';
/** Entries run with agent-bin's own Node; any other runs by its `#!` line. */
export const NODE_EXTENSIONS = ['.js', '.mjs', '.cjs'];
