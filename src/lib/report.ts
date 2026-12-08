import { EXIT_ERROR, EXIT_NOT_FOUND } from '../constants.ts';
import { NotFoundError } from '../errors.ts';

export function printNotes(prefix: string, notes: string[]): void {
  for (const note of notes) console.error(`${prefix}: ${note}`);
}

/** Prints a failure to stderr and returns its exit code. */
export function reportError(prefix: string, error: unknown): number {
  console.error(`${prefix}: ${error instanceof Error ? error.message : String(error)}`);
  if (!(error instanceof NotFoundError)) return EXIT_ERROR;
  console.error('looked in:');
  for (const place of error.searched) console.error(`  ${place}`);
  printNotes(prefix, error.notes);
  return EXIT_NOT_FOUND;
}
