import { describe, expect, it } from "bun:test";
import { buildProgram } from "../src/core/CommandRegistry";
import { InitCommand } from "../src/commands/InitCommand";
import type { DockerService } from "../src/services/DockerService";
import type { ShellRunner } from "../src/services/ShellRunner";

class MockDockerService {
  calls: string[] = [];
  networkId: string | null = null;

  async getNetworkId(name: string): Promise<string | null> {
    this.calls.push(`network:inspect:${name}`);
    return this.networkId;
  }

  async createNetwork(name: string, subnet: string): Promise<void> {
    this.calls.push(`network:create:${name}:${subnet}`);
  }

  async runCaddyProxy(options: {
    name: string;
    image: string;
    network: string;
  }): Promise<void> {
    this.calls.push(
      `proxy:run:${options.name}:${options.image}:${options.network}`,
    );
  }
}

describe("init command", () => {
  it("creates network when it does not exist", async () => {
    const docker = new MockDockerService();
    const init = new InitCommand({
      shellRunnerFactory: () => ({}) as ShellRunner,
      dockerServiceFactory: () => docker as unknown as DockerService,
      onError: (error) => {
        throw error;
      },
    });

    const program = buildProgram([init]);
    await program.parseAsync(["node", "test", "init"]);

    expect(docker.calls).toEqual([
      "network:inspect:cabang",
      "network:create:cabang:10.0.0.0/8",
      "proxy:run:cabang-proxy:lucaslorentz/caddy-docker-proxy:ci-alpine:cabang",
    ]);
  });

  it("skips network creation when it exists", async () => {
    const docker = new MockDockerService();
    docker.networkId = "abc123";

    const init = new InitCommand({
      shellRunnerFactory: () => ({}) as ShellRunner,
      dockerServiceFactory: () => docker as unknown as DockerService,
      onError: (error) => {
        throw error;
      },
    });

    const program = buildProgram([init]);
    await program.parseAsync(["node", "test", "init"]);

    expect(docker.calls).toEqual(["network:inspect:cabang"]);
  });
});
