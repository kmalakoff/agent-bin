import { cpSync, mkdirSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'assert';
import { ConflictError, NotFoundError } from '../../src/errors.ts';
import { CLAUDE_MISSING } from '../../src/lib/claude.ts';
import { which } from '../../src/which.ts';
import { type Account, environment, hiSkill, makeAccount, useEnvironment, write } from '../lib/account.ts';

describe('which', () => {
  let account: Account;
  let restore: () => void;
  const user = (...parts: string[]) => join(account.home, ...parts);
  const project = (...parts: string[]) => join(account.project, ...parts);
  const find = (options = {}) => which('hi', { cwd: account.project, ...options });

  beforeEach(() => {
    account = makeAccount('which');
    // an empty PATH: no claude, so only the folders written here are searched
    restore = useEnvironment(environment(account.home, [], ''));
  });
  afterEach(() => {
    restore();
    account.remove();
  });

  it('throws NotFoundError naming where it looked, and that Claude Code plugins were skipped', () => {
    assert.throws(find, (error: NotFoundError) => {
      assert.ok(error instanceof NotFoundError);
      assert.ok(error.searched[0].includes(account.project));
      assert.ok(error.searched.some((place) => place.includes(user('.agents', 'skills'))));
      assert.deepStrictEqual(error.notes, [CLAUDE_MISSING]);
      return true;
    });
  });

  it('finds a user skill from a project that has none', () => {
    const folder = hiSkill(user('.agents', 'skills'), 'alpha', 'user');
    const found = find();
    assert.strictEqual(found.folder, folder);
    assert.strictEqual(found.entry, join(folder, 'hi.mjs'));
    assert.strictEqual(found.scope, 'user');
    assert.strictEqual(found.source, 'skill-folder');
    assert.deepStrictEqual(found.notes, [CLAUDE_MISSING]);
  });

  it('takes the project over the user, from a folder below it, and the user with `user`', () => {
    const own = hiSkill(user('.agents', 'skills'), 'alpha', 'user');
    const local = hiSkill(project('.claude', 'skills'), 'alpha', 'project');
    mkdirSync(project('a', 'b'), { recursive: true });
    assert.strictEqual(which('hi', { cwd: project('a', 'b') }).folder, local);
    assert.strictEqual(find({ user: true }).folder, own);
  });

  it('takes the nearest project folder', () => {
    hiSkill(project('.agents', 'skills'), 'alpha', 'outer');
    const inner = hiSkill(project('sub', '.agents', 'skills'), 'alpha', 'inner');
    assert.strictEqual(which('hi', { cwd: project('sub') }).folder, inner);
  });

  it('does not count the home folder passed on the way up as a project', () => {
    hiSkill(user('.agents', 'skills'), 'alpha', 'user');
    mkdirSync(user('work'));
    assert.strictEqual(which('hi', { cwd: user('work') }).scope, 'user');
  });

  it('counts a linked folder and an identical copy once, and returns the .agents one', () => {
    const folder = hiSkill(project('.agents', 'skills'), 'alpha', 'same');
    mkdirSync(project('.claude', 'skills'), { recursive: true });
    // a junction on Windows, which needs no privilege
    symlinkSync(folder, project('.claude', 'skills', 'alpha'), 'junction');
    cpSync(folder, project('.cursor', 'skills', 'alpha'), { recursive: true });
    assert.strictEqual(find().folder, folder);
  });

  it('refuses to choose between different copies at one level, naming each', () => {
    const one = hiSkill(user('.agents', 'skills'), 'alpha', 'one');
    const two = hiSkill(user('.claude', 'skills'), 'beta', 'two');
    assert.throws(find, (error: ConflictError) => {
      assert.ok(error instanceof ConflictError);
      assert.deepStrictEqual(error.folders, [one, two]);
      assert.ok(error.message.includes(one) && error.message.includes(two));
      return true;
    });
  });

  it('finds a Hermes skill inside a category folder', () => {
    const folder = hiSkill(user('.hermes', 'skills', 'category'), 'alpha', 'hermes');
    assert.strictEqual(find().folder, folder);
  });

  it('finds a Codex plugin, by the plugin and by a skill inside it', () => {
    const plugin = user('.codex', 'plugins', 'cache', 'market', 'alpha', '0.1.0');
    const skill = hiSkill(join(plugin, 'skills'), 'alpha', 'codex');
    write(join(plugin, 'package.json'), JSON.stringify({ version: '0.1.0', bin: { 'hi-root': 'root.mjs' } }));
    write(join(plugin, 'root.mjs'), '');
    assert.strictEqual(find().folder, skill);
    assert.strictEqual(find().source, 'codex-plugin');
    assert.strictEqual(which('hi-root', { cwd: account.project }).folder, plugin);
  });

  it("finds a native plugin folder that only APM's lock names", () => {
    const plugin = project('.agents', 'plugins', 'alpha');
    const skill = hiSkill(join(plugin, 'skills'), 'alpha', 'apm');
    write(project('apm.lock.yaml'), ['lockfile_version: "1"', 'dependencies:', '- repo_url: x', '  native_plugin:', '    root: .agents/plugins/alpha', ''].join('\n'));
    assert.strictEqual(find().folder, skill);
    assert.strictEqual(find().source, 'apm');
  });

  it('refuses a name that is not a file name', () => {
    assert.throws(() => which('../x'), /not a command name/);
  });
});
