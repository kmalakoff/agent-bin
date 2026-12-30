# Changelog

All notable changes to agent-bin are documented here.

## [0.3.3] - 2026-12-29

### Fixed

- `agent-bin run` and linked commands now print, on stderr, what the lookup could not read (a lock, install record or manifest), as `agent-bin which` does; another copy could run without a warning.
- A failed `agent-bin link` no longer leaves temporary files in agent-bin's folder.

## [0.3.2] - 2026-12-29

### Fixed

- Importing the ES module build from node -e, node -p or a script piped to Node no longer resolves files and dependencies from the current directory (or crashes); it now behaves as it does from a script file.

## [0.3.0]

### Added

- `which(command, { installer })` searches only `skills`, `claude`, `codex` or `apm`.

### Changed

- A linked command searches every installer again, as `which` does: the project first, with the conflict check. It no longer prefers the way it was installed when it was linked. Run `agent-bin link <command>` once after upgrading to refresh what linked commands run.
- A lookup reads Claude Code's install record instead of running `claude plugin list`, so it no longer waits for Claude Code to start, and `claude` need not be on `PATH`. Plugins synced from claude.ai or from a seed directory are no longer found.
- `source`, in `which --json` and the returned record, is now `skills`, `claude`, `codex` or `apm`; it was `skill-folder`, `claude-plugin`, `codex-plugin` or `apm`. The type `Source` is now `Installer`. Commands linked with 0.1.0 or 0.2.0 keep working.

## [0.2.0]

### Changed

- A linked command remembers how it was installed and looks only there, so a command installed as a skill no longer runs `claude` and starts sooner. When nothing is found there, it searches everything as before. While it is found there, a copy installed another way is not seen. Run `agent-bin link <command>` again for commands linked with 0.1.0.

## [0.1.0]

### Added

- `agent-bin which`, `run`, `setup`, `link` and `unlink`, and the library function `which`.
- A skill, `skills/agent-bin`, for agents that set up and link commands.
- Commands listed in `agent-bin.json`, or in `package.json` `"bin"`, in any language with a `#!` line.
