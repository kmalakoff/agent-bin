/** A command name that is safe as a file name on every OS. */
export function assertCommandName(command: string): void {
  if (!/^[A-Za-z0-9_][A-Za-z0-9._-]*$/.test(command)) throw new Error(`not a command name: ${JSON.stringify(command)}`);
}
