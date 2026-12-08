// The package the installers install: a marketplace with one plugin of two skills, published in a git repository, then updated.

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'assert';
import { write } from './account.ts';
import { run } from './spawn.ts';

export const MARKETPLACE = 'agent-bin-test';
export const PLUGIN = 'abf';
/** One skill lists its commands in agent-bin.json; the other has only package.json "bin". */
export const SKILLS = ['abf-neutral', 'abf-npm'];
export const COMMANDS = ['abf-node', 'abf-py', 'abf-npm'];
const REPOSITORY = 'acme/agent-bin-test.git';

const node = (command: string, version: string) => `#!/usr/bin/env node\nconsole.log(JSON.stringify([${JSON.stringify(command)}, ${JSON.stringify(version)}, ...process.argv.slice(2)]));\n`;
const python = (version: string) => `#!/usr/bin/env python3\nimport json, sys\nprint(json.dumps(["abf-py", "${version}", *sys.argv[1:]], separators=(",", ":")))\n`;

/** What a command of the fixture prints. */
export function printed(command: string, version: string, args: string[]): string {
  return `${JSON.stringify([command, version, ...args])}\n`;
}

function writeVersion(source: string, version: string): void {
  const plugin = join(source, 'plugins', PLUGIN);
  write(join(source, '.claude-plugin', 'marketplace.json'), JSON.stringify({ name: MARKETPLACE, owner: { name: 'acme' }, plugins: [{ name: PLUGIN, source: `./plugins/${PLUGIN}` }] }));
  write(join(plugin, '.claude-plugin', 'plugin.json'), JSON.stringify({ name: PLUGIN, version, description: 'agent-bin test plugin', author: { name: 'acme' } }));
  const [neutral, npm] = SKILLS.map((skill) => {
    const folder = join(plugin, 'skills', skill);
    write(join(folder, 'SKILL.md'), `---\nname: ${skill}\ndescription: agent-bin test skill ${skill}.\n---\nTest skill.\n`);
    return folder;
  });
  write(join(neutral, 'agent-bin.json'), JSON.stringify({ bin: { 'abf-node': 'scripts/node.mjs', 'abf-py': 'scripts/py.py' } }));
  write(join(neutral, 'scripts', 'node.mjs'), node('abf-node', version), true);
  write(join(neutral, 'scripts', 'py.py'), python(version), true);
  write(join(npm, 'package.json'), JSON.stringify({ name: 'abf-npm', version, bin: { 'abf-npm': 'scripts/npm.mjs' } }));
  write(join(npm, 'scripts', 'npm.mjs'), node('abf-npm', version), true);
}

export interface Fixture {
  /** The working tree; APM installs the plugin from its folder. */
  source: string;
  plugin: string;
  /** The folder to serve, and the repository's path under it. */
  served: string;
  path: string;
  publish: (version: string) => Promise<void>;
}

export function makeFixture(root: string): Fixture {
  const source = join(root, 'source');
  const served = join(root, 'served');
  const bare = join(served, ...REPOSITORY.split('/'));
  mkdirSync(source, { recursive: true });
  const git = async (...args: string[]) => {
    // line endings stay as written, so a #! line is not followed by a carriage return
    const result = await run('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.test', '-c', 'core.autocrlf=false', ...args], { cwd: source, env: process.env });
    assert.strictEqual(result.status, 0, `git ${args.join(' ')}: ${result.stderr}`);
  };
  let published = false;
  return {
    source,
    plugin: join(source, 'plugins', PLUGIN),
    served,
    path: REPOSITORY,
    publish: async (version) => {
      writeVersion(source, version);
      if (!published) await git('init', '-q', '-b', 'master');
      await git('add', '-A');
      // Windows has no executable bit to record by itself
      await git('update-index', '--chmod=+x', `plugins/${PLUGIN}/skills/abf-neutral/scripts/py.py`);
      await git('commit', '-qm', version);
      if (published) await git('push', '-q', bare, 'master');
      else await git('clone', '-q', '--bare', '.', bare);
      published = true;
    },
  };
}
