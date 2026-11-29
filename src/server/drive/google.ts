import "server-only";
import { z } from "zod";
import { driveFileSchema, type ScanFolder } from "@/domain/drive";
import type { DriveConfig } from "./config";
import { DRIVE_SCOPE, DRIVE_CONTENT_SCOPE } from "./crypto";

export type DriveErrorCode = "needs_reconnect" | "quota" | "inaccessible" | "unavailable" | "invalid_metadata" | "configuration";
export class DriveError extends Error {
  constructor(public readonly code: DriveErrorCode) { super(code); }
}
type Fetcher = typeof fetch;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
async function request(url: URL, init: RequestInit, fetcher: Fetcher): Promise<Response> {
  for (let attempt = 0; attempt < 3; attempt++) {
    let response: Response;
    try { response = await fetcher(url, { ...init, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(8000) }); }
    catch { if (attempt < 2) { await wait(200 * 2 ** attempt); continue; } throw new DriveError("unavailable"); }
    if (response.ok) return response;
    const body: unknown = await response.json().catch(() => null);
    const parsed = z.object({ error: z.union([z.string(), z.object({ errors: z.array(z.object({ reason: z.string().optional() })).optional() })]).optional() }).safeParse(body);
    const error = parsed.success ? parsed.data.error : undefined;
    const reason = typeof error === "string" ? error : error?.errors?.[0]?.reason;
    if (response.status === 401 || reason === "invalid_grant" || reason === "insufficientPermissions") throw new DriveError("needs_reconnect");
    if (reason === "invalid_client" || reason === "accessNotConfigured" || reason === "serviceDisabled") throw new DriveError("configuration");
    const quota = response.status === 429 || ["rateLimitExceeded", "userRateLimitExceeded", "dailyLimitExceeded"].includes(reason ?? "");
    if (quota || response.status >= 500) {
      if (attempt < 2) { const retry = Number(response.headers.get("retry-after")); await wait(Number.isFinite(retry) && retry > 0 ? Math.min(5000, retry * 1000) : 200 * 2 ** attempt); continue; }
      throw new DriveError(quota ? "quota" : "unavailable");
    }
    throw new DriveError("inaccessible");
  }
  throw new DriveError("unavailable");
}
async function json(response: Response): Promise<unknown> {
  try { return await response.json(); } catch { throw new DriveError("invalid_metadata"); }
}
const tokenSchema = z.object({ access_token: z.string().min(1).max(20000), refresh_token: z.string().min(1).max(20000).optional(), expires_in: z.number().positive().max(86400), token_type: z.string(), scope: z.string().optional() });
async function tokenRequest(config: DriveConfig, params: Record<string, string>, fetcher: Fetcher) {
  const response = await request(new URL("https://oauth2.googleapis.com/token"), { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: config.clientId, client_secret: config.clientSecret, ...params }) }, fetcher);
  const result = tokenSchema.safeParse(await json(response));
  if (!result.success || result.data.token_type.toLowerCase() !== "bearer") throw new DriveError("invalid_metadata");
  if (result.data.scope && !result.data.scope.split(/\s+/).some((scope) => [DRIVE_SCOPE, DRIVE_CONTENT_SCOPE].includes(scope))) throw new DriveError("needs_reconnect");
  return result.data;
}
export function exchangeCode(config: DriveConfig, code: string, verifier: string, fetcher: Fetcher = fetch) {
  return tokenRequest(config, { code, code_verifier: verifier, redirect_uri: config.redirectUri, grant_type: "authorization_code" }, fetcher);
}
export function refreshAccess(config: DriveConfig, refreshToken: string, fetcher: Fetcher = fetch) {
  return tokenRequest(config, { refresh_token: refreshToken, grant_type: "refresh_token" }, fetcher);
}
export async function revokeAccess(token: string, fetcher: Fetcher = fetch) {
  await request(new URL("https://oauth2.googleapis.com/revoke"), { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token }) }, fetcher);
}
function headers(accessToken: string, folder?: Pick<ScanFolder, "id" | "resourceKey">): Record<string, string> {
  return { Authorization: `Bearer ${accessToken}`, ...(folder?.resourceKey ? { "X-Goog-Drive-Resource-Keys": `${folder.id}/${folder.resourceKey}` } : {}) };
}
export async function getDrivePermissionId(accessToken: string, fetcher: Fetcher = fetch): Promise<string> {
  const url = new URL("https://www.googleapis.com/drive/v3/about"); url.searchParams.set("fields", "user(permissionId)");
  const result = z.object({ user: z.object({ permissionId: z.string().min(1).max(200) }) }).safeParse(await json(await request(url, { headers: headers(accessToken) }, fetcher)));
  if (!result.success) throw new DriveError("invalid_metadata");
  return result.data.user.permissionId;
}
export async function getDriveFolder(accessToken: string, folder: { id: string; resourceKey: string | null }, fetcher: Fetcher = fetch) {
  const url = new URL(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(folder.id)}`);
  url.search = new URLSearchParams({ supportsAllDrives: "true", fields: "id,name,mimeType,resourceKey,driveId" }).toString();
  const result = driveFileSchema.safeParse(await json(await request(url, { headers: headers(accessToken, folder) }, fetcher)));
  if (!result.success || result.data.id !== folder.id) throw new DriveError("invalid_metadata");
  if (result.data.mimeType !== "application/vnd.google-apps.folder") throw new DriveError("inaccessible");
  return result.data;
}
export async function fetchDrivePage(accessToken: string, folder: ScanFolder, fetcher: Fetcher = fetch) {
  const url = new URL("https://www.googleapis.com/drive/v3/files");
  url.search = new URLSearchParams({ q: `'${folder.id}' in parents and trashed = false`, pageSize: "100", supportsAllDrives: "true", includeItemsFromAllDrives: "true",
    fields: "nextPageToken,incompleteSearch,files(id,name,mimeType,webViewLink,resourceKey,modifiedTime,videoMediaMetadata(durationMillis),shortcutDetails(targetId,targetMimeType))", ...(folder.pageToken ? { pageToken: folder.pageToken } : {}) }).toString();
  const result = z.object({ files: z.array(driveFileSchema).max(100), nextPageToken: z.string().max(10000).optional(), incompleteSearch: z.boolean().optional() }).safeParse(await json(await request(url, { headers: headers(accessToken, folder) }, fetcher)));
  if (!result.success) throw new DriveError("invalid_metadata");
  return result.data;
}

// Revalidate the snapshot and ancestry before reading content, never follow document links.
export async function assertDriveSnapshot(accessToken: string, fileId: string, resourceKey: string | null, expected: { rootId: string; modifiedAt: string | null }, fetcher: Fetcher = fetch): Promise<void> {
  const pending = [{ id: fileId, depth: 0 }], seen = new Set<string>();
  while (pending.length && seen.size < 50) {
    const current = pending.shift()!;
    if (current.id === expected.rootId) return;
    if (seen.has(current.id) || current.depth > 12) continue;
    seen.add(current.id);
    const url = new URL(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(current.id)}`);
    url.search = new URLSearchParams({ supportsAllDrives: "true", fields: "id,parents,modifiedTime,trashed" }).toString();
    const result = z.object({ id: z.string(), parents: z.array(z.string()).max(20).default([]), modifiedTime: z.string().optional(), trashed: z.boolean().optional() }).safeParse(await json(await request(url, { headers: headers(accessToken, { id: fileId, resourceKey }) }, fetcher)));
    if (!result.success || result.data.id !== current.id || result.data.trashed) throw new DriveError("inaccessible");
    if (current.id === fileId && (!expected.modifiedAt || !result.data.modifiedTime || Date.parse(result.data.modifiedTime) !== Date.parse(expected.modifiedAt))) throw new DriveError("invalid_metadata");
    for (const parent of result.data.parents) pending.push({ id: parent, depth: current.depth + 1 });
  }
  throw new DriveError("inaccessible");
}

