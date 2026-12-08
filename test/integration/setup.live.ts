// `agent-bin setup`, then a new shell finds a linked command by name. On Windows it changes the account's real user Path
// (restored afterwards), so it is not part of `npm test`: `npm run test:setup`, which CI runs on a disposable runner.

import { existsSync, readFileSync } from 'node:fs';
import { delimiter, dirname, join } from 'node:path';
import assert from 'assert';
import { type Account, environment, hiSkill, makeAccount, write } from '../lib/account.ts';
import { run } from '../lib/spawn.ts';

const cli = join(process.cwd(), 'bin', 'cli.js');
const windows = process.platform === 'win32';
// a new account with zsh as its shell and one bash file: setup creates .profile and .zshenv
const PROFILES = ['.profile', '.bashrc', '.zshenv'];

describe('agent-bin setup', () => {
  let account: Account;
  let env: NodeJS.ProcessEnv;
  let bin = '';
  let saved: { value: string; kind: string } | undefined;

  // this PATH holds no ~/.local/bin of the disposable home: only what setup writes can add it
  const base = () => (windows ? [dirname(process.execPath), process.env.PATH ?? ''].join(delimiter) : [dirname(process.execPath), '/usr/bin', '/bin'].join(delimiter));
  const agentBin = async (args: string[]) => {
    const result = await run(process.execPath, [cli, ...args], { cwd: account.project, env });
    assert.strictEqual(result.status, 0, `${args.join(' ')}\n${result.stdout}${result.stderr}`);
    return result.stdout;
  };
  const powershell = async (script: string, extra: NodeJS.ProcessEnv = {}) => {
    const result = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `$ErrorActionPreference = 'Stop'; ${script}`], { cwd: account.project, env: { ...process.env, ...extra } });
    assert.strictEqual(result.status, 0, result.stderr);
    return result.stdout.trim();
  };
  const KEY = "$key = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Environment', $true);";
  const userPath = async () => JSON.parse(await powershell(`${KEY} @{ value = $key.GetValue('Path', '', 'DoNotExpandEnvironmentNames'); kind = [string]$key.GetValueKind('Path') } | ConvertTo-Json -Compress`));
  const setUserPath = (value: string, kind: string) => powershell(`${KEY} $key.SetValue('Path', $env:NEW_VALUE, [Microsoft.Win32.RegistryValueKind]$env:NEW_KIND)`, { NEW_VALUE: value, NEW_KIND: kind });

  // longer than the 1024 characters `setx` keeps, with a variable that must stay unexpanded
  const before_ = ['%USERPROFILE%\\agent-bin-test', ...Array.from({ length: 40 }, (_, i) => `C:\\agent-bin-test\\a-folder-name-${i}`)].join(';');
  const contents = (file: string) => (existsSync(join(account.home, file)) ? readFileSync(join(account.home, file), 'utf8') : null);
  const snapshot = async () => JSON.stringify(windows ? await userPath() : PROFILES.map(contents));

  before(async () => {
    account = makeAccount('setup-live');
    bin = join(account.home, '.local', 'bin');
    env = Object.assign(environment(account.home, [], base()), { SHELL: '/bin/zsh' });
    hiSkill(join(account.home, '.agents', 'skills'), 'alpha', 'found by name');
    if (windows) {
      saved = await userPath();
      await setUserPath(`${saved?.value};${before_}`, 'ExpandString');
    } else write(join(account.home, '.bashrc'), '# mine\n');
  });
  after(async () => {
    if (saved) await setUserPath(saved.value, saved.kind);
    if (account) account.remove();
  });

  it('link says to run setup, and does not change PATH itself', async () => {
    const unchanged = await snapshot();
    assert.ok((await agentBin(['link', 'hi'])).includes('agent-bin setup'));
    assert.strictEqual(await snapshot(), unchanged);
  });

  it('setup adds the folder, and a second setup changes nothing', async () => {
    const original = windows ? (await userPath()).value : '';
    assert.ok((await agentBin(['setup'])).includes('added to'));
    if (windows) assert.deepStrictEqual(await userPath(), { value: `${bin};${original}`, kind: 'ExpandString' });
    const first = await snapshot();
    const again = await agentBin(['setup']);
    assert.ok(!again.includes('added to'), again);
    assert.strictEqual(await snapshot(), first);
  });

  if (windows) {
    // a new terminal's PATH is the machine's, then the user's, as stored
    const newPath = async () => [await powershell("[Environment]::GetEnvironmentVariable('Path', 'Machine')"), await powershell("[Environment]::GetEnvironmentVariable('Path', 'User')"), dirname(process.execPath)].join(';');
    for (const [shell, args] of [
      ['cmd.exe', ['/d', '/c', 'hi']],
      ['powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', 'hi']],
    ] as [string, string[]][]) {
      it(`a new ${shell} finds the linked command by name`, async () => {
        const result = await run(shell, args, { cwd: account.project, env: environment(account.home, [], await newPath()) });
        assert.strictEqual(result.stdout, 'found by name\n', result.stderr);
      });
    }
  } else {
    // login sh and bash read .profile, interactive bash reads .bashrc, every zsh reads .zshenv
    for (const [shell, ...args] of [
      ['sh', '-l', '-c'],
      ['bash', '-l', '-c'],
      ['bash', '-i', '-c'],
      ['zsh', '-c'],
      ['zsh', '-l', '-c'],
    ]) {
      it(`a new ${shell} ${args.join(' ')} finds the linked command by name`, async () => {
        const result = await run(shell, [...args, 'command -v hi && hi'], { cwd: account.project, env });
        assert.strictEqual(result.stdout, `${join(bin, 'hi')}\nfound by name\n`, result.stderr);
      });
    }
  }
});
