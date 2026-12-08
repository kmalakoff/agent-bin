import spawn from 'cross-spawn-cb';

/** What a command printed and exited with; a non-zero exit is a result here, not an error. */
export interface Result {
  status: number;
  stdout: string;
  stderr: string;
}

export interface RunOptions {
  cwd: string;
  env: NodeJS.ProcessEnv;
  input?: string;
}

/** Runs a command to its end. Asynchronous, so a server in this process can answer it. */
export function run(command: string, args: string[], { cwd, env, input = '' }: RunOptions): Promise<Result> {
  return new Promise((resolve, reject) => {
    // crossSpawn is spawn with Windows .cmd handling, returning the child
    const child = spawn.crossSpawn(command, args, { cwd, env, stdio: 'pipe' });
    let stdout = '';
    let stderr = '';
    child.stdout?.setEncoding('utf8').on('data', (chunk) => (stdout += chunk));
    child.stderr?.setEncoding('utf8').on('data', (chunk) => (stderr += chunk));
    child.on('error', reject);
    child.on('close', (status, signal) => {
      if (status === null) reject(new Error(`${command} ended by ${signal}: ${stderr}`));
      else resolve({ status, stdout: stdout.replace(/\r\n/g, '\n'), stderr: stderr.replace(/\r\n/g, '\n') });
    });
    child.stdin?.end(input);
  });
}
