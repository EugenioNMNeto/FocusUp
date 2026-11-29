import "server-only";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { getDriveConfig } from "./config";
import { getSupabaseConfig } from "../supabase/config";
export class DriveStoreError extends Error {
  constructor(public readonly code: "configuration" | "migration" | "changed" | "busy" | "storage") { super(code); }
}
export const connectionSchema = z.object({
  user_id: z.string(), connection_id: z.string().uuid(), google_permission_id: z.string(), encrypted_refresh_token: z.string(), encrypted_access_token: z.string(), access_expires_at: z.string(), scopes: z.array(z.string()),
  root_folder_id: z.string().nullable(), root_name: z.string().nullable(), root_resource_key: z.string().nullable(), run_id: z.string().nullable(), cursor: z.unknown().nullable(),
  sync_status: z.enum(["connected", "syncing", "ready", "partial", "error", "needs_reconnect", "disconnecting"]), error_code: z.string().nullable(), last_synced_at: z.string().nullable(), lease_id: z.string().nullable(),
});
export type DriveConnection = z.infer<typeof connectionSchema>;
export function createDriveBackendClient() {
  const config = getDriveConfig(process.env), supabase = getSupabaseConfig(process.env);
  if (!config || !supabase) throw new DriveStoreError("configuration");
  return createClient(supabase.url, config.adminKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
}
export async function backendOperation(operation: string, userId: string, connectionId: string | null = null, payload: Record<string, unknown> = {}): Promise<unknown> {
  const client = createDriveBackendClient();
  const { data, error } = await client.rpc("drive_backend", { p_operation: operation, p_user_id: userId, p_connection_id: connectionId, p_payload: payload });
  if (error) {
    if (["42P01", "PGRST202", "PGRST205"].includes(error.code)) throw new DriveStoreError("migration");
    if (error.code === "40001") throw new DriveStoreError("changed");
    if (error.code === "55000") throw new DriveStoreError("busy");
    throw new DriveStoreError("storage");
  }
  return data;
}
export async function readConnection(userId: string): Promise<DriveConnection | null> {
  const data = await backendOperation("read", userId);
  return data === null ? null : connectionSchema.parse(data);
}
