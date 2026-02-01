import { promises as fs } from "node:fs";
import { z } from "zod";

export const cabangConfigSchema = z.object({
  runnerImage: z.string().min(1),
  workDir: z.string().min(1),
  domain: z.array(z.string().min(1)),
  exposed_port: z.number().int(),
  beforeDeploy: z.array(z.string()).optional(),
  afterDeploy: z.array(z.string()).optional(),
  beforeDestroy: z.array(z.string()).optional(),
  init: z.array(z.string()).optional(),
  env: z.record(z.string(), z.string()).optional(),
  command: z.string().optional(),
});

export type CabangConfig = z.infer<typeof cabangConfigSchema>;

export async function loadCabangConfig(
  configPath: string,
): Promise<CabangConfig> {
  const raw = await fs.readFile(configPath, "utf8");
  const parsed = JSON.parse(raw) as unknown;
  return cabangConfigSchema.parse(parsed);
}
