import { NAME } from '../constants.ts';
import { printNotes } from '../lib/report.ts';
import { runEntry } from '../lib/run.ts';
import { which } from '../which.ts';
import { RUN_USAGE } from './usage.ts';

// everything after the command name is the command's own, so nothing here is parsed
export default async function runCommand(argv: string[]): Promise<number> {
  const [command, ...args] = argv;
  if (command === undefined || command.startsWith('-')) throw new Error(`usage: agent-bin ${RUN_USAGE}`);
  const found = which(command);
  printNotes(NAME, found.notes);
  return runEntry(found.entry, args);
}
