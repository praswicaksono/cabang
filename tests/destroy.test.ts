import { describe, expect, it } from "bun:test";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildProgram } from "../src/core/CommandRegistry";
import { DestroyCommand } from "../src/commands/DestroyCommand";
import { fileExists } from "../src/core/FsUtils";
import type { DockerService } from "../src/services/DockerService";
import type { ShellRunner } from "../src/services/ShellRunner";

class MockDockerService {
  calls: string[] = [];
  status: string | null = null;

  async getContainerStatus(name: string): Promise<string | null> {
    this.calls.push(`status:${name}`);
    return this.status;
  }

  async stopContainer(name: string): Promise<void> {
    this.calls.push(`stop:${name}`);
  }

  async removeContainerIfExists(name: string): Promise<void> {
    this.calls.push(`rm:${name}`);
  }

  async runHookCommand(_options: unknown, command: string): Promise<void> {
    this.calls.push(`hook:${command}`);
  }
}

async function createTempDir(): Promise<string> {
  return await fs.mkdtemp(path.join(os.tmpdir(), "cabang-"));
}

describe("destroy command", () => {
  it("stops container, runs hooks, and removes files", async () => {
    const tempRoot = await createTempDir();
    const targetDir = path.join(tempRoot, "target");
    const deployDir = path.join(targetDir, "app");
    await fs.mkdir(deployDir, { recursive: true });

    const config = {
      runnerImage: "busybox",
      workDir: "/work",
      domain: ["{name}.example.com"],
      exposed_port: 8080,
      beforeDestroy: ["cleanup-1", "cleanup-2"],
      env: { FOO: "bar" },
    };

    const configPath = path.join(deployDir, "cabang.json");
    await fs.writeFile(configPath, JSON.stringify(config));

    const docker = new MockDockerService();
    docker.status = "running";

    const destroy = new DestroyCommand({
      shellRunnerFactory: () => ({}) as ShellRunner,
      dockerServiceFactory: () => docker as unknown as DockerService,
      onError: (error) => {
        throw error;
      },
    });

    const program = buildProgram([destroy]);
    await program.parseAsync([
      "node",
      "test",
      "destroy",
      "app",
      "--target",
      targetDir,
    ]);

    const expected = [
      "hook:cleanup-1",
      "hook:cleanup-2",
      "status:app",
      "stop:app",
      "rm:app",
    ];

    expect(docker.calls).toEqual(expected);

    const exists = await fileExists(deployDir);
    expect(exists).toBe(false);
  });
});
