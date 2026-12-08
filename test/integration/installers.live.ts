// Real installers (npx skills, Claude Code, APM) install the fixture into a disposable home; the built agent-bin finds, runs and
// links its commands, before and after an update. Not part of `npm test`: it needs the installers and, for npx, the npm registry.
//
//   npm run test:installed              all three routes
//   INSTALL_ROUTE=apm npm run test:installed

import { mkdirSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join, sep } from 'node:path';
import assert from 'assert';
import { type Account, environment, makeAccount } from '../lib/account.ts';
import { COMMANDS, type Fixture, MARKETPLACE, makeFixture, PLUGIN, printed, SKILLS } from '../lib/fixture.ts';
import { type GitServer, serveGit } from '../lib/git-server.ts';
import { run } from '../lib/spawn.ts';

const cli = join(process.cwd(), 'bin', 'cli.js');
const SKILLS_CLI = 'skills@1.10.1';

type Scope = 'user' | 'project';
type Step = [string, ...string[]];
interface Route {
  install: (scope: Scope, url: string, fixture: Fixture) => Step[];
  update: (scope: Scope) => Step[];
  sources: string[];
}

const skills = (...args: string[]): Step => ['npx', '-y', SKILLS_CLI, ...args];
const ROUTES: Record<string, Route> = {
  skills: {
    install: (scope, url) => [skills('add', url, '--skill', ...SKILLS, '-a', 'claude-code', 'codex', ...(scope === 'user' ? ['-g'] : []), '-y')],
    update: (scope) => [skills('update', scope === 'user' ? '-g' : '-p', '-y')],
    sources: ['skill-folder'],
  },
  'claude-plugin': {
    install: (scope, url) => [
      ['claude', 'plugin', 'marketplace', 'add', url],
      ['claude', 'plugin', 'install', `${PLUGIN}@${MARKETPLACE}`, '--scope', scope],
    ],
    update: (scope) => [
      ['claude', 'plugin', 'marketplace', 'update', MARKETPLACE],
      ['claude', 'plugin', 'update', `${PLUGIN}@${MARKETPLACE}`, '--scope', scope],
    ],
    sources: ['claude-plugin'],
  },
  apm: {
    // two harnesses, so APM writes more than one copy of each skill
    install: (scope, _url, fixture) => [['apm', 'install', ...(scope === 'user' ? ['-g'] : []), fixture.plugin, '--target', 'claude,codex']],
    update: (scope) => [['apm', 'update', ...(scope === 'user' ? ['-g'] : []), '--yes']],
    // a copy in a skills folder is reported as that, whichever installer wrote it
    sources: ['skill-folder', 'apm'],
  },
};

const wanted = process.env.INSTALL_ROUTE ? [process.env.INSTALL_ROUTE] : Object.keys(ROUTES);

for (const name of wanted) {
  const route = ROUTES[name];
  if (!route) throw new Error(`INSTALL_ROUTE must be one of ${Object.keys(ROUTES).join(', ')}`);

  for (const scope of ['user', 'project'] as const) {
    describe(`${name}, ${scope} scope`, () => {
      let account: Account;
      let server: GitServer;
      let fixture: Fixture;
      let env: NodeJS.ProcessEnv;
      // where a person would be: below the project, or somewhere unrelated for a user install
      let cwd = '';
      let outside = '';

      const agentBin = (args: string[], from = cwd) => run(process.execPath, [cli, ...args], { cwd: from, env });
      const steps = async (list: Step[]) => {
        for (const [command, ...args] of list) {
          const result = await run(command, args, { cwd: account.project, env });
          assert.strictEqual(result.status, 0, `${command} ${args.join(' ')}\n${result.stdout}${result.stderr}`);
        }
      };

      /** Each command is found, runs through `run`, and runs by name through its launcher. */
      const check = async (version: string) => {
        for (const command of COMMANDS) {
          const which = await agentBin(['which', command, '--json']);
          assert.strictEqual(which.status, 0, which.stderr);
          const found = JSON.parse(which.stdout);
          assert.strictEqual(found.scope, scope, which.stdout);
          assert.ok(route.sources.includes(found.source), which.stdout);
          // the launcher run by name below looks through this source only
          const data = process.platform === 'win32' ? join('AppData', 'Local') : join('.local', 'share');
          const stub = readFileSync(join(account.home, data, 'agent-bin', 'commands', `${command}.cjs`), 'utf8');
          assert.ok(stub.includes(`process.argv.slice(2), "${found.source}")`), stub);
          const under = scope === 'user' ? account.home : account.project;
          // a Claude Code plugin sits in the user's cache at either scope, in a folder named for its version
          if (name === 'claude-plugin') assert.ok(found.entry.includes(`${sep}${version}${sep}`), found.entry);
          else assert.ok(found.entry.startsWith(`${realpathSync.native(under)}${sep}`), found.entry);

          for (const result of [await agentBin(['run', command, 'two words']), await run(command, ['two words'], { cwd, env })]) {
            assert.strictEqual(result.status, 0, result.stderr);
            assert.strictEqual(result.stdout, printed(command, version, ['two words']), result.stderr);
          }
        }
      };

      before(async () => {
        account = makeAccount(`${name}-${scope}`);
        fixture = makeFixture(account.root);
        await fixture.publish('0.1.0');
        server = await serveGit(fixture.served);
        const bin = join(account.home, '.local', 'bin');
        env = Object.assign(environment(account.home, [bin, dirname(process.execPath)]), { DISABLE_TELEMETRY: '1', DO_NOT_TRACK: '1', NO_COLOR: '1' });
        outside = join(account.root, 'outside');
        const below = join(account.project, 'sub', 'deeper');
        for (const folder of [outside, below]) mkdirSync(folder, { recursive: true });
        cwd = scope === 'user' ? outside : below;
        const init = await run('git', ['init', '-q'], { cwd: account.project, env });
        assert.strictEqual(init.status, 0, init.stderr);
        await steps(route.install(scope, `${server.url}/${fixture.path}`, fixture));
        for (const command of COMMANDS) {
          const linked = await agentBin(['link', command]);
          assert.strictEqual(linked.status, 0, linked.stderr);
        }
      });
      after(async () => {
        if (server) await server.close();
        if (account) account.remove();
      });

      it('finds, runs and links the Node, Python and package.json commands', () => check('0.1.0'));

      it(`is ${scope === 'user' ? 'found from any folder' : 'not found outside the project'}`, async () => {
        const result = await agentBin(['which', 'abf-node'], scope === 'user' ? account.project : outside);
        assert.strictEqual(result.status, scope === 'user' ? 0 : 1, result.stderr);
      });

      it('follows an update to a new version, with the same launchers', async () => {
        await fixture.publish('0.2.0');
        await steps(route.update(scope));
        await check('0.2.0');
      });
    });
  }
}
