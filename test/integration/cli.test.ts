// The built CLI and the launchers it writes, run as real processes over real folders. Needs python3 on PATH.

import { existsSync, readFileSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'assert';
import { CLAUDE_MISSING } from '../../src/lib/claude.ts';
import { type Account, environment, hiSkill, makeAccount, write, writeSkill } from '../lib/account.ts';
import { withoutClaude } from '../lib/path.ts';
import { run } from '../lib/spawn.ts';

const cli = join(process.cwd(), 'bin', 'cli.js');

// prints what it was given and exits with the number after --exit
const NODE_COMMAND = `#!/usr/bin/env node
import { readFileSync } from 'node:fs';
const args = process.argv.slice(2);
console.log(JSON.stringify({ says: 'VERSION', args, cwd: process.cwd(), input: readFileSync(0, 'utf8') }));
console.error('on stderr');
process.exit(args[0] === '--exit' ? Number(args[1]) : 0);
`;
const PYTHON_COMMAND = `#!/usr/bin/env python3
import json, os, sys
print(json.dumps({"says": "python", "args": sys.argv[1:], "cwd": os.getcwd(), "input": sys.stdin.read()}))
sys.exit(int(sys.argv[2]) if sys.argv[1:2] == ["--exit"] else 0)
`;

describe('agent-bin CLI', () => {
  let account: Account;
  let env: NodeJS.ProcessEnv;
  let bin = '';
  const agentBin = (args: string[], cwd = account.project, input = '') => run(process.execPath, [cli, ...args], { cwd, env, input });
  const install = (skills: string, version: string) =>
    writeSkill(skills, 'alpha', {
      packageJson: { name: 'alpha', version },
      agentBin: { bin: { 'ab-node': 'scripts/node.mjs', 'ab-py': 'scripts/py.py' } },
      files: { 'scripts/node.mjs': NODE_COMMAND.replace('VERSION', version), 'scripts/py.py': PYTHON_COMMAND },
    });

  before(() => {
    account = makeAccount('cli');
    bin = join(account.home, '.local', 'bin');
    env = environment(account.home, [], withoutClaude(account.root));
    install(join(account.home, '.agents', 'skills'), '1.0.0');
  });
  after(() => account.remove());

  it('which prints the entry, and --json the record; both say Claude Code plugins were skipped', async () => {
    const entry = join(account.home, '.agents', 'skills', 'alpha', 'scripts', 'node.mjs');
    const plain = await agentBin(['which', 'ab-node']);
    assert.deepStrictEqual([plain.status, plain.stdout], [0, `${entry}\n`], plain.stderr);
    assert.ok(plain.stderr.includes(CLAUDE_MISSING));
    const json = await agentBin(['which', 'ab-node', '--json', '--user']);
    const found = JSON.parse(json.stdout);
    assert.deepStrictEqual([found.entry, found.scope, found.version, found.source], [entry, 'user', '1.0.0', 'skill-folder']);
  });

  it('which exits 1 for an unknown command, saying where it looked', async () => {
    const result = await agentBin(['which', 'ab-nothing']);
    assert.strictEqual(result.status, 1);
    assert.strictEqual(result.stdout, '');
    assert.ok(result.stderr.includes('looked in:'), result.stderr);
    assert.ok(result.stderr.includes(account.project), result.stderr);
  });

  for (const [command, says] of [
    ['ab-node', '1.0.0'],
    ['ab-py', 'python'],
  ]) {
    it(`run ${command} passes arguments, flags, stdin, the current folder and the exit code through`, async () => {
      const result = await agentBin(['run', command, '--exit', '7', '--help', 'two words'], account.project, 'piped');
      assert.strictEqual(result.status, 7, result.stderr);
      assert.deepStrictEqual(JSON.parse(result.stdout), { says, args: ['--exit', '7', '--help', 'two words'], cwd: account.project, input: 'piped' });
    });
  }

  it("run adds nothing to the command's own output", async () => {
    assert.strictEqual((await agentBin(['run', 'ab-node'])).stderr, 'on stderr\n');
  });

  it('bad usage exits 2', async () => {
    for (const args of [[], ['nothing'], ['which'], ['run'], ['link', 'a', 'b'], ['link', 'node'], ['setup', 'now']]) assert.strictEqual((await agentBin(args)).status, 2, args.join(' '));
  });

  it('setup --dry-run says what it would change and changes nothing', async () => {
    const profile = join(account.home, '.profile');
    write(profile, '# mine\n');
    const result = await agentBin(['setup', '--dry-run']);
    assert.strictEqual(result.status, 0, result.stderr);
    assert.ok(result.stdout.startsWith('would add to ') || result.stdout.startsWith('already set up: '), result.stdout);
    assert.strictEqual(readFileSync(profile, 'utf8'), '# mine\n');
  });

  it('link writes launchers that run by name from any folder, and names setup when the folder is not on PATH', async () => {
    const linked = await agentBin(['link', 'ab-node']);
    assert.strictEqual(linked.status, 0, linked.stderr);
    assert.ok(linked.stdout.includes('is not on PATH. Run "agent-bin setup"'), linked.stdout);
    for (const file of ['ab-node', 'ab-node.cmd', 'ab-node.ps1']) assert.ok(existsSync(join(bin, file)), file);
    assert.strictEqual((await agentBin(['link', 'ab-py'])).status, 0);

    env = environment(account.home, [bin], withoutClaude(account.root));
    const again = await agentBin(['link', 'ab-node']);
    assert.ok(!again.stdout.includes('is not on PATH'), again.stdout);

    for (const [command, says] of [
      ['ab-node', '1.0.0'],
      ['ab-py', 'python'],
    ]) {
      const result = await run(command, ['--exit', '3', 'two words'], { cwd: account.project, env, input: 'piped' });
      assert.strictEqual(result.status, 3, result.stderr);
      assert.deepStrictEqual(JSON.parse(result.stdout), { says, args: ['--exit', '3', 'two words'], cwd: account.project, input: 'piped' });
    }
  });

  it('a linked command takes the project copy where there is one, and follows an update', async () => {
    const says = async () => JSON.parse((await run('ab-node', [], { cwd: account.project, env })).stdout).says;
    install(join(account.project, '.claude', 'skills'), '2.0.0');
    assert.strictEqual(await says(), '2.0.0');
    install(join(account.project, '.claude', 'skills'), '3.0.0');
    assert.strictEqual(await says(), '3.0.0');
  });

  it('a linked command reports a missing package itself, with exit 1', async () => {
    assert.strictEqual((await agentBin(['link', 'ab-nothing'])).status, 0);
    const result = await run('ab-nothing', [], { cwd: account.project, env });
    assert.strictEqual(result.status, 1);
    assert.ok(result.stderr.startsWith('ab-nothing: no installed skill or plugin provides "ab-nothing"'), result.stderr);
  });

  it('unlink removes the launchers, then reports there are none', async () => {
    assert.strictEqual((await agentBin(['unlink', 'ab-node'])).status, 0);
    for (const file of ['ab-node', 'ab-node.cmd', 'ab-node.ps1']) assert.ok(!existsSync(join(bin, file)), file);
    assert.strictEqual((await agentBin(['unlink', 'ab-node'])).status, 1);
  });

  for (const file of ['mine', 'mine.cmd', 'mine.ps1']) {
    it(`link and unlink leave a ${file} they did not write, and write nothing beside it`, async () => {
      const files = ['mine', 'mine.cmd', 'mine.ps1'].map((name) => join(bin, name));
      writeFileSync(join(bin, file), 'my own\n');
      for (const command of ['link', 'unlink']) {
        const result = await agentBin([command, 'mine']);
        assert.strictEqual(result.status, 2);
        assert.ok(result.stderr.includes('was not written by agent-bin'), result.stderr);
      }
      assert.deepStrictEqual(files.filter(existsSync), [join(bin, file)]);
      assert.strictEqual(readFileSync(join(bin, file), 'utf8'), 'my own\n');
      unlinkSync(join(bin, file));
    });
  }
});

describe('a linked command and the source it was linked from', () => {
  let account: Account;
  let env: NodeJS.ProcessEnv;
  let calls = '';
  let rows = '';
  const skill = () => join(account.home, '.agents', 'skills', 'alpha');
  const plugin = () => join(account.root, 'plugin');
  const codex = () => join(account.home, '.codex', 'plugins', 'cache', 'market', 'alpha', '1.0.0');

  const link = async () => {
    const linked = await run(process.execPath, [cli, 'link', 'hi'], { cwd: account.project, env });
    assert.strictEqual(linked.status, 0, linked.stderr);
    rmSync(calls, { force: true });
  };
  /** What `hi` printed, run by name, and how often it ran `claude`. */
  const hi = async () => {
    rmSync(calls, { force: true });
    const result = await run('hi', [], { cwd: account.project, env });
    assert.strictEqual(result.status, 0, result.stderr);
    return [result.stdout.trim(), existsSync(calls) ? readFileSync(calls, 'utf8').trim().split('\n').length : 0];
  };
  const asPlugin = () => {
    hiSkill(join(plugin(), 'skills'), 'alpha', 'plugin');
    write(rows, JSON.stringify([{ installPath: plugin() }]));
  };
  const stub = () => join(process.platform === 'win32' ? join(account.home, 'AppData', 'Local') : join(account.home, '.local', 'share'), 'agent-bin', 'commands', 'hi.cjs');

  beforeEach(() => {
    account = makeAccount('source');
    // a `claude` that records each call and lists the plugins a test wrote; the real one is run by installers.live.ts
    const bin = join(account.root, 'claude-bin');
    calls = join(account.root, 'claude-calls');
    rows = join(account.root, 'claude-rows.json');
    write(rows, '[]');
    const script = join(bin, 'claude.mjs');
    write(script, `import { appendFileSync, readFileSync } from 'node:fs';\nappendFileSync(${JSON.stringify(calls)}, 'call\\n');\nprocess.stdout.write(readFileSync(${JSON.stringify(rows)}, 'utf8'));\n`);
    write(join(bin, 'claude'), `#!/bin/sh\nexec "${process.execPath}" "${script}" "$@"\n`, true);
    write(join(bin, 'claude.cmd'), `@"${process.execPath}" "${script}" %*\r\n`);
    env = environment(account.home, [join(account.home, '.local', 'bin'), bin], withoutClaude(account.root));
  });
  afterEach(() => account.remove());

  it('runs a linked skill without running claude', async () => {
    hiSkill(join(account.home, '.agents', 'skills'), 'alpha', 'skill');
    await link();
    assert.deepStrictEqual(await hi(), ['skill', 0]);
  });

  it('runs claude for a linked Claude Code plugin', async () => {
    asPlugin();
    await link();
    assert.deepStrictEqual(await hi(), ['plugin', 1]);
  });

  it('searches everything when the recorded source no longer has the command', async () => {
    hiSkill(join(account.home, '.agents', 'skills'), 'alpha', 'skill');
    await link();
    rmSync(skill(), { recursive: true });
    asPlugin();
    assert.deepStrictEqual(await hi(), ['plugin', 1]);
  });

  it('runs claude once when a recorded plugin has gone', async () => {
    asPlugin();
    await link();
    write(rows, '[]');
    hiSkill(join(codex(), 'skills'), 'alpha', 'codex');
    assert.deepStrictEqual(await hi(), ['codex', 1]);
  });

  it('runs a launcher written by agent-bin 0.1.0, which records no source', async () => {
    hiSkill(join(account.home, '.agents', 'skills'), 'alpha', 'skill');
    await link();
    write(stub(), `#!/usr/bin/env node\n// written by agent-bin link\nrequire('../dispatcher/dispatch.js')("hi", process.argv.slice(2));\n`);
    assert.deepStrictEqual(await hi(), ['skill', 1]);
  });
});
