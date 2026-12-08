import { parseArgs } from 'node:util';
import { EXIT_NOT_FOUND, EXIT_OK, NAME } from '../constants.ts';
import { userBinDir } from '../lib/paths.ts';
import { unlink } from '../link.ts';
import { oneCommand } from './args.ts';
import { UNLINK_USAGE } from './usage.ts';

export default async function unlinkCommand(argv: string[]): Promise<number> {
  const { positionals } = parseArgs({ args: argv, allowPositionals: true, options: {} });
  const command = oneCommand(positionals, UNLINK_USAGE);
  const removed = unlink(command);
  if (!removed.length) {
    console.error(`${NAME}: "${command}" is not linked in ${userBinDir()}`);
    return EXIT_NOT_FOUND;
  }
  for (const file of removed) console.log(`removed ${file}`);
  return EXIT_OK;
}
