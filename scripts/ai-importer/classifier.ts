import { CLASSIFIER_VERSION, inputSchema, ruleClassification, type ClassificationInput } from "../../src/domain/material-classification.ts";
import { cacheKey, readCache, writeCache } from "./cache.ts";
import { classifyWithOllama, PROMPT_VERSION, type OllamaConfig } from "./ollama.ts";
export async function classify(input: ClassificationInput, config: OllamaConfig, digest: string, directory: string, signal?: AbortSignal) {
  inputSchema.parse(input);
  const version = `${CLASSIFIER_VERSION}/${PROMPT_VERSION}`, hash = cacheKey(input, config.model, digest, version);
  const rules = ruleClassification(input);
  const cached = await readCache(directory, hash, input);
  if (cached) return { value: cached, hash, origin: "cache" as const, version, metrics: { milliseconds: 0, outputTokens: null } };
  if (rules && ["trail", "mock", "mentoring"].includes(rules.category)) {
    await writeCache(directory, hash, rules);
    return { value: rules, hash, origin: "rules" as const, version, metrics: { milliseconds: 0, outputTokens: null } };
  }
  const result = await classifyWithOllama(input, config, fetch, signal);
  // A model may refine metadata, but cannot silently move a clearly identified subject.
  if (rules?.subject && result.value.subject !== rules.subject) throw new Error("classification_conflict");
  await writeCache(directory, hash, result.value);
  return { ...result, hash, origin: "ollama" as const, version };
}
