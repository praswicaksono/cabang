# Project Guidelines (AI)

## Purpose
Build a Bun-based CLI application (TypeScript) that deploys and runs command line apps, primarily by executing Docker commands via Bun's `$` shell.

## Tech Stack
- Runtime: Bun
- Language: TypeScript
- Build: Bun can compile into a single binary
- Execution: `Bun.$` for shelling out (Docker, system commands)

Pick one and standardize on it before adding more commands.

## Architecture (OOP, Multi-Command)
- `Command` base class or interface with `execute(): Promise<void>`.
- Each CLI command lives in its own class (single responsibility).
- A `CommandRegistry` wires CLI args to command classes.
- A `ShellRunner` service wraps `Bun.$` for execution, logging, and error handling.
- A `DockerService` encapsulates docker-specific commands and arguments.

Suggested folders:
- `src/commands/` -> command classes
- `src/core/` -> base interfaces, registry
- `src/services/` -> shell, docker, config, logging

## Execution Guidelines
- Capture stdout/stderr and return rich errors.
- Prefer explicit flags and validation over implicit defaults.
- Support `--dry-run` to print commands without executing.
- Avoid destructive commands unless explicitly requested by the user.

## Configuration
- Use environment variables for secrets and host-specific values.
- Support a simple config file (e.g., JSON or TOML) if needed.
- Validate config at startup with a clear error message.

## Error Handling
- Fail fast with actionable messages (what failed, how to fix).
- Wrap shell errors with command context.
- Exit with non-zero status for failures.

## Logging
- Provide minimal, structured logs: info, warn, error.
- Avoid noisy output unless `--verbose` is set.

## Testing
- Unit test command classes and service logic.
- Mock `ShellRunner` so tests do not call Docker.

## Style
- Prefer small classes, clear method names, and composition.
- Keep functions under ~40 lines where possible.
- Add brief comments only for non-obvious logic.

## Build/Run
- Development: `bun run index.ts`
- Release: use `bun build --compile` to generate a single binary.
