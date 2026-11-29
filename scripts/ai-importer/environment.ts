export function workerEnvironment(source: Record<string, string | undefined>) {
  const selected: Record<string, string> = {};
  for (const key of ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "APP_URL", "OLLAMA_URL", "OLLAMA_MODEL"]) if (source[key]) selected[key] = source[key]!;
  selected.OLLAMA_URL ??= "http://localhost:11434";
  selected.OLLAMA_MODEL ??= "qwen3:8b";
  return selected;
}
