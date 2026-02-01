import { promises as fs } from "node:fs";
import path from "node:path";
import type { Command } from "commander";
import type { CliCommand } from "../core/CliCommand";
import type { CabangConfig } from "../core/CabangConfig";
import { loadCabangConfig } from "../core/CabangConfig";
import { ensureFileExists } from "../core/FsUtils";
import type { GlobalOptions } from "../core/types";
import {
  type DockerRunOptions,
  DockerService,
} from "../services/DockerService";
import { ShellRunner } from "../services/ShellRunner";

export class DestroyCommand implements CliCommand {
  private readonly shellRunnerFactory: (options: GlobalOptions) => ShellRunner;
  private readonly dockerServiceFactory: (shell: ShellRunner) => DockerService;
  private readonly onError: (error: unknown) => void;

  constructor(deps?: {
    shellRunnerFactory?: (options: GlobalOptions) => ShellRunner;
    dockerServiceFactory?: (shell: ShellRunner) => DockerService;
    onError?: (error: unknown) => void;
  }) {
    this.shellRunnerFactory =
      deps?.shellRunnerFactory ?? ((options) => new ShellRunner(options));
    this.dockerServiceFactory =
      deps?.dockerServiceFactory ?? ((shell) => new DockerService(shell));
    this.onError = deps?.onError ?? defaultErrorHandler;
  }

  register(program: Command): void {
    program
      .command("destroy")
      .description("Stop and remove a deployed app")
      .argument("<name>", "Deployment name")
      .option(
        "-t, --target <dir>",
        "Directory containing deployment",
        "./deploy",
      )
      .action(async (name: string, options, command: Command) => {
        try {
          const rootOptions = (command.parent?.opts() ?? {}) as GlobalOptions;
          const shell = this.shellRunnerFactory(rootOptions);
          const docker = this.dockerServiceFactory(shell);

          const targetDir = path.resolve(options.target);
          const deployDir = path.join(targetDir, name);
          const configPath = path.join(deployDir, "cabang.json");

          await ensureFileExists(
            configPath,
            `Missing cabang.json: ${configPath}`,
          );
          const config = await loadCabangConfig(configPath);
          const runOptions = buildRunOptions(name, deployDir, config);

          if (config.beforeDestroy && config.beforeDestroy.length > 0) {
            for (const hook of config.beforeDestroy) {
              await docker.runHookCommand(runOptions, hook);
            }
          }

          const status = await docker.getContainerStatus(name);
          if (status && status !== "exited") {
            await docker.stopContainer(name);
          }

          await docker.removeContainerIfExists(name);
          await fs.rm(deployDir, { recursive: true, force: true });
        } catch (error) {
          this.onError(error);
        }
      });
  }
}

function buildRunOptions(
  name: string,
  deployDir: string,
  config: CabangConfig,
): DockerRunOptions {
  return {
    name,
    image: config.runnerImage,
    hostDir: deployDir,
    workDir: config.workDir,
    env: config.env ?? {},
    command: config.command,
  };
}

function defaultErrorHandler(error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  process.exitCode = 1;
}
