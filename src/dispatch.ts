// What a linked command runs. `link` copies this build to agent-bin's own folder, so it imports Node built-ins and siblings only.
import { reportError } from './lib/report.ts';
import { runEntry } from './lib/run.ts';
import type { Source } from './types.ts';
import { whichLinked } from './which.ts';

// a launcher from agent-bin 0.1.0 passes no source
export default async function dispatch(command: string, args: string[], source?: Source): Promise<void> {
  try {
    process.exitCode = await runEntry(whichLinked(command, source).entry, args);
  } catch (error) {
    process.exitCode = reportError(command, error);
  }
}
