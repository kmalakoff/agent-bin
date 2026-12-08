import { parseArgs } from 'node:util';
import { EXIT_OK, NAME } from '../constants.ts';
import { printNotes } from '../lib/report.ts';
import { setup } from '../setup.ts';
import { SETUP_USAGE } from './usage.ts';

export default async function setupCommand(argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({ args: argv, allowPositionals: true, options: { 'dry-run': { type: 'boolean' } } });
  if (positionals.length) throw new Error(`usage: agent-bin ${SETUP_USAGE}`);
  const dryRun = values['dry-run'];
  const { changed, unchanged, addition, warnings } = setup({ dryRun });
  printNotes(NAME, warnings);
  for (const place of unchanged) console.log(`already set up: ${place}`);
  for (const place of changed) console.log(`${dryRun ? 'would add to' : 'added to'} ${place}:\n${addition.trimEnd().replace(/^/gm, '  ')}`);
  if (!dryRun) console.log('New terminals pick up the PATH; this one does not.');
  return EXIT_OK;
}
