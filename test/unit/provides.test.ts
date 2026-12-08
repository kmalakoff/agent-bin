import { join } from 'node:path';
import assert from 'assert';
import { provides } from '../../src/provides.ts';
import { type Account, makeAccount, type Skill, writeSkill } from '../lib/account.ts';

describe('provides', () => {
  let account: Account;
  let count = 0;
  beforeEach(() => {
    account = makeAccount('provides');
  });
  afterEach(() => account.remove());

  const ask = (skill: Skill, command = 'hi') => {
    const folder = writeSkill(account.project, `s${count++}`, skill);
    const notes = new Set<string>();
    const found = provides(folder, command, notes);
    return { folder, notes: [...notes], entry: found?.entry, version: found?.version };
  };
  const files = { 'a.mjs': '', 'b.py': '#!/usr/bin/env python3\n' };

  it('reads agent-bin.json, with the version from package.json', () => {
    const { folder, entry, version } = ask({ agentBin: { bin: { hi: 'b.py' } }, packageJson: { version: '2.0.0' }, files });
    assert.strictEqual(entry, join(folder, 'b.py'));
    assert.strictEqual(version, '2.0.0');
  });

  it('reads only agent-bin.json when there is one', () => {
    const skill = { agentBin: { bin: { other: 'b.py' } }, packageJson: { bin: { hi: 'a.mjs' } }, files };
    assert.strictEqual(ask(skill).entry, undefined);
  });

  it('falls back to package.json "bin", as a map or as the package\'s own name', () => {
    assert.ok(ask({ packageJson: { bin: { hi: 'a.mjs' } }, files }).entry);
    assert.ok(ask({ packageJson: { name: '@scope/hi', bin: 'a.mjs' }, files }).entry);
    assert.strictEqual(ask({ packageJson: { name: 'else', bin: 'a.mjs' }, files }).entry, undefined);
  });

  it('is silent for a folder without the command', () => {
    for (const skill of [{}, { packageJson: { name: 'x' } }, { agentBin: {} }]) assert.deepStrictEqual(ask({ ...skill, files }).notes, []);
    assert.strictEqual(ask({ packageJson: { bin: {} } }, 'constructor').entry, undefined);
  });

  it('says why a listed command cannot be used', () => {
    assert.match(ask({ agentBin: 'not json', packageJson: { bin: { hi: 'a.mjs' } }, files }).notes[0], /not JSON/);
    assert.match(ask({ agentBin: { bin: { hi: '../s0/a.mjs' } }, files }).notes[0], /outside its folder/);
    assert.match(ask({ agentBin: { bin: { hi: 'gone.mjs' } } }).notes[0], /missing file/);
  });
});
