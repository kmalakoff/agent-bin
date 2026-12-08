// Lazy registry: `run` and `which` do not load the launcher writer or its dependencies.
import type { Command } from './types.ts';
import { LINK_USAGE, RUN_USAGE, SETUP_USAGE, UNLINK_USAGE, WHICH_USAGE } from './usage.ts';

export const COMMANDS: Record<string, Command> = {
  which: { usage: WHICH_USAGE, summary: 'print the file that provides a command', run: async (argv) => (await import('./which.ts')).default(argv) },
  run: { usage: RUN_USAGE, summary: 'find a command and run it', run: async (argv) => (await import('./run.ts')).default(argv) },
  setup: { usage: SETUP_USAGE, summary: 'put linked commands on your PATH, once', run: async (argv) => (await import('./setup.ts')).default(argv) },
  link: { usage: LINK_USAGE, summary: 'make the command runnable by name', run: async (argv) => (await import('./link.ts')).default(argv) },
  unlink: { usage: UNLINK_USAGE, summary: 'remove that launcher', run: async (argv) => (await import('./unlink.ts')).default(argv) },
};
