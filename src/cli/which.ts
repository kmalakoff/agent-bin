import { parseArgs } from 'node:util';
import { EXIT_OK, NAME } from '../constants.ts';
import { printNotes } from '../lib/report.ts';
import { which } from '../which.ts';
import { oneCommand } from './args.ts';
import { WHICH_USAGE } from './usage.ts';

export default async function whichCommand(argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({ args: argv, allowPositionals: true, options: { user: { type: 'boolean' }, json: { type: 'boolean' } } });
  const found = which(oneCommand(positionals, WHICH_USAGE), { user: values.user });
  if (values.json) console.log(JSON.stringify(found, null, 2));
  else console.log(found.entry);
  printNotes(NAME, found.notes);
  return EXIT_OK;
}
