// One-time configuration helper, separate from the worker. Never print environment contents.
import { parseEnv } from "node:util";
import { readFile, writeFile } from "node:fs/promises";
import { workerEnvironment } from "./environment.ts";
try {
  const source = parseEnv(await readFile(".env.local", "utf8")), selected = workerEnvironment(source);
  await writeFile(".env.ai-importer.local", Object.entries(selected).map(([key, value]) => `${key}=${JSON.stringify(value)}`).join("\n") + "\n", { flag: "wx", mode: 0o600 });
  console.log("Ambiente público do worker criado em .env.ai-importer.local. Segredos do servidor não foram copiados.");
} catch (error) {
  console.error(error instanceof Error && "code" in error && error.code === "EEXIST" ? "Arquivo do worker já existe; preservado. Confira-o localmente se precisar ajustar." : "Não foi possível criar o ambiente público; preencha .env.ai-importer.local pelo exemplo.");
  process.exitCode = 1;
}
