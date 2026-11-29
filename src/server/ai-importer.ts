import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { inputSchema, ruleClassification, validateClassification, type ClassificationInput } from "@/domain/material-classification";
import { driveIdSchema, type CatalogFile } from "@/domain/drive";
import { readConnection, createDriveBackendClient } from "./drive/store";
import { withAccess } from "./drive/service";
import { fetchDriveDocument, assertDriveSnapshot } from "./drive/google";
import { extractDocumentText } from "./drive/documents";
import { DRIVE_CONTENT_SCOPE } from "./drive/crypto";
import { readAllPages } from "./pagination";
const columns = "drive_file_id,title,url,mime_type,folder_path,duration_seconds,modified_at";
const inputOf = (f: CatalogFile): ClassificationInput => ({ fileId: f.drive_file_id, title: f.title, path: f.folder_path, mimeType: f.mime_type, modifiedAt: f.modified_at, text: "" });
function proof(value: unknown) {
  const secret = process.env.TOKEN_ENCRYPTION_KEY;
  if (!secret) throw new Error("importer_configuration");
  return createHmac("sha256", secret).update("focusup-ai-source-v1\n" + JSON.stringify(value)).digest("hex");
}
async function context(userId: string) {
  const connection = await readConnection(userId);
  if (!connection?.root_folder_id || !connection.run_id || connection.sync_status !== "ready") throw new Error("importer_catalog_required");
  return connection;
}
export async function importerSample(client: SupabaseClient, userId: string, limit: number) {
  const connection = await context(userId);
  const result = await readAllPages<CatalogFile>((from, to) => client.from("drive_catalog").select(columns, { count: "exact" }).eq("user_id", userId).eq("root_folder_id", connection.root_folder_id).eq("available", true).order("drive_file_id").range(from, to).returns<CatalogFile[]>());
  if (result.error) throw new Error("importer_catalog_unavailable");
  const files = result.data ?? [], selected: string[] = [], seen = new Set<string>();
  const entries = files.map((f) => { try { return { f, c: ruleClassification(inputOf(f)) }; } catch { return { f, c: null }; } });
  // Cover material types and multiple course branches without sending a whole library to AI.
  for (const entry of entries) {
    const key = entry.c ? [entry.c.subject, entry.c.category, entry.c.course].join("|") : "unknown";
    if (seen.has(key)) continue;
    seen.add(key); selected.push(entry.f.drive_file_id);
  }
  const ordered = [...new Set([
    ...["Direito Previdenciário", "Português"].flatMap((subject) => entries.filter((e) => e.c?.subject === subject && e.c.category === "theory_video").slice(0, 2).map((e) => e.f.drive_file_id)),
    ...["theory_pdf", "highlighted_pdf", "questions", "trail", "summary", "mindmap"].flatMap((category) => entries.filter((e) => e.c?.category === category).slice(0, 1).map((e) => e.f.drive_file_id)), ...selected,
  ])].slice(0, limit);
  return { files: ordered, total: files.length, limit, rootId: connection.root_folder_id };
}
export async function importerSource(client: SupabaseClient, userId: string, id: string) {
  driveIdSchema.parse(id); const connection = await context(userId);
  const { data: file, error } = await client.from("drive_catalog").select(columns).eq("user_id", userId).eq("drive_file_id", id).eq("root_folder_id", connection.root_folder_id).eq("available", true).maybeSingle<CatalogFile>();
  if (error || !file) throw new Error("source_unavailable");
  const resource = new URL(file.url).searchParams.get("resourcekey");
  const expected = { rootId: connection.root_folder_id!, modifiedAt: file.modified_at };
  await withAccess(userId, connection, (access) => assertDriveSnapshot(access, id, resource, expected));
  const input = inputOf(file); let textStatus = "metadata_only";
  if (["application/pdf", "text/plain", "application/vnd.google-apps.document"].includes(file.mime_type) && connection.scopes.includes(DRIVE_CONTENT_SCOPE)) {
    try {
      const document = await withAccess(userId, connection, (access) => fetchDriveDocument(access, id, resource));
      input.text = (await extractDocumentText(document, { excerpt: true })).replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, "[email removido]").replace(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, "[CPF removido]").slice(0, 6000);
      textStatus = input.text.trim() ? "available_excerpt" : "no_text";
    } catch { textStatus = "unavailable"; }
    // A failed extraction may fall back to metadata. A changed source must never receive a ticket.
    await withAccess(userId, connection, (access) => assertDriveSnapshot(access, id, resource, expected));
  }
  inputSchema.parse(input);
  const ticket = { userId, rootId: connection.root_folder_id, connectionId: connection.connection_id, runId: connection.run_id, expires: Date.now() + 30 * 60 * 1000, input };
  return { input, textStatus, ticket: { rootId: ticket.rootId, connectionId: ticket.connectionId, runId: ticket.runId, expires: ticket.expires, signature: proof(ticket) } };
}
export const commitSchema = z.object({
  input: inputSchema,
  ticket: z.object({ rootId: driveIdSchema, connectionId: z.uuid(), runId: z.uuid(), expires: z.number(), signature: z.string().regex(/^[a-f0-9]{64}$/) }).strict(),
  hash: z.string().regex(/^[a-f0-9]{64}$/), model: z.string().min(1).max(160), digest: z.string().min(1).max(160), version: z.string().min(1).max(160), origin: z.enum(["rules", "ollama", "cache"]), result: z.unknown().nullable(), error: z.enum(["classification_failed", "classification_conflict", "source_unavailable", "import_interrupted"]).nullable(),
}).strict();
export async function importerCommit(client: SupabaseClient, userId: string, raw: unknown) {
  const data = commitSchema.parse(raw), { signature, ...ticket } = data.ticket;
  const expected = proof({ userId, ...ticket, input: data.input });
  if (!timingSafeEqual(Buffer.from(signature, "hex"), Buffer.from(expected, "hex")) || ticket.expires < Date.now()) throw new Error("source_ticket_invalid");
  const connection = await context(userId);
  if (connection.root_folder_id !== ticket.rootId || connection.connection_id !== ticket.connectionId || connection.run_id !== ticket.runId) throw new Error("source_changed");
  const result = data.result === null ? null : validateClassification(data.result, data.input);
  if ((result === null) === (data.error === null)) throw new Error("classification_invalid");
  const backend = createDriveBackendClient();
  const saved = await backend.rpc("save_material_classification", { p_user_id: userId, p_connection_id: ticket.connectionId, p_run_id: ticket.runId, p_file_id: data.input.fileId, p_root_id: ticket.rootId, p_modified_at: data.input.modifiedAt, p_hash: data.hash, p_model: data.model, p_digest: data.digest, p_version: data.version, p_analysis: result, p_error: data.error, p_origin: data.origin });
  if (saved.error) throw new Error(["42P01", "PGRST202"].includes(saved.error.code) ? "importer_migration_required" : "classification_save_failed");
  return { saved: true };
}
