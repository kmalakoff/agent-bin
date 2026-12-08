export interface Command {
  usage: string;
  summary: string;
  /** Resolves to the exit code. */
  run: (argv: string[]) => Promise<number>;
}
