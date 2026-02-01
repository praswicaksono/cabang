import { promises as fs } from "node:fs";

export async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

export async function ensureFileExists(
  filePath: string,
  message: string,
): Promise<void> {
  const exists = await fileExists(filePath);
  if (!exists) {
    throw new Error(message);
  }
}
