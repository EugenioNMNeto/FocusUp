export async function processItem<Source, Result>(fileId: string, operations: { load: () => Promise<Source>; classify: (source: Source) => Promise<Result>; save: (source: Source, result: Result) => Promise<void>; saveError?: (source: Source, code: string) => Promise<void> }) {
  let source: Source;
  const code = (error: unknown) => error instanceof Error && /^[a-z_]+$/.test(error.message) ? error.message : "classification_failed";
  try { source = await operations.load(); }
  catch (error) { return { fileId, stage: "source" as const, error: code(error) }; }
  let result: Result;
  try { result = await operations.classify(source); }
  catch (error) {
    const message = code(error);
    try { await operations.saveError?.(source, message); } catch { return { fileId, source, stage: "classification" as const, error: message, persistence: "unconfirmed" as const }; }
    return { fileId, source, stage: "classification" as const, error: message };
  }
  try { await operations.save(source, result); }
  catch { return { fileId, source, result, stage: "commit" as const, error: "commit_unconfirmed" }; }
  return { fileId, source, result, stage: "complete" as const };
}
