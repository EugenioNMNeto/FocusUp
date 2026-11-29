import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile, rename } from "node:fs/promises";
import { join } from "node:path";
import { inputSchema, validateClassification, type ClassificationInput } from "../../src/domain/material-classification.ts";
export function cacheKey(input: ClassificationInput, model: string, digest: string, version: string) {
  return createHash("sha256").update(JSON.stringify([inputSchema.parse(input), model, digest, version])).digest("hex");
}
export async function readCache(directory: string, key: string, input: ClassificationInput) {
  if (!/^[a-f0-9]{64}$/.test(key)) throw new Error("invalid_cache_key");
  try { return validateClassification(JSON.parse(await readFile(join(directory, `${key}.json`), "utf8")), input); } catch { return null; }
}
export async function writeCache(directory: string, key: string, value: unknown) {
  if (!/^[a-f0-9]{64}$/.test(key)) throw new Error("invalid_cache_key");
  await mkdir(directory, { recursive: true });
  const temporary = join(directory, `${key}.${randomUUID()}.tmp`);
  await writeFile(temporary, JSON.stringify(value), { mode: 0o600 });
  await rename(temporary, join(directory, `${key}.json`));
}
