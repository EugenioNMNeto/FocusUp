import { readFile, mkdir, writeFile } from "node:fs/promises";
import { resolve, join } from "node:path";
import { createHash } from "node:crypto";
import { createInterface } from "node:readline/promises";
import { emitKeypressEvents } from "node:readline";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { inputSchema, CLASSIFIER_VERSION, groupClassifications, type ClassificationInput, type Classification } from "../../src/domain/material-classification.ts";
import { classify } from "./classifier.ts";
import { ollamaConfig, localModel, PROMPT_VERSION } from "./ollama.ts";
import { cacheKey } from "./cache.ts";
import { getSupabaseConfig } from "../../src/server/supabase/config.ts";
import { processItem } from "./processing.ts";

const args = process.argv.slice(2), flag = (name: string) => { const index = args.indexOf(name); return index < 0 ? undefined : args[index + 1]; };
const metadataOf = ({ fileId, title, path, mimeType, modifiedAt }: ClassificationInput) => ({ fileId, title, path, mimeType, modifiedAt });
async function password() {
  if (!process.stdin.isTTY) throw new Error("interactive_login_required");
  process.stdout.write("Senha FocusUp (oculta): "); emitKeypressEvents(process.stdin); process.stdin.setRawMode(true); process.stdin.resume();
  return new Promise<string>((accept, reject) => {
    let value = "";
    const done = () => { process.stdin.off("keypress", press); process.stdin.setRawMode(false); process.stdin.pause(); process.stdout.write("\n"); };
    const press = (text: string, key: { name?: string; ctrl?: boolean }) => {
      if (key.ctrl && key.name === "c") { done(); reject(new Error("import_interrupted")); }
      else if (key.name === "return") { done(); accept(value); }
      else if (key.name === "backspace") value = value.slice(0, -1);
      else if (text && !key.ctrl && !/[\x00-\x1f\x7f]/.test(text)) value += text;
    };
    process.stdin.on("keypress", press);
  });
}
function appOrigin(value: string) {
  const url = new URL(value);
  if (url.username || url.password || url.pathname !== "/" || url.search || url.hash || (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)))) throw new Error("invalid_app_url");
  return url.origin;
}
async function main() {
  if (args.includes("--help")) { console.log("npm.cmd run ai:import -- --limit 10\nLogin FocusUp no terminal; senha oculta. Ctrl+C interrompe; repetir retoma pelo cache.\n--sample-file <json> testa até 20 fontes autorizadas locais sem gravar no Supabase.\nOLLAMA_URL loopback; OLLAMA_MODEL=qwen3:8b ou qwen3:4b. Nunca configure service role para o processador."); return; }
  const limit = z.coerce.number().int().min(1).max(20).parse(flag("--limit") ?? 10);
  const config = ollamaConfig(process.env), digest = await localModel(config);
  const directory = resolve(".focusup-ai"), start = performance.now(), version = `${CLASSIFIER_VERSION}/${PROMPT_VERSION}`;
  const controller = new AbortController(); process.once("SIGINT", () => controller.abort());
  let inputs: ClassificationInput[] = [], ids: string[] = [], account = "local-sample";
  let api: ((body: unknown) => Promise<unknown>) | null = null;
  const sampleFile = flag("--sample-file");
  if (sampleFile) {
    const content = await readFile(resolve(sampleFile), "utf8");
    if (Buffer.byteLength(content) > 256000) throw new Error("sample_too_large");
    inputs = z.array(inputSchema).min(1).max(20).parse(JSON.parse(content)).slice(0, limit);
    ids = inputs.map((i) => i.fileId);
  } else {
    const publicConfig = getSupabaseConfig(process.env);
    if (!publicConfig) throw new Error("public_supabase_configuration_required");
    const { url, key } = publicConfig;
    const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: true, detectSessionInUrl: false } });
    let bearer = process.env.FOCUSUP_IMPORT_ACCESS_TOKEN;
    if (!bearer) {
      if (!process.stdin.isTTY) throw new Error("interactive_login_required");
      const terminal = createInterface({ input: process.stdin, output: process.stdout });
      const email = await terminal.question("E-mail da conta FocusUp: "); terminal.close();
      const secret = await password();
      const auth = await client.auth.signInWithPassword({ email: email.trim(), password: secret });
      if (auth.error || !auth.data.session) throw new Error("login_failed");
      bearer = auth.data.session.access_token;
    }
    const user = await client.auth.getUser(bearer); if (!user.data.user || user.error) throw new Error("login_failed");
    account = createHash("sha256").update(user.data.user.id).digest("hex").slice(0, 24);
    const origin = appOrigin(process.env.APP_URL ?? "http://localhost:3000");
    api = async (body) => {
      if (!process.env.FOCUSUP_IMPORT_ACCESS_TOKEN) bearer = (await client.auth.getSession()).data.session?.access_token ?? bearer;
      const response = await fetch(`${origin}/api/ai-importer`, { method: "POST", redirect: "error", headers: { "Content-Type": "application/json", Authorization: `Bearer ${bearer}` }, body: JSON.stringify(body), signal: AbortSignal.any([controller.signal, AbortSignal.timeout(60000)]) });
      if (!response.ok) { const data = await response.json().catch(() => ({})); throw new Error(typeof data.error === "string" && /^[a-z_]+$/.test(data.error) ? data.error : "app_request_failed"); }
      return response.json();
    };
    const sample = z.object({ files: z.array(z.string()).max(20) }).parse(await api({ action: "sample", limit })); ids = sample.files;
  }
  const cacheDirectory = join(directory, account), results: { fileId: string; input?: Omit<ClassificationInput, "text">; result?: Classification; error?: string; origin?: string; milliseconds?: number; textStatus?: string; stage?: string }[] = [];
  console.log(`Amostra limitada: ${ids.length} arquivo(s). Modelo local: ${config.model}.`);
  for (const [index, id] of ids.entries()) {
    if (controller.signal.aborted) break;
    const item = await processItem(id, {
      load: async () => {
        if (api) return z.object({ input: inputSchema, ticket: z.unknown(), textStatus: z.string() }).parse(await api({ action: "source", fileId: id }));
        const input = inputs[index]; if (!input) throw new Error("source_unavailable");
        return { input, ticket: null as unknown, textStatus: "local_sample" };
      },
      classify: (source) => classify(source.input, config, digest, cacheDirectory, controller.signal),
      save: async (source, result) => { if (api) await api({ action: "commit", data: { input: source.input, ticket: source.ticket, hash: result.hash, model: config.model, digest, version: result.version, origin: result.origin, result: result.value, error: null } }); },
      saveError: async (source, code) => { if (api && !controller.signal.aborted) await api({ action: "commit", data: { input: source.input, ticket: source.ticket, hash: cacheKey(source.input, config.model, digest, version), model: config.model, digest, version, origin: "ollama", result: null, error: code === "classification_conflict" ? code : "classification_failed" } }); },
    });
    results.push({ fileId: id, input: item.source ? metadataOf(item.source.input) : undefined, result: item.result?.value, origin: item.result?.origin, milliseconds: item.result?.metrics.milliseconds, textStatus: item.source?.textStatus, error: item.error, stage: item.stage });
    console.log(item.error ? `${index + 1}/${ids.length}: falha (${item.error}); repetir permite retomar.` : `${index + 1}/${ids.length}: ${item.result?.origin}, ${item.result?.metrics.milliseconds} ms, ${item.result?.value.category}.`);
  }
  const valid = results.flatMap((r) => r.result ? [r.result] : []);
  await mkdir(cacheDirectory, { recursive: true });
  await writeFile(join(cacheDirectory, "sample-report.json"), JSON.stringify({ model: config.model, digest, version, at: new Date().toISOString(), milliseconds: Math.round(performance.now() - start), completed: results.length, planned: ids.length, interrupted: controller.signal.aborted, success: valid.length, errors: results.filter((r) => r.error).length, groups: groupClassifications(valid), results }, null, 2), { mode: 0o600 });
  console.log(`Relatório privado em .focusup-ai/${account}/sample-report.json. ${valid.length} classificação(ões) válida(s). Nenhum roteiro/progresso de estudo foi alterado.`);
  if (results.some((r) => r.error) || controller.signal.aborted) process.exitCode = 1;
}
try { await main(); } catch (error) {
  console.error(error instanceof Error && /^[a-z_]+$/.test(error.message) ? error.message : "importer_failed"); process.exitCode = 1;
}
