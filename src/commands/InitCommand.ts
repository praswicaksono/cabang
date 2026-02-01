import { promises as fs } from "node:fs";
import path from "node:path";
import type { Command } from "commander";
import type { CliCommand } from "../core/CliCommand";
import type { GlobalOptions } from "../core/types";
import { DockerService } from "../services/DockerService";
import { ShellRunner } from "../services/ShellRunner";

export class InitCommand implements CliCommand {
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
      .command("init")
      .description("Initialize Docker network for cabang")
      .action(async (_options, command: Command) => {
        try {
          const rootOptions = (command.parent?.opts() ?? {}) as GlobalOptions;
          const shell = this.shellRunnerFactory(rootOptions);
          const docker = this.dockerServiceFactory(shell);

          const networkName = "cabang";
          const subnet = "10.0.0.0/8";
          const caddyDataDir = path.resolve("var/caddy_data");

          const existing = await docker.getNetworkId(networkName);
          if (!existing) {
            await docker.createNetwork(networkName, subnet);
          } else {
            return;
          }
          await fs.mkdir(caddyDataDir, { recursive: true });
          await docker.runCaddyProxy({
            name: "cabang-proxy",
            image: "lucaslorentz/caddy-docker-proxy:ci-alpine",
            network: networkName,
            ports: ["443:443/tcp", "80:80/tcp"],
            env: { CADDY_INGRESS_NETWORKS: networkName },
            mounts: [
              "/var/run/docker.sock:/var/run/docker.sock",
              `${caddyDataDir}:/data`,
            ],
            restart: "unless-stopped",
          });
        } catch (error) {
          this.onError(error);
        }
      });
  }
}

function defaultErrorHandler(error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  process.exitCode = 1;
}
