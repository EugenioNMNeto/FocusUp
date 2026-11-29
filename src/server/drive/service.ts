import "server-only";
import { randomUUID } from "node:crypto";
import { cache } from "react";
import { z } from "zod";
import { requireUser } from "../auth";
import { createClient } from "../supabase/server";
import { advanceScan, initialScan, parseDriveFolder, scanCursorSchema, type CatalogFile } from "@/domain/drive";
import { getDriveConfig, type DriveConfig } from "./config";
import { decryptSecret, encryptSecret, DRIVE_SCOPE, DRIVE_CONTENT_SCOPE } from "./crypto";
import { DriveError, exchangeCode, refreshAccess, getDrivePermissionId, getDriveFolder, fetchDrivePage, revokeAccess } from "./google";
import { backendOperation, readConnection, connectionSchema, DriveStoreError, type DriveConnection } from "./store";
import { scanFolderProgress } from "@/domain/drive-sync";

export type PublicDriveConnection = { id: string; runId: string | null; status: string; rootId: string | null; rootName: string | null; seen: number; pendingFolders: number; skippedShortcuts: number; lastSyncedAt: string | null; error: string | null; canReadDocuments: boolean; completedFolders: number | null; currentPath: string | null };
export type DriveOverview = { configured: boolean; databaseReady: boolean; connection: PublicDriveConnection | null; error?: string };
export type CatalogEntry = CatalogFile & { available: boolean };
export function driveMessage(error: unknown): string {
  const code = error instanceof DriveError || error instanceof DriveStoreError ? error.code : "unavailable";
  const messages: Record<string, string> = {
    configuration: "A configuração Google/servidor está incompleta ou inválida. Confira as credenciais e a ativação da Drive API conforme o README.",
    migration: "Aplique a migração 005 do Google Drive no Supabase e recarregue a página.",
    changed: "A conexão ou a pasta mudou em outra aba. Atualize esta página antes de continuar.",
    busy: "Há outra operação em andamento. Aguarde alguns instantes e tente retomar.",
    storage: "Não foi possível salvar a conexão ou o catálogo. Confira a migração e a chave exclusiva do servidor.",
    needs_reconnect: "O Google precisa de uma nova autorização. Reconecte a conta para continuar.",
    quota: "O limite temporário do Google foi atingido. O catálogo parcial foi preservado; tente retomar em alguns minutos.",
    inaccessible: "A pasta não está acessível nesta conta ou o link não aponta para uma pasta. Confira o compartilhamento e escolha a pasta original.",
    invalid_metadata: "O Google retornou metadados que não puderam ser processados. O catálogo anterior foi preservado.",
    unavailable: "Não foi possível concluir a operação. Confira a conexão e tente novamente; os dados anteriores foram preservados.",
  };
  return messages[code] ?? messages.unavailable!;
}
export function publicConnection(connection: DriveConnection): PublicDriveConnection {
  const cursor = scanCursorSchema.safeParse(connection.cursor);
  const folders = cursor.success ? scanFolderProgress(cursor.data) : { completedFolders: null, currentPath: null };
  return { id: connection.connection_id, runId: connection.run_id, status: connection.sync_status, rootId: connection.root_folder_id, rootName: connection.root_name,
    ...folders,
    seen: cursor.success ? cursor.data.seen.length : 0, pendingFolders: cursor.success ? cursor.data.queue.length : 0, skippedShortcuts: cursor.success ? cursor.data.skippedShortcuts : 0,
    lastSyncedAt: connection.last_synced_at, canReadDocuments: connection.scopes.includes(DRIVE_CONTENT_SCOPE), error: connection.error_code ? driveMessage(new DriveError(connection.error_code as DriveError["code"])) : null };
}
export const getDriveOverview = cache(async (): Promise<DriveOverview> => {
  const user = await requireUser();
  if (!getDriveConfig(process.env)) return { configured: false, databaseReady: false, connection: null };
  try { const connection = await readConnection(user.id); return { configured: true, databaseReady: true, connection: connection ? publicConnection(connection) : null }; }
  catch (error) { return { configured: true, databaseReady: false, connection: null, error: driveMessage(error) }; }
});
export async function getDriveCatalog(rootId: string | null, page = 0, query = ""): Promise<{ entries: CatalogEntry[]; total: number; page: number; error?: string }> {
  const user = await requireUser();
  const safePage = Math.min(100, Math.max(0, Math.floor(page) || 0));
  if (!rootId) return { entries: [], total: 0, page: safePage };
  try {
    const client = await createClient();
    let request = client.from("drive_catalog").select("drive_file_id,title,url,mime_type,folder_path,duration_seconds,modified_at,available", { count: "exact" }).eq("user_id", user.id).eq("root_folder_id", rootId);
    if (query.trim()) request = request.ilike("title", `%${query.trim().slice(0, 240).replace(/[\\%_*]/g, "\\$&")}%`);
    const result = await request.order("folder_path").order("title").order("drive_file_id").range(safePage * 50, safePage * 50 + 49).returns<CatalogEntry[]>();
    return result.error ? { entries: [], total: 0, page: safePage, error: "Não foi possível carregar o catálogo. Tente recarregar a página." } : { entries: result.data ?? [], total: result.count ?? 0, page: safePage };
  } catch { return { entries: [], total: 0, page: safePage, error: "Não foi possível carregar o catálogo. Confira a conexão." }; }
}
function config(): DriveConfig { const result = getDriveConfig(process.env); if (!result) throw new DriveStoreError("configuration"); return result; }
async function accessToken(userId: string, connection: DriveConnection, force = false): Promise<string> {
  const c = config();
  if (!force && Date.parse(connection.access_expires_at) > Date.now() + 30000) return decryptSecret(connection.encrypted_access_token, c.encryptionKey, `access:${userId}`);
  try {
    const token = await refreshAccess(c, decryptSecret(connection.encrypted_refresh_token, c.encryptionKey, `refresh:${userId}`));
    await backendOperation("token", userId, connection.connection_id, { access_cipher: encryptSecret(token.access_token, c.encryptionKey, `access:${userId}`), refresh_cipher: token.refresh_token ? encryptSecret(token.refresh_token, c.encryptionKey, `refresh:${userId}`) : null, expires_at: new Date(Date.now() + token.expires_in * 1000).toISOString() });
    return token.access_token;
  } catch (error) {
    if (error instanceof DriveError && error.code === "needs_reconnect") await backendOperation("reconnect", userId, connection.connection_id);
    throw error;
  }
}
export async function withAccess<T>(userId: string, connection: DriveConnection, operation: (token: string) => Promise<T>): Promise<T> {
  try { return await operation(await accessToken(userId, connection)); }
  catch (error) { if (!(error instanceof DriveError) || error.code !== "needs_reconnect") throw error; return operation(await accessToken(userId, connection, true)); }
}
export async function saveOAuthGrant(userId: string, code: string, verifier: string, attemptId: string) {
  const c = config();
  const token = await exchangeCode(c, code, verifier);
  const accountId = await getDrivePermissionId(token.access_token);
  if (!token.refresh_token) {
    const existing = await readConnection(userId);
    if (!existing || existing.google_permission_id !== accountId) throw new DriveError("needs_reconnect");
    try { decryptSecret(existing.encrypted_refresh_token, c.encryptionKey, `refresh:${userId}`); } catch { throw new DriveError("needs_reconnect"); }
  }
  await backendOperation("connect", userId, randomUUID(), { attempt_id: attemptId, account_id: accountId, access_cipher: encryptSecret(token.access_token, c.encryptionKey, `access:${userId}`),
    refresh_cipher: token.refresh_token ? encryptSecret(token.refresh_token, c.encryptionKey, `refresh:${userId}`) : null, expires_at: new Date(Date.now() + token.expires_in * 1000).toISOString(), scopes: [...new Set([DRIVE_SCOPE, ...(token.scope ? token.scope.split(/\s+/) : [DRIVE_CONTENT_SCOPE])])] });
}
export async function beginScan(userId: string, input: string) {
  const root = parseDriveFolder(input);
  const connection = await readConnection(userId);
  if (!connection || connection.sync_status === "needs_reconnect") throw new DriveError("needs_reconnect");
  if (root.id === connection.root_folder_id && !root.resourceKey) root.resourceKey = connection.root_resource_key;
  const folder = await withAccess(userId, connection, (token) => getDriveFolder(token, root));
  await backendOperation("begin_scan", userId, connection.connection_id, { root_id: root.id, root_name: folder.name, resource_key: root.resourceKey ?? folder.resourceKey ?? null, run_id: randomUUID(), cursor: initialScan(root.id, folder.name, root.resourceKey ?? folder.resourceKey ?? null) });
}
export async function scanStep(userId: string, expectedConnection: string, expectedRun: string) {
  z.uuid().parse(expectedConnection); z.uuid().parse(expectedRun);
  const connection = await readConnection(userId);
  if (!connection || connection.connection_id !== expectedConnection || connection.run_id !== expectedRun) throw new DriveStoreError("changed");
  const lease = randomUUID();
  const leased = connectionSchema.parse(await backendOperation("lease", userId, expectedConnection, { run_id: expectedRun, lease_id: lease }));
  try {
    const cursor = scanCursorSchema.parse(leased.cursor);
    const folder = cursor.queue[0];
    if (!folder) throw new DriveError("invalid_metadata");
    // A successful empty listing alone does not prove that the parent remains accessible.
    await withAccess(userId, leased, (token) => getDriveFolder(token, folder));
    const page = await withAccess(userId, leased, (token) => fetchDrivePage(token, folder));
    const next = advanceScan(cursor, page);
    await backendOperation("commit", userId, expectedConnection, { run_id: expectedRun, lease_id: lease, cursor: next.cursor, files: next.files, status: next.status });
  } catch (error) {
    const code = error instanceof DriveError ? error.code : "unavailable";
    try { await backendOperation("fail", userId, expectedConnection, { run_id: expectedRun, lease_id: lease, error_code: code }); } catch { /* Generation/lease may already have changed; never resurrect it. */ }
    throw error;
  }
}
export async function disconnectDrive(userId: string): Promise<{ revoked: boolean }> {
  const connection = await readConnection(userId);
  if (!connection) return { revoked: true };
  const locked = connectionSchema.parse(await backendOperation("disconnect_begin", userId, connection.connection_id));
  let revoked = locked.sync_status !== "disconnecting";
  try { if (revoked) await revokeAccess(decryptSecret(locked.encrypted_refresh_token, config().encryptionKey, `refresh:${userId}`)); }
  catch { revoked = false; }
  await backendOperation("delete", userId, connection.connection_id);
  return { revoked };
}
