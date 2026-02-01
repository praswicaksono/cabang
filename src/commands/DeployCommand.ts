import { promises as fs } from "node:fs";
import path from "node:path";
import type { Command } from "commander";
import type { CliCommand } from "../core/CliCommand";
import type { CabangConfig } from "../core/CabangConfig";
import { loadCabangConfig } from "../core/CabangConfig";
import { ensureFileExists, fileExists } from "../core/FsUtils";
import type { GlobalOptions } from "../core/types";
import {
  type DockerRunOptions,
  DockerService,
} from "../services/DockerService";
import { ShellRunner } from "../services/ShellRunner";
import { shellQuote } from "../core/ShellQuote.ts";

export class DeployCommand implements CliCommand {
  private readonly shellRunnerFactory: (options: GlobalOptions) => ShellRunner;
  private readonly dockerServiceFactory: (shell: ShellRunner) => DockerService;
  private readonly extractor: (
    shell: ShellRunner,
    zipPath: string,
    extractDir: string,
  ) => Promise<void>;
  private readonly onError: (error: unknown) => void;

  constructor(deps?: {
    shellRunnerFactory?: (options: GlobalOptions) => ShellRunner;
    dockerServiceFactory?: (shell: ShellRunner) => DockerService;
    extractor?: (
      shell: ShellRunner,
      zipPath: string,
      extractDir: string,
    ) => Promise<void>;
    onError?: (error: unknown) => void;
  }) {
    this.shellRunnerFactory =
      deps?.shellRunnerFactory ?? ((options) => new ShellRunner(options));
    this.dockerServiceFactory =
      deps?.dockerServiceFactory ?? ((shell) => new DockerService(shell));
    this.extractor =
      deps?.extractor ??
      (async (shell, zipPath, extractDir) => {
        await shell.run(
          `unzip -o ${shellQuote(zipPath)} -d ${shellQuote(extractDir)}`,
        );
      });
    this.onError = deps?.onError ?? defaultErrorHandler;
  }

  register(program: Command): void {
    program
      .command("deploy")
      .description("Deploy a packaged app from <name>.zip")
      .argument("<name>", "Package name (zip file without extension)")
      .option("-s, --source <dir>", "Directory containing <name>.zip", ".")
      .option("-t, --target <dir>", "Directory to extract into", "./var/deploy")
      .action(async (name: string, options, command: Command) => {
        let zipPath = "";
        let extractDir = "";
        try {
          const rootOptions = (command.parent?.opts() ?? {}) as GlobalOptions;
          const shell = this.shellRunnerFactory(rootOptions);
          const docker = this.dockerServiceFactory(shell);

          const sourceDir = path.resolve(options.source);
          const targetDir = path.resolve(options.target);
          zipPath = path.join(sourceDir, `${name}.zip`);
          extractDir = path.join(targetDir, name);

          await ensureFileExists(zipPath, `Zip file not found: ${zipPath}`);
          await fs.mkdir(targetDir, { recursive: true });
          await fs.mkdir(extractDir, { recursive: true });

          await this.extractor(shell, zipPath, extractDir);

          const configPath = path.join(extractDir, "cabang.json");
          await ensureFileExists(
            configPath,
            `Missing cabang.json: ${configPath}`,
          );

          const config = await loadCabangConfig(configPath);
          const runOptions = buildRunOptions(name, extractDir, config);

          const initMarker = path.join(extractDir, ".cabang-init");
          const initDone = await fileExists(initMarker);
          if (!initDone && config.init && config.init.length > 0) {
            for (const initCommand of config.init) {
              await docker.runHookCommand(runOptions, initCommand);
            }
            await fs.writeFile(initMarker, "ok");
          }

          if (config.beforeDeploy && config.beforeDeploy.length > 0) {
            for (const hook of config.beforeDeploy) {
              await docker.runHookCommand(runOptions, hook);
            }
          }

          const status = await docker.getContainerStatus(name);
          if (status === null) {
            await docker.runContainer(runOptions);
          } else {
            await docker.restartContainer(name);
          }

          if (config.afterDeploy && config.afterDeploy.length > 0) {
            for (const hook of config.afterDeploy) {
              await docker.runHookCommand(runOptions, hook);
            }
          }
        } catch (error) {
          if (extractDir) {
            await fs.rm(extractDir, { recursive: true, force: true });
          }
          this.onError(error);
        }
      });
  }
}

function buildRunOptions(
  name: string,
  extractDir: string,
  config: CabangConfig,
): DockerRunOptions {
  const domains = config.domain.map((domain) => domain.replace("{name}", name));
  const caddyDomain = domains.join(" ");
  const labels = {
    caddy: `${caddyDomain}:80`,
    "caddy.reverse_proxy": `pr-${name} ${config.exposed_port}`,
  };

  return {
    name,
    image: config.runnerImage,
    hostDir: extractDir,
    workDir: config.workDir,
    env: config.env ?? {},
    command: config.command,
    labels,
  };
}

function defaultErrorHandler(error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  process.exitCode = 1;
}
