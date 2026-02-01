import { shellQuote } from "../core/ShellQuote";
import { ShellRunner } from "./ShellRunner";

export type DockerRunOptions = {
  name: string;
  image: string;
  hostDir: string;
  workDir: string;
  env?: Record<string, string>;
  command?: string;
  labels?: Record<string, string>;
};

export type CaddyProxyOptions = {
  name: string;
  image: string;
  network: string;
  ports: string[];
  env: Record<string, string>;
  mounts: string[];
  restart: string;
};

export class DockerService {
  private shell: ShellRunner;

  constructor(shell: ShellRunner) {
    this.shell = shell;
  }

  async version(): Promise<string> {
    const result = await this.shell.run("docker --version");
    return result.stdout;
  }

  async getContainerStatus(name: string): Promise<string | null> {
    const command = `docker inspect -f '{{.State.Status}}' ${shellQuote(containerName(name))}`;
    const result = await this.shell.runAllowFailure(command);
    if (result.exitCode !== 0) {
      return null;
    }
    const status = result.stdout.trim();
    return status.length > 0 ? status : null;
  }

  async restartContainer(name: string): Promise<void> {
    await this.shell.run(`docker restart ${shellQuote(containerName(name))}`);
  }

  async stopContainer(name: string): Promise<void> {
    await this.shell.run(`docker stop ${shellQuote(containerName(name))}`);
  }

  async removeContainerIfExists(name: string): Promise<void> {
    await this.shell.runAllowFailure(
      `docker rm ${shellQuote(containerName(name))}`,
    );
  }

  async getContainerIp(name: string): Promise<string | null> {
    const command = `docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' ${shellQuote(
      containerName(name),
    )}`;
    const result = await this.shell.runAllowFailure(command);
    if (result.exitCode !== 0) {
      return null;
    }
    const ip = result.stdout.trim();
    return ip.length > 0 ? ip : null;
  }

  async runContainer(options: DockerRunOptions): Promise<void> {
    const envArgs = buildEnvArgs(options.env);
    const labelArgs = buildLabelArgs(options.labels);
    const volume = `${options.hostDir}:${options.workDir}`;
    const baseArgs = [
      "docker run -d",
      `--name ${shellQuote(containerName(options.name))}`,
      `--network ${shellQuote(defaultNetwork)}`,
      `-v ${shellQuote(volume)}`,
      `-w ${shellQuote(options.workDir)}`,
      ...envArgs,
      ...labelArgs,
      shellQuote(options.image),
    ];

    if (options.command && options.command.trim().length > 0) {
      baseArgs.push("sh", "-lc", shellQuote(options.command));
    }

    await this.shell.run(baseArgs.join(" "));
  }

  async runHookCommand(
    options: DockerRunOptions,
    command: string,
  ): Promise<void> {
    const envArgs = buildEnvArgs(options.env);
    const volume = `${options.hostDir}:${options.workDir}`;
    const args = [
      "docker run --rm",
      `-i`,
      `--network ${shellQuote(defaultNetwork)}`,
      `-v ${shellQuote(volume)}`,
      `-w ${shellQuote(options.workDir)}`,
      ...envArgs,
      shellQuote(options.image),
      "sh",
      "-lc",
      shellQuote(command),
    ];
    await this.shell.run(args.join(" "));
  }

  async getNetworkId(name: string): Promise<string | null> {
    const command = `docker network inspect -f '{{.Id}}' ${shellQuote(name)}`;
    const result = await this.shell.runAllowFailure(command);
    if (result.exitCode !== 0) {
      return null;
    }
    const id = result.stdout.trim();
    return id.length > 0 ? id : null;
  }

  async createNetwork(name: string, subnet: string): Promise<void> {
    const command = `docker network create --subnet ${shellQuote(subnet)} ${shellQuote(name)}`;
    await this.shell.run(command);
  }

  async runCaddyProxy(options: CaddyProxyOptions): Promise<void> {
    const portArgs = options.ports.map((port) => `-p ${shellQuote(port)}`);
    const envArgs = Object.entries(options.env).map(
      ([key, value]) => `--env ${shellQuote(`${key}=${value}`)}`,
    );
    const mountArgs = options.mounts.map((mount) => `-v ${shellQuote(mount)}`);

    const args = [
      "docker run -d",
      `--name ${shellQuote(options.name)}`,
      `--restart ${shellQuote(options.restart)}`,
      `--network ${shellQuote(options.network)}`,
      ...portArgs,
      ...envArgs,
      ...mountArgs,
      shellQuote(options.image),
    ];

    await this.shell.run(args.join(" "));
  }
}

function buildEnvArgs(env: Record<string, string> | undefined): string[] {
  if (!env || Object.keys(env).length === 0) {
    return [];
  }

  return Object.entries(env).map(
    ([key, value]) => `--env ${shellQuote(`${key}=${value}`)}`,
  );
}

function buildLabelArgs(labels: Record<string, string> | undefined): string[] {
  if (!labels) {
    return [];
  }
  const args: string[] = [];
  for (const [key, value] of Object.entries(labels)) {
    args.push(`--label ${shellQuote(`${key}=${value}`)}`);
  }
  return args;
}

function containerName(name: string): string {
  return `pr-${name}`;
}

const defaultNetwork = "cabang";
