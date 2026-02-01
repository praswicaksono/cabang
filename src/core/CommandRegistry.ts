import { Command } from "commander";
import type { CliCommand } from "./CliCommand";

export function buildProgram(commands: CliCommand[]): Command {
  const program = new Command();

  program
    .name("cabang")
    .description("Deploy and run CLI apps with Bun and Docker")
    .version("0.1.0");

  program.option("--dry-run", "Print commands without executing");
  program.option("--verbose", "Enable verbose logging");

  for (const command of commands) {
    command.register(program);
  }

  return program;
}
