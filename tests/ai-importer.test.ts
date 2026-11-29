import { describe, expect, it } from "vitest";
import { ollamaConfig, classifyWithOllama } from "../scripts/ai-importer/ollama";
import { cacheKey } from "../scripts/ai-importer/cache";
import { readCache, writeCache } from "../scripts/ai-importer/cache";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { workerEnvironment } from "../scripts/ai-importer/environment";
const input = { fileId: "fixture_video_001", title: "Ortografia.mp4", path: "Curso/Português/Aula 00 - Ortografia", mimeType: "video/mp4", modifiedAt: null, text: "" };
const classification = { fileId: input.fileId, subject: "Português", topic: "Ortografia", teacher: null, course: null, lesson: 0, category: "theory_video", level: "unknown", confidence: "medium", evidence: [{ field: "subject", quote: "Português" }, { field: "topic", quote: "Ortografia" }, { field: "lesson", quote: "Aula 00" }, { field: "category", quote: "Ortografia.mp4" }] };
describe("Ollama local", () => {
  it("copia apenas configuração pública para o ambiente dedicado do worker", () => {
    const output = workerEnvironment({ NEXT_PUBLIC_SUPABASE_URL: "https://fixture.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: "sb_publishable_fixture", APP_URL: "http://localhost:3000", SUPABASE_SERVICE_ROLE_KEY: "private-fixture", TOKEN_ENCRYPTION_KEY: "private-fixture", GOOGLE_CLIENT_SECRET: "private-fixture" });
    expect(Object.keys(output).sort()).toEqual(["APP_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "NEXT_PUBLIC_SUPABASE_URL", "OLLAMA_MODEL", "OLLAMA_URL"]);
    expect(JSON.stringify(output)).not.toContain("private-fixture");
  });
  it("recusa endpoints públicos, credenciais, caminhos e modelos cloud", () => {
    expect(ollamaConfig({}).url).toBe("http://localhost:11434");
    for (const url of ["https://ollama.com", "http://192.168.1.5:11434", "http://user:pass@localhost:11434", "http://localhost:11434/api"]) expect(() => ollamaConfig({ OLLAMA_URL: url })).toThrow();
    expect(() => ollamaConfig({ OLLAMA_MODEL: "qwen3:8b-cloud" })).toThrow();
  });
  it("envia schema e trata documentos como dados; valida a resposta e registra métricas", async () => {
    let payload: Record<string, unknown> = {};
    const result = await classifyWithOllama(input, ollamaConfig({}), async (_url, init) => { payload = JSON.parse(String(init?.body)); return Response.json({ message: { content: JSON.stringify(classification) }, done: true, eval_count: 80, total_duration: 1000000000 }); });
    expect(result.value.topic).toBe("Ortografia");
    expect(result.metrics.outputTokens).toBe(80);
    expect(payload.format).toHaveProperty("properties");
    expect(payload.stream).toBe(false);
    expect(JSON.stringify(payload.messages)).toContain("não confiáveis");
  });
  it("limita retries e nunca aceita IDs inventados", async () => {
    let calls = 0;
    await expect(classifyWithOllama(input, ollamaConfig({}), async () => { calls++; return Response.json({ message: { content: JSON.stringify({ ...classification, fileId: "inventado" }) }, done: true }); })).rejects.toThrow();
    expect(calls).toBeLessThanOrEqual(2);
  });
  it("preserva aula e disciplina comprovadas pelas regras quando o modelo confunde a parte do vídeo", async () => {
    const response = { ...classification, lesson: 7, subject: null, evidence: classification.evidence.filter((e) => e.field === "topic" || e.field === "category") };
    const result = await classifyWithOllama(input, ollamaConfig({}), async () => Response.json({ message: { content: JSON.stringify(response) }, done: true }));
    expect(result.value.lesson).toBe(0);
    expect(result.value.subject).toBe("Português");
  });
  it("invalida cache com fonte, versão do modelo, texto ou prompt alterados", () => {
    const key = cacheKey(input, "qwen3:8b", "digest1", "v1");
    expect(cacheKey({ ...input }, "qwen3:8b", "digest1", "v1")).toBe(key);
    for (const other of [cacheKey({ ...input, text: "novo texto" }, "qwen3:8b", "digest1", "v1"), cacheKey({ ...input, modifiedAt: "2026-11-29" }, "qwen3:8b", "digest1", "v1"), cacheKey(input, "qwen3:4b", "digest1", "v1"), cacheKey(input, "qwen3:8b", "digest2", "v1"), cacheKey(input, "qwen3:8b", "digest1", "v2")]) expect(other).not.toBe(key);
  });
  it("retoma cache válido e recusa saída corrompida sem propagá-la", async () => {
    const directory = await mkdtemp(join(tmpdir(), "focusup-ai-test-")), key = cacheKey(input, "model", "digest", "v1");
    try {
      await writeCache(directory, key, classification);
      expect((await readCache(directory, key, input))?.topic).toBe("Ortografia");
      await writeCache(directory, key, { ...classification, topic: "Assunto inventado" });
      expect(await readCache(directory, key, input)).toBeNull();
      await expect(readCache(directory, "../outside", input)).rejects.toThrow("invalid_cache_key");
    } finally { await rm(directory, { recursive: true, force: true }); }
  });
});
