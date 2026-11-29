import { z } from "zod";
export const driveIdSchema = z.string().regex(/^[A-Za-z\d_-]{10,200}$/);
const resourceKeySchema = z.string().regex(/^[A-Za-z\d_-]{1,200}$/);
export function parseDriveFolder(value: string): { id: string; resourceKey: string | null } {
  const input = value.trim();
  if (driveIdSchema.safeParse(input).success) return { id: input, resourceKey: null };
  const url = new URL(input);
  if (url.protocol !== "https:" || url.hostname !== "drive.google.com" || url.port || url.username || url.password) throw new Error("Use o ID ou link de uma pasta do Google Drive.");
  const id = driveIdSchema.parse(url.pathname.match(/\/folders\/([A-Za-z\d_-]+)(?:\/|$)/)?.[1] ?? url.searchParams.get("id"));
  const resourceKey = url.searchParams.get("resourcekey");
  return { id, resourceKey: resourceKey === null ? null : resourceKeySchema.parse(resourceKey) };
}
export const driveFileSchema = z.object({
  id: driveIdSchema, name: z.string().min(1).max(1024), mimeType: z.string().min(1).max(200),
  webViewLink: z.string().optional(), resourceKey: resourceKeySchema.optional(), modifiedTime: z.string().optional(), driveId: z.string().optional(),
  videoMediaMetadata: z.object({ durationMillis: z.string().optional() }).optional(),
  shortcutDetails: z.object({ targetId: z.string().optional(), targetMimeType: z.string().optional() }).optional(),
});
export type DriveFile = z.infer<typeof driveFileSchema>;
export type CatalogFile = { drive_file_id: string; title: string; url: string; mime_type: string; folder_path: string; duration_seconds: number | null; modified_at: string | null };
export type ScanFolder = { id: string; path: string; depth: number; resourceKey: string | null; pageToken: string | null };
export type ScanCursor = { rootId: string; rootName: string; queue: ScanFolder[]; visited: string[]; seen: string[]; skippedShortcuts: number; partial: boolean };
export const scanCursorSchema: z.ZodType<ScanCursor> = z.object({ rootId: driveIdSchema, rootName: z.string(), queue: z.array(z.object({ id: driveIdSchema, path: z.string().max(2048), depth: z.number().int().min(0).max(12), resourceKey: z.string().nullable(), pageToken: z.string().nullable() })).max(50000), visited: z.array(driveIdSchema).max(50000), seen: z.array(driveIdSchema).max(50000), skippedShortcuts: z.number().int().nonnegative(), partial: z.boolean() });
export function initialScan(rootId: string, rootName: string, resourceKey: string | null): ScanCursor {
  return { rootId, rootName, queue: [{ id: rootId, path: rootName.slice(0, 1024), depth: 0, resourceKey, pageToken: null }], visited: [rootId], seen: [], skippedShortcuts: 0, partial: false };
}
export function normalizeDriveFile(file: DriveFile, path: string): CatalogFile {
  let url = new URL(`https://drive.google.com/open?id=${encodeURIComponent(file.id)}`);
  if (file.webViewLink) {
    try { const candidate = new URL(file.webViewLink); if (candidate.protocol === "https:" && ["drive.google.com", "docs.google.com"].includes(candidate.hostname) && !candidate.port && !candidate.username && !candidate.password && candidate.toString().length <= 1800) url = candidate; } catch { /* Leave room for a resource key within the material URL limit. */ }
  }
  if (file.resourceKey && resourceKeySchema.safeParse(file.resourceKey).success) url.searchParams.set("resourcekey", file.resourceKey);
  const millis = file.videoMediaMetadata?.durationMillis;
  const seconds = millis && /^\d+$/.test(millis) ? Math.floor(Number(millis) / 1000) : null;
  return { drive_file_id: file.id, title: file.name, url: url.toString(), mime_type: file.mimeType, folder_path: path,
    duration_seconds: seconds !== null && Number.isFinite(seconds) && seconds >= 0 && seconds <= 864000 ? seconds : null,
    modified_at: file.modifiedTime && Number.isFinite(Date.parse(file.modifiedTime)) ? new Date(file.modifiedTime).toISOString() : null };
}
export function advanceScan(previous: ScanCursor, page: { files: DriveFile[]; nextPageToken?: string; incompleteSearch?: boolean }) {
  const cursor = structuredClone(previous);
  const folder = cursor.queue[0];
  const files: CatalogFile[] = [];
  if (!folder) return { cursor, files, status: cursor.partial ? "partial" as const : "ready" as const };
  if (page.incompleteSearch) cursor.partial = true;
  for (const file of page.files) {
    if (file.mimeType === "application/vnd.google-apps.shortcut") { cursor.skippedShortcuts++; continue; }
    if (cursor.seen.length + cursor.visited.length >= 50000) { cursor.partial = true; cursor.queue = []; break; }
    if (file.mimeType === "application/vnd.google-apps.folder") {
      if (cursor.visited.includes(file.id)) continue;
      const path = `${folder.path}/${file.name}`;
      if (folder.depth >= 12 || path.length > 2048) { cursor.partial = true; continue; }
      cursor.visited.push(file.id); cursor.queue.push({ id: file.id, path, depth: folder.depth + 1, resourceKey: file.resourceKey ?? null, pageToken: null });
    } else if (!cursor.seen.includes(file.id)) { cursor.seen.push(file.id); files.push(normalizeDriveFile(file, folder.path)); }
  }
  if (cursor.queue.length) {
    if (page.nextPageToken) cursor.queue[0]!.pageToken = page.nextPageToken;
    else {
      cursor.queue.shift();
      // Reach real material sooner in broad trees, including queues saved by older scans.
      // Finish the current folder's pages before changing folders.
      const deepest = cursor.queue.reduce((best, pending, index, queue) => pending.depth > queue[best]!.depth ? index : best, 0);
      if (deepest > 0) cursor.queue.unshift(...cursor.queue.splice(deepest, 1));
    }
  }
  return { cursor, files, status: cursor.queue.length ? "syncing" as const : cursor.partial ? "partial" as const : "ready" as const };
}
