// Runs an entry as if it had been started directly: same arguments, stdio, signals and exit code.
import { spawn } from 'node:child_process';
import { constants } from 'node:os';
import { invocation } from './invocation.ts';

/** Why a script could not be started, in the words that fix it. */
function startError(entry: string, error: NodeJS.ErrnoException): Error {
  if (error.code === 'EACCES') return new Error(`${entry} is not executable`);
  if (error.code === 'ENOENT') return new Error(`cannot start ${entry}: the interpreter its #! line names is not installed (or the line ends in CRLF)`);
  return error;
}

export function runEntry(entry: string, args: string[]): Promise<number> {
  return new Promise((resolve, reject) => {
    const { file, args: argv, env } = invocation(entry, args);
    const child = spawn(file, argv, { stdio: 'inherit', env });
    // a terminal sends Ctrl+C and Ctrl+\ to the child too: wait for it. Other signals reach only this process.
    const wait = () => {};
    const forward = (signal: NodeJS.Signals) => child.kill(signal);
    const handlers: [NodeJS.Signals, (signal: NodeJS.Signals) => void][] = [
      ['SIGINT', wait],
      ['SIGQUIT', wait],
      ['SIGTERM', forward],
      ['SIGHUP', forward],
    ];
    for (const [signal, handler] of handlers) process.on(signal, handler);
    const release = () => {
      for (const [signal, handler] of handlers) process.removeListener(signal, handler);
    };
    child.on('error', (error) => {
      release();
      reject(startError(entry, error));
    });
    child.on('exit', (code, signal) => {
      release();
      if (signal) process.kill(process.pid, signal);
      resolve(code ?? 128 + (signal ? constants.signals[signal] : 0));
    });
  });
}
