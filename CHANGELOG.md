# Changelog

All notable changes to agent-bin are documented here.

## [0.2.0]

### Changed

- A linked command remembers how it was installed and looks only there, so a command installed as a skill no longer runs `claude` and starts sooner. When nothing is found there, it searches everything as before. While it is found there, a copy installed another way is not seen. Run `agent-bin link <command>` again for commands linked with 0.1.0.

## [0.1.0]

### Added

- `agent-bin which`, `run`, `setup`, `link` and `unlink`, and the library function `which`.
- A skill, `skills/agent-bin`, for agents that set up and link commands.
- Commands listed in `agent-bin.json`, or in `package.json` `"bin"`, in any language with a `#!` line.