export async function fetchDriveDocument(accessToken: string, fileId: string, resourceKey: string | null, fetcher: Fetcher = fetch): Promise<{ mimeType: string; bytes: Uint8Array }> {
  const max = 10 * 1024 * 1024;
  const url = new URL(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`);
  url.search = new URLSearchParams({ supportsAllDrives: "true", fields: "id,mimeType,size,capabilities(canDownload)" }).toString();
  const metadata = z.object({ id: z.string(), mimeType: z.enum(["application/pdf", "text/plain", "application/vnd.google-apps.document"]), size: z.string().optional(), capabilities: z.object({ canDownload: z.boolean() }) }).safeParse(await json(await request(url, { headers: headers(accessToken, { id: fileId, resourceKey }) }, fetcher)));
  if (!metadata.success || metadata.data.id !== fileId || (metadata.data.size !== undefined && (!/^\d+$/.test(metadata.data.size) || Number(metadata.data.size) > max))) throw new DriveError("invalid_metadata");
  if (!metadata.data.capabilities.canDownload) throw new DriveError("inaccessible");
  const docs = metadata.data.mimeType === "application/vnd.google-apps.document";
  url.search = docs ? "mimeType=text%2Fplain" : "alt=media&supportsAllDrives=true";
  if (docs) url.pathname += "/export";
  const response = await request(url, { headers: headers(accessToken, { id: fileId, resourceKey }) }, fetcher);
  if (Number(response.headers.get("content-length")) > max || !response.body) { await response.body?.cancel(); throw new DriveError("invalid_metadata"); }
  const reader = response.body.getReader(); const chunks: Uint8Array[] = []; let length = 0;
  try {
    for (;;) { const next = await reader.read(); if (next.done) break; length += next.value.length; if (length > max) { await reader.cancel(); throw new DriveError("invalid_metadata"); } chunks.push(next.value); }
  } catch (error) { if (error instanceof DriveError) throw error; throw new DriveError("unavailable"); }
  finally { reader.releaseLock(); }
  const bytes = new Uint8Array(length); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return { mimeType: docs ? "text/plain" : metadata.data.mimeType, bytes };
}
