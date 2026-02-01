import { spawn } from "node:child_process";

export type ShellRunResult = {
  stdout: string;
  stderr: string;
  exitCode: number;
};

export type ShellRunOptions = {
  dryRun?: boolean;
  verbose?: boolean;
  stream?: boolean;
};

export class ShellRunner {
  private dryRun: boolean;
  private verbose: boolean;
  private stream: boolean;

  constructor(options: ShellRunOptions) {
    this.dryRun = Boolean(options.dryRun);
    this.verbose = Boolean(options.verbose);
    this.stream = Boolean(options.stream ?? options.verbose);
  }

  async run(command: string): Promise<ShellRunResult> {
    const result = await this.runAllowFailure(command);
    if (result.exitCode !== 0) {
      const message =
        result.stderr.trim() ||
        `Command failed with exit code ${result.exitCode}`;
      throw new Error(`${message}\nCommand: ${command}`);
    }
    return result;
  }

  async runAllowFailure(command: string): Promise<ShellRunResult> {
    if (this.dryRun) {
      console.log(`[dry-run] ${command}`);
      return { stdout: "", stderr: "", exitCode: 0 };
    }

    if (this.verbose) {
      console.log(`[exec] ${command}`);
    }

    return await execCommand(command, this.stream);
  }
}

function execCommand(
  command: string,
  stream: boolean,
): Promise<ShellRunResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, {
      shell: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";

    child.stdout.on("data", (chunk) => {
      const text = chunk.toString();
      stdout += text;
      if (stream) {
        process.stdout.write(text);
      }
    });
    child.stderr.on("data", (chunk) => {
      const text = chunk.toString();
      stderr += text;
      if (stream) {
        process.stderr.write(text);
      }
    });
    child.on("error", (error) => {
      reject(error);
    });
    child.on("close", (code) => {
      resolve({ stdout, stderr, exitCode: code ?? 1 });
    });
  });
}
