// The profile rules, over real files in a disposable home. The Windows variable is the account's own: see setup.live.ts.

import { existsSync, lstatSync, mkdirSync, readFileSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'assert';
import { profiles, setupProfiles } from '../../src/setup.ts';
import { type Account, makeAccount, write } from '../lib/account.ts';

const SH = '# >>> agent-bin >>>\nexport PATH="$HOME/.local/bin:$PATH"\n# <<< agent-bin <<<\n';
const FISH = '# >>> agent-bin >>>\nset -gx PATH "$HOME/.local/bin" $PATH\n# <<< agent-bin <<<\n';

describe('setup profiles', () => {
  let account: Account;
  const home = (...parts: string[]) => join(account.home, ...parts);
  const read = (file: string) => readFileSync(file, 'utf8');
  beforeEach(() => {
    account = makeAccount('setup');
  });
  afterEach(() => account.remove());

  it('creates ~/.profile and, for zsh, .zshenv in a fresh account, and changes nothing the second time', () => {
    const env = { SHELL: '/bin/zsh' };
    const first = setupProfiles(account.home, env, false);
    assert.deepStrictEqual(first.changed, [home('.profile'), home('.zshenv')]);
    for (const file of first.changed) assert.strictEqual(read(file), SH);
    for (const file of ['.zshrc', '.bashrc', '.bash_profile', '.config']) assert.ok(!existsSync(home(file)), file);

    const second = setupProfiles(account.home, env, false);
    assert.deepStrictEqual([second.changed, second.unchanged], [[], first.changed]);
    assert.strictEqual(read(home('.profile')), SH);
  });

  it('adds one block to existing bash and fish files, after what they hold', () => {
    write(home('.profile'), '# mine\n');
    write(home('.bashrc'), 'alias a=b'); // no final newline
    write(home('.config', 'fish', 'config.fish'), '');
    const { changed, warnings } = setupProfiles(account.home, { SHELL: '/bin/bash' }, false);
    assert.deepStrictEqual(changed, [home('.profile'), home('.bashrc'), home('.config', 'fish', 'config.fish')]);
    assert.deepStrictEqual(warnings, []);
    assert.strictEqual(read(home('.profile')), `# mine\n${SH}`);
    assert.strictEqual(read(home('.bashrc')), `alias a=b\n${SH}`);
    assert.strictEqual(read(home('.config', 'fish', 'config.fish')), FISH);
  });

  it('creates no bash file, and says so to a bash user who has none', () => {
    const { changed, warnings } = setupProfiles(account.home, { SHELL: '/bin/bash' }, false);
    assert.deepStrictEqual(changed, [home('.profile')]);
    assert.ok(warnings[0].includes('no bash profile'), warnings[0]);
  });

  it('replaces an old block where it is', () => {
    write(home('.profile'), 'before\n# >>> agent-bin >>>\nold\n# <<< agent-bin <<<\nafter\n');
    setupProfiles(account.home, {}, false);
    assert.strictEqual(read(home('.profile')), `before\n${SH}after\n`);
  });

  it('takes .zshenv over .zshrc, under ZDOTDIR, and adds the PROFILE file', () => {
    const zdotdir = home('zsh');
    write(join(zdotdir, '.zshrc'), '');
    write(home('.zshrc'), '');
    const env = { ZDOTDIR: zdotdir, PROFILE: home('named') };
    assert.deepStrictEqual(profiles(account.home, env).files, [home('.profile'), home('named'), join(zdotdir, '.zshrc')]);
    write(join(zdotdir, '.zshenv'), '');
    assert.deepStrictEqual(profiles(account.home, env).files, [home('.profile'), home('named'), join(zdotdir, '.zshenv')]);
  });

  it('reports a file it cannot write and still sets up the others', () => {
    // fish is the shell but its folder does not exist yet
    const { changed, warnings } = setupProfiles(account.home, { SHELL: '/usr/bin/fish' }, false);
    assert.deepStrictEqual(changed, [home('.profile')]);
    assert.ok(warnings[0].startsWith(`could not change ${home('.config', 'fish', 'config.fish')}`), warnings[0]);
  });

  it('a dry run reports the change and writes nothing', () => {
    assert.deepStrictEqual(setupProfiles(account.home, {}, true).changed, [home('.profile')]);
    assert.ok(!existsSync(home('.profile')));
  });

  it('fails, with the line to add, when no profile can be written', () => {
    mkdirSync(home('.profile'));
    assert.throws(() => setupProfiles(account.home, {}, false), /no shell profile could be changed[\s\S]*export PATH="\$HOME\/\.local\/bin:\$PATH"/);
  });

  it('writes through a symlinked profile', () => {
    write(home('dotfiles', 'profile'), '');
    symlinkSync(home('dotfiles', 'profile'), home('.profile'));
    setupProfiles(account.home, {}, false);
    assert.ok(lstatSync(home('.profile')).isSymbolicLink());
    assert.strictEqual(read(home('dotfiles', 'profile')), SH);
  });
});
