type SyncConnection = { id: string; runId: string | null; status: string };
type SyncOutcome = { kind: "finished" | "paused" | "error" | "changed" | "limit"; message?: string; status?: string };
export async function continueDriveScan<T extends SyncConnection>(input: {
  connectionId: string; runId: string; shouldStop: () => boolean;
  step: () => Promise<{ error?: string; overview?: { connection: T | null } }>;
  onProgress: (connection: T) => void;
}): Promise<SyncOutcome> {
  // Each iteration is a separate paginated request with a persisted server cursor.
  for (let page = 0; page < 50000; page++) {
    if (input.shouldStop()) return { kind: "paused" };
    const response = await input.step();
    const next = response.overview?.connection;
    if (next) input.onProgress(next);
    if (response.error) return { kind: "error", message: response.error };
    if (!next || next.id !== input.connectionId || next.runId !== input.runId) return { kind: "changed" };
    if (next.status !== "syncing") return { kind: "finished", status: next.status };
  }
  return { kind: "limit" };
}
export function scanFolderProgress(cursor: { visited: string[]; queue: { path: string }[]; partial: boolean }) {
  return { completedFolders: cursor.partial ? null : Math.max(0, cursor.visited.length - cursor.queue.length), currentPath: cursor.queue[0]?.path ?? null };
}
