// What a linked command runs. `link` copies this build to agent-bin's own folder, so it imports Node built-ins and siblings only.
import { reportError } from './lib/report.ts';
import { runEntry } from './lib/run.ts';
import { which } from './which.ts';

export default async function dispatch(command: string, args: string[]): Promise<void> {
  try {
    process.exitCode = await runEntry(which(command).entry, args);
  } catch (error) {
    process.exitCode = reportError(command, error);
  }
}
