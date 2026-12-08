import { copyFileSync, existsSync, mkdirSync, symlinkSync } from 'node:fs';
import { delimiter, dirname, join } from 'node:path';

const holdsClaude = (folder: string) => ['claude', 'claude.exe', 'claude.cmd'].some((name) => existsSync(join(folder, name)));

/**
 * This machine's PATH without the folders that hold `claude`, for suites that must not read its plugins. The running Node comes
 * first (a version manager's shim would read the moved home); when it shares a folder with `claude`, it is linked under `root`.
 */
export function withoutClaude(root: string): string {
  let node = dirname(process.execPath);
  if (holdsClaude(node)) {
    node = join(root, 'node-bin');
    mkdirSync(node, { recursive: true });
    const windows = process.platform === 'win32';
    const target = join(node, windows ? 'node.exe' : 'node');
    if (!existsSync(target)) (windows ? copyFileSync : symlinkSync)(process.execPath, target);
  }
  const rest = (process.env.PATH ?? '').split(delimiter).filter((folder) => !holdsClaude(folder));
  return [node, ...rest].join(delimiter);
}
