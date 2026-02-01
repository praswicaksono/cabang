import { buildProgram } from "./src/core/CommandRegistry";
import { DestroyCommand } from "./src/commands/DestroyCommand";
import { DeployCommand } from "./src/commands/DeployCommand";
import { DockerVersionCommand } from "./src/commands/DockerVersionCommand";
import { InitCommand } from "./src/commands/InitCommand";

const program = buildProgram([
  new DockerVersionCommand(),
  new DeployCommand(),
  new DestroyCommand(),
  new InitCommand(),
]);
await program.parseAsync(process.argv);
