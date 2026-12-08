---
name: agent-bin
description: "Make a command that an installed agent skill or plugin ships runnable by name with the agent-bin CLI: set up PATH once per machine, link the command, check which copy runs, unlink. Use when someone wants to type or schedule a skill's or plugin's command, when a linked command is not found, or when asking which installed copy provides a command."
---

# agent-bin

`agent-bin` finds an installed skill's or plugin's command when it runs: the nearest copy from the current folder upwards, then the user install. A linked command remembers how it was installed and looks there first. Install it with `npm install -g agent-bin` (Node.js 22.18 or newer). The command names a package provides are the `"bin"` keys in its `agent-bin.json`, or else its `package.json`.

## Set up the machine, once

`setup` edits the user's shell profiles (macOS, Linux) or user `Path` variable (Windows). Run `agent-bin setup --dry-run`, show the user what it would change, and run `agent-bin setup` on their go-ahead. New terminals pick up the change; the current shell does not.

`setup` warns about a profile it could not change, and exits 2 with the line to add when it could change none.

## Link a command

1. Check it first: `agent-bin which <command>` prints the file that would run. `--json` adds `scope`, `source`, `folder` and `version`.
2. `agent-bin link <command>` writes launchers to `~/.local/bin` and records the `source` found. The linked command searches only that source, and everything when it finds nothing there. Link after installing the package; link again after upgrading `agent-bin` or installing the package another way.
3. Done when `<command>` runs in a new terminal. In the current shell, `agent-bin run <command> [args...]` runs it without `PATH`.

A linked command running a different copy than `agent-bin which <command>` names was installed another way since: link it again.

`agent-bin unlink <command>` removes the launchers.

## When it fails

| Exit | Meaning | Do |
|---|---|---|
| 1 | No installed copy provides the command (the output lists where it looked), or nothing to unlink | Install the skill or plugin, or run from its project. Claude Code plugins need `claude` on `PATH` |
| 2 | Two different copies at one level | Show the user both folders and remove the one they choose |
| 2 | A file in `~/.local/bin` that `agent-bin` did not write | It stays; the user decides whether to move it |

`run` and linked commands exit with the command's own code.
