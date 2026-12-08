# agent-bin

Run a command that an installed agent skill or plugin ships, by name. `agent-bin` finds the installed copy when you run it, in your project first and then in your user install, so you do not need to know which folder an installer chose or which version folder it moved to.

It reads what these installers write, at project and user scope:

| Installed with | Read from |
|---|---|
| [`npx skills`](https://github.com/vercel-labs/skills) | the skills folders: `.agents`, `.claude`, `.hermes`, `.cursor`, `.codex` |
| Claude Code plugins | Claude Code's install record, `~/.claude/plugins/installed_plugins.json`, and plugins kept in `.claude/skills` |
| [Agent Package Manager (APM)](https://github.com/microsoft/apm) | the skills folders and `apm.lock.yaml` |
| Codex plugins (user scope only) | `~/.codex/plugins/cache` |

Requires Node.js 22.18 or newer, on macOS, Linux or Windows. `agent-bin` makes no network calls and needs no sign-in. A lookup only reads files; it starts no program.

## Start

```sh
npm install -g agent-bin
```

In a project that has a skill providing `report`:

```sh
agent-bin which report          # the file that provides it
agent-bin run report --week 12  # run it; arguments, input, output and exit code pass through
```

To type `report` on its own, set up your `PATH` once per machine, then link the command:

```sh
agent-bin setup          # then open a new terminal
agent-bin link report
report --week 12
```

`link` writes launchers to `~/.local/bin` (`%USERPROFILE%\.local\bin` on Windows) and never changes `PATH`; when that folder is not on it, it tells you to run `setup`.

A linked command looks the package up each time it runs, from the folder you are in. Updating, reinstalling or moving the package needs no new link.

## For skill and plugin authors: list your commands

Put `agent-bin.json` at the skill or plugin root (beside `SKILL.md`, or at the plugin's top folder):

```json
{ "bin": { "report": "scripts/report.py", "report-check": "scripts/check.mjs" } }
```

Each path is relative to that folder and stays inside it. Without an `agent-bin.json`, `agent-bin` reads `"bin"` from `package.json`, so a Node package needs nothing new. When there is an `agent-bin.json`, it is the whole list.

How a file is run:

| File | Run with |
|---|---|
| `.js`, `.mjs`, `.cjs` | the Node that runs `agent-bin` |
| anything else, on macOS and Linux | its `#!` line. The file must be executable (commit it that way: `git update-index --chmod=+x <file>`) and use LF line endings |
| anything else, on Windows | the program its `#!` line names, which must be on `PATH` as an `.exe` |

For example, a Python command starts with `#!/usr/bin/env python3`. `agent-bin` installs no languages: the person running the command needs the interpreter. Ship the command with everything else it needs, because installers copy files and run no package manager.

## Which copy runs

`which`, `run` and linked commands search every installer.

1. The current folder, then each folder above it. The nearest one that provides the command wins.
2. Only if none does, your user install.

`agent-bin which --user` skips step 1.

Links to one folder, and identical copies that an installer wrote for different agents, count as one. Two **different** copies at the same level that provide the same command are an error that names both; `agent-bin` does not choose. Remove one of them.

Claude Code plugins are the ones its install record lists, plus plugin folders in `.claude/skills`; they do not need to be enabled, and `claude` does not need to be on `PATH`. `CLAUDE_CONFIG_DIR` and `CLAUDE_CODE_PLUGIN_CACHE_DIR` move the record as they do for Claude Code. Plugins synced from claude.ai, from a `CLAUDE_CODE_PLUGIN_SEED_DIR`, or loaded for one session with `--plugin-dir` are not searched. Claude Code documents the record's [location](https://code.claude.com/docs/en/plugins/loading) but not its format: if a later version writes one `agent-bin` does not know, `which` says Claude Code plugins were not searched.

`run` and linked commands add nothing to a command's own output.

## Commands

```
agent-bin which <command> [--user] [--json]   print the file that provides a command
agent-bin run <command> [args...]             find a command and run it
agent-bin setup [--dry-run]                   put linked commands on your PATH, once
agent-bin link <command>                      make the command runnable by name
agent-bin unlink <command>                    remove that launcher
agent-bin --help | --version
```

| Exit code | Meaning |
|---|---|
| 0 | done |
| 1 | no installed skill or plugin provides the command, or `unlink` found no launcher |
| 2 | bad arguments, two different copies, a file `agent-bin` did not write, or any other failure |

`run` and linked commands exit with the command's own code.

`which --json` prints:

```json
{
  "command": "report",
  "entry": "/home/me/project/.agents/skills/report/scripts/report.py",
  "folder": "/home/me/project/.agents/skills/report",
  "scope": "project",
  "source": "skills",
  "version": "1.2.0",
  "notes": []
}
```

`source` is the installer: `skills` (a skills folder, whichever installer wrote it), `claude`, `codex` or `apm`. `version` comes from the folder's `package.json` and is absent without one. `notes` lists what was skipped or could not be read.

## What `setup` changes

`setup` follows [`volta setup`](https://docs.volta.sh/reference/setup). Running it again changes nothing, and `--dry-run` only prints.

- **macOS and Linux:** it adds a marked `# >>> agent-bin >>>` block that puts `~/.local/bin` first on `PATH` to these files, creating those that are missing. To undo it, delete the block.

  | File | When |
  |---|---|
  | `~/.profile` | always |
  | the file named by `$PROFILE` | when set |
  | `.zshenv` (under `$ZDOTDIR` if set) | your shell is zsh, or it exists; otherwise an existing `.zshrc` |
  | `~/.bashrc`, `~/.bash_profile` | only when they exist |
  | `~/.config/fish/config.fish` | your shell is fish, or it exists |

- **Windows:** it puts `%USERPROFILE%\.local\bin`, written out in full, at the front of your user `Path` variable. No administrator rights are needed. To undo it, remove that entry in "Edit environment variables for your account".

## For agents

[`skills/agent-bin`](https://github.com/kmalakoff/agent-bin/tree/master/skills/agent-bin) teaches an agent these commands: `npx skills add kmalakoff/agent-bin`.

## What `link` writes

- Launchers in `~/.local/bin`: `<command>`, `<command>.cmd` and `<command>.ps1`, written with npm's [`cmd-shim`](https://github.com/npm/cmd-shim). They run `node` from your `PATH`.
- A copy of `agent-bin`'s own lookup code in `~/.local/share/agent-bin/` (`%LOCALAPPDATA%\agent-bin\` on Windows). Launchers run that copy, so they keep working after a Node version switch moves your global npm packages. Run `agent-bin link <command>` again after upgrading `agent-bin` to refresh it.

`link` and `unlink` never overwrite or remove a launcher file they did not write. `node`, `claude` and `agent-bin` cannot be linked.

## Library

```js
import { which } from 'agent-bin';

const { entry, scope } = which('report', { cwd: process.cwd() });
console.log(scope, entry);
```

`which(command, { cwd, user, installer })` is synchronous and returns the record shown above. It throws `NotFoundError` (with `searched` and `notes`) or `ConflictError` (with `folders`). `entry` is JavaScript or a script with a `#!` line, as in the table above.

`installer` limits the search to one of `skills`, `claude`, `codex` or `apm`; the others are not read, so a copy installed another way is neither returned nor reported as a conflict. For a command your package only expects as a skill:

```js
which('report', { installer: 'skills' });
```

## Trust

`agent-bin` runs code from installed skills and plugins, including those in the folder you are in. As with `npm run`, do not run a command inside a project you do not trust: its copy takes priority over yours.

## Help and license

Questions and bugs: [GitHub issues](https://github.com/kmalakoff/agent-bin/issues). MIT license.
