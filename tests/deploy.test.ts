import { describe, expect, it } from "bun:test";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { buildProgram } from "../src/core/CommandRegistry";
import { DeployCommand } from "../src/commands/DeployCommand";
import type { DockerService } from "../src/services/DockerService";
import type { ShellRunner } from "../src/services/ShellRunner";

class MockDockerService {
  calls: string[] = [];
  private statusCalls = 0;
  status: string | null = null;

  async getContainerStatus(name: string): Promise<string | null> {
    this.calls.push(`status:${name}`);
    this.statusCalls += 1;
    if (this.status !== null) {
      return this.status;
    }
    return this.statusCalls === 1 ? null : "running";
  }

  async runContainer(options: { name: string }): Promise<void> {
    this.calls.push(`run:${options.name}`);
  }

  async restartContainer(name: string): Promise<void> {
    this.calls.push(`restart:${name}`);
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

describe("deploy command", () => {
  it("runs hooks, init once, and starts/restarts the container", async () => {
    const tempRoot = await createTempDir();
    const sourceDir = path.join(tempRoot, "source");
    const targetDir = path.join(tempRoot, "target");
    await fs.mkdir(sourceDir, { recursive: true });
    await fs.mkdir(targetDir, { recursive: true });

    const zipPath = path.join(sourceDir, "app.zip");
    await fs.writeFile(zipPath, "dummy");

    const config = {
      runnerImage: "busybox",
      workDir: "/work",
      domain: ["{name}.example.com"],
      exposed_port: 8080,
      init: ["init-1", "init-2"],
      beforeDeploy: ["before-1"],
      afterDeploy: ["after-1"],
      env: { FOO: "bar" },
      command: "echo run",
    };

    const docker = new MockDockerService();
    const deploy = new DeployCommand({
      shellRunnerFactory: () => ({}) as ShellRunner,
      dockerServiceFactory: () => docker as unknown as DockerService,
      extractor: async (_shell, _zip, extractDir) => {
        const configPath = path.join(extractDir, "cabang.json");
        await fs.writeFile(configPath, JSON.stringify(config));
      },
    });

    const runDeploy = async () => {
      const program = buildProgram([deploy]);
      await program.parseAsync([
        "node",
        "test",
        "deploy",
        "app",
        "--source",
        sourceDir,
        "--target",
        targetDir,
      ]);
    };

    await runDeploy();
    await runDeploy();

    const expected = [
      "hook:init-1",
      "hook:init-2",
      "hook:before-1",
      "status:app",
      "run:app",
      "hook:after-1",
      "hook:before-1",
      "status:app",
      "restart:app",
      "hook:after-1",
    ];

    expect(docker.calls).toEqual(expected);
  });

  it("fails when cabang.json is missing", async () => {
    const tempRoot = await createTempDir();
    const sourceDir = path.join(tempRoot, "source");
    const targetDir = path.join(tempRoot, "target");
    await fs.mkdir(sourceDir, { recursive: true });
    await fs.mkdir(targetDir, { recursive: true });

    const zipPath = path.join(sourceDir, "missing.zip");
    await fs.writeFile(zipPath, "dummy");

    const docker = new MockDockerService();
    let capturedError: string | null = null;
    const deploy = new DeployCommand({
      shellRunnerFactory: () => ({}) as ShellRunner,
      dockerServiceFactory: () => docker as unknown as DockerService,
      extractor: async () => {
        return;
      },
      onError: (error) => {
        capturedError = error instanceof Error ? error.message : String(error);
      },
    });

    const program = buildProgram([deploy]);

    await program.parseAsync([
      "node",
      "test",
      "deploy",
      "missing",
      "--source",
      sourceDir,
      "--target",
      targetDir,
    ]);

    // @ts-ignore
    expect(capturedError).toContain("Missing cabang.json");
  });
});
