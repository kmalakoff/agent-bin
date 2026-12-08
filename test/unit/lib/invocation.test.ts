import { join } from 'node:path';
import assert from 'assert';
import { invocation, parseShebang } from '../../../src/lib/invocation.ts';
import { type Account, environment, makeAccount, useEnvironment, write } from '../../lib/account.ts';

describe('parseShebang', () => {
  it('reads env, direct and env -S forms', () => {
    assert.deepStrictEqual(parseShebang('#!/usr/bin/env python3'), { program: 'python3', args: [], env: {} });
    assert.deepStrictEqual(parseShebang('#!/bin/sh -e'), { program: '/bin/sh', args: ['-e'], env: {} });
    assert.deepStrictEqual(parseShebang('#!/usr/bin/env -S A=1 deno run -q'), { program: 'deno', args: ['run', '-q'], env: { A: '1' } });
    assert.strictEqual(parseShebang('print("no shebang")'), undefined);
  });
});

describe('invocation', () => {
  let account: Account;
  let restore: () => void;
  // the program is only looked up, never started, so any file of that name will do
  let program = '';
  beforeEach(() => {
    account = makeAccount('invocation');
    program = join(account.root, 'bin', 'lang.exe');
    write(program, '', true);
    restore = useEnvironment(environment(account.home, [join(account.root, 'bin')], ''));
  });
  afterEach(() => {
    restore();
    account.remove();
  });

  const script = (name: string, content: string) => {
    const file = join(account.project, name);
    write(file, content, true);
    return file;
  };

  it('runs JavaScript with this Node on every OS', () => {
    for (const windows of [true, false]) {
      for (const name of ['a.js', 'a.mjs', 'a.CJS']) {
        const entry = script(name, '');
        assert.deepStrictEqual(invocation(entry, ['x'], windows), { file: process.execPath, args: [entry, 'x'] });
      }
    }
  });

  it('starts anything else directly on macOS and Linux', () => {
    const entry = script('a.py', '#!/usr/bin/env lang\n');
    assert.deepStrictEqual(invocation(entry, ['x'], false), { file: entry, args: ['x'] });
  });

  it('on Windows starts the program the #! line names, found on PATH', () => {
    const entry = script('a.py', '#!/usr/bin/env -S K=v lang -u\r\n');
    const { file, args, env } = invocation(entry, ['x'], true);
    assert.strictEqual(file, program);
    assert.deepStrictEqual(args, ['-u', entry, 'x']);
    assert.strictEqual(env?.K, 'v');
  });

  it('on Windows names a program that is not installed, or a script that names none', () => {
    assert.throws(() => invocation(script('a.rb', '#!/usr/bin/env nothere\n'), [], true), /needs nothere, which is not on PATH/);
    assert.throws(() => invocation(script('a.txt', 'text\n'), [], true), /no #! line/);
  });
});
