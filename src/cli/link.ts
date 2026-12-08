import { parseArgs } from 'node:util';
import { EXIT_OK, NAME } from '../constants.ts';
import { link } from '../link.ts';
import { oneCommand } from './args.ts';
import { LINK_USAGE } from './usage.ts';

export default async function linkCommand(argv: string[]): Promise<number> {
  const { positionals } = parseArgs({ args: argv, allowPositionals: true, options: {} });
  const { launcher, binDir, onPath } = await link(oneCommand(positionals, LINK_USAGE));
  console.log(`linked ${launcher}`);
  if (!onPath) console.log(`${binDir} is not on PATH. Run "${NAME} setup" once, then open a new terminal.`);
  return EXIT_OK;
}
