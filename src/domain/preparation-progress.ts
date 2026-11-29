import type { CatalogFile } from "./drive";
import { isTrailDocument, trailFamily, type TrailDocument } from "./drive-organization";
export function documentWork(files: CatalogFile[], documents: TrailDocument[], family: string | null, createdAt: number) {
  const selected = files.filter((f) => isTrailDocument(f) && trailFamily(f) === family);
  const completed: TrailDocument[] = [], pending: CatalogFile[] = [];
  for (const file of selected) {
    const doc = documents.find((d) => d.drive_file_id === file.drive_file_id && d.modified_at === file.modified_at);
    const transient = doc?.error && ["quota", "unavailable", "needs_reconnect"].includes(doc.error);
    const stale = doc?.error && ["no_tasks", "partial"].includes(doc.error) && doc.analyzedAt && Date.parse(doc.analyzedAt) < createdAt;
    if (!doc || transient || stale) pending.push(file); else completed.push(doc);
  }
  return { total: selected.length, completed: completed.length, tasks: completed.reduce((n, d) => n + d.steps.length, 0), warnings: completed.filter((d) => d.error !== null).length, pending };
}
export function readingPercent(completed: number, total: number) {
  return total > 0 ? Math.max(0, Math.min(100, Math.floor(completed / total * 100))) : null;
}
export function mergePreparationProgress<T extends { stage: string; message: string }>(current: T | null, next: Partial<T> & Pick<T, "stage" | "message">, stopped: boolean): T {
  const merged = { ...current, ...next };
  return (stopped && current?.stage === "paused" && next.stage !== "ready" ? { ...merged, stage: current.stage, message: current.message } : merged) as T;
}
