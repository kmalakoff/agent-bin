/** The one positional a command takes. */
export function oneCommand(positionals: string[], usage: string): string {
  if (positionals.length !== 1) throw new Error(`usage: agent-bin ${usage}`);
  return positionals[0];
}
