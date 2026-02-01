import type { Command } from "commander";
import type { CliCommand } from "../core/CliCommand";
import type { GlobalOptions } from "../core/types";
import { DockerService } from "../services/DockerService";
import { ShellRunner } from "../services/ShellRunner";

export class DockerVersionCommand implements CliCommand {
  register(program: Command): void {
    program
      .command("docker:version")
      .description("Print the local Docker version")
      .action(async (_options, command: Command) => {
        const rootOptions = (command.parent?.opts() ?? {}) as GlobalOptions;
        const shell = new ShellRunner(rootOptions);
        const docker = new DockerService(shell);
        const output = await docker.version();
        const trimmed = output.trim();
        if (trimmed.length > 0) {
          console.log(trimmed);
        }
      });
  }
}
