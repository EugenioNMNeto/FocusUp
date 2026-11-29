import "server-only";
import { createHash } from "node:crypto";
import { z } from "zod";
import { requireUser } from "../auth";
import { createClient } from "../supabase/server";
import { readAllPages } from "../pagination";
import { getStudyData } from "../study-data";
import { driveIdSchema, type CatalogFile } from "@/domain/drive";
import { organizeCatalog, isTrailDocument, normalizeName, parseTrail, trailTaskSchema, TRAIL_ORDER_STRIDE, type TrailDocument } from "@/domain/drive-organization";
import { readConnection, createDriveBackendClient, DriveStoreError } from "./store";
import { DRIVE_CONTENT_SCOPE } from "./crypto";
import { withAccess } from "./service";
import { DriveError, fetchDriveDocument } from "./google";
import { extractDocumentText } from "./documents";
import { groupStudyTopics } from "@/domain/study-topics";
import { getCurrentTopicLabels } from "../classifications";

export const organizationChoicesSchema = z.object({
  courses: z.record(z.string().max(160), z.string().max(4096)).refine((value) => Object.keys(value).length <= 50).optional(),
  trailFolder: z.string().max(2048).nullable().optional(), mode: z.enum(["course", "trail"]).optional(),
  taskFiles: z.record(z.string().max(240), z.array(driveIdSchema).min(1).max(100)).refine((value) => Object.keys(value).length <= 500).optional(),
  taskKinds: z.record(z.string().max(240), z.enum(["theory", "questions"])).refine((value) => Object.keys(value).length <= 500).optional(),
});
const documentRowSchema = z.object({ drive_file_id: driveIdSchema, modified_at: z.string().nullable(), analyzed_at: z.string(), steps: z.array(trailTaskSchema).max(200), error_code: z.string().nullable() });
export type OrganizationData = Awaited<ReturnType<typeof getOrganizationData>>;
export async function getOrganizationData() {
  const user = await requireUser();
  const connection = await readConnection(user.id);
  if (!connection?.root_folder_id || !connection.run_id) return { ready: false as const, error: "Confirme a pasta geral e conclua a catalogação primeiro." };
  const client = await createClient();
  const [catalog, documents] = await Promise.all([
    readAllPages<CatalogFile>((from, to) => client.from("drive_catalog").select("drive_file_id,title,url,mime_type,folder_path,duration_seconds,modified_at", { count: "exact" }).eq("user_id", user.id).eq("root_folder_id", connection.root_folder_id).eq("available", true).order("drive_file_id").range(from, to).returns<CatalogFile[]>()),
    readAllPages<z.infer<typeof documentRowSchema>>((from, to) => client.from("drive_documents").select("drive_file_id,modified_at,analyzed_at,steps,error_code", { count: "exact" }).eq("user_id", user.id).eq("root_folder_id", connection.root_folder_id).order("drive_file_id").range(from, to).returns<z.infer<typeof documentRowSchema>[]>()),
  ]);
  if (catalog.error || documents.error) return { ready: false as const, error: "Confira a migração 006 de organização automática no Supabase e recarregue. A conexão anterior e seus materiais foram preservados." };
  const files = catalog.data ?? [];
  const parsed: TrailDocument[] = [];
  for (const raw of documents.data ?? []) {
    const result = documentRowSchema.safeParse(raw);
    const file = files.find((file) => file.drive_file_id === raw.drive_file_id);
    if (result.success && file && file.modified_at === result.data.modified_at) parsed.push({ ...file, steps: result.data.steps, error: result.data.error_code, analyzedAt: result.data.analyzed_at });
  }
  return { ready: true as const, files, documents: parsed, rootId: connection.root_folder_id, connectionId: connection.connection_id, runId: connection.run_id, complete: connection.sync_status === "ready", canReadDocuments: connection.scopes.includes(DRIVE_CONTENT_SCOPE) };
}

export async function analyzeTrailDocument(fileId: string, connectionId: string, runId: string) {
  const user = await requireUser(); driveIdSchema.parse(fileId); z.uuid().parse(connectionId); z.uuid().parse(runId);
  const connection = await readConnection(user.id);
  if (!connection || connection.connection_id !== connectionId || connection.run_id !== runId) throw new DriveStoreError("changed");
  if (!connection.scopes.includes(DRIVE_CONTENT_SCOPE)) throw new DriveError("needs_reconnect");
  const client = await createClient();
  const { data: file, error } = await client.from("drive_catalog").select("drive_file_id,title,url,mime_type,folder_path,duration_seconds,modified_at").eq("user_id", user.id).eq("root_folder_id", connection.root_folder_id).eq("drive_file_id", fileId).eq("available", true).maybeSingle<CatalogFile>();
  if (error || !file || !isTrailDocument(file)) throw new DriveError("inaccessible");
  let steps: z.infer<typeof trailTaskSchema>[] = [], code: string | null = null;
  try {
    const resourceKey = new URL(file.url).searchParams.get("resourcekey");
    const result = await withAccess(user.id, connection, (token) => fetchDriveDocument(token, fileId, resourceKey));
    const parsed = parseTrail(await extractDocumentText(result));
    steps = parsed.steps;
    code = !steps.length ? "no_tasks" : parsed.warnings.length ? "partial" : null;
  } catch (error) { code = error instanceof DriveError ? error.code : "invalid_metadata"; }
  const backend = createDriveBackendClient();
  const result = await backend.rpc("save_drive_analysis", { p_user_id: user.id, p_connection_id: connectionId, p_run_id: runId, p_file_id: fileId, p_steps: steps, p_error: code });
  if (result.error) throw new DriveStoreError(result.error.code === "40001" ? "changed" : "storage");
  return { tasks: steps.length, steps, error: code };
}

export function stableDriveId(userId: string, key: string) {
  const hex = createHash("sha256").update(`${userId}:${key}`).digest("hex").slice(0, 32).split("");
  hex[12] = "4"; hex[16] = "8";
  const s = hex.join(""); return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
}
export async function applyOrganization(rawChoices: unknown, automatic?: { preparationId: string; basisWarning: string | null; expected: { rootId: string; runId: string; connectionId: string }; commit: (items: Record<string, unknown>[]) => Promise<unknown> }) {
  const user = await requireUser();
  const choices = organizationChoicesSchema.parse(rawChoices);
  const data = await getOrganizationData();
  if (!data.ready || !data.complete) throw new Error("Conclua a catalogação da pasta geral antes de organizar.");
  if (automatic && (data.rootId !== automatic.expected.rootId || data.runId !== automatic.expected.runId || data.connectionId !== automatic.expected.connectionId)) throw new Error("A pasta ou conexão mudou. O pedido antigo foi interrompido sem alterar seu roteiro.");
  const proposal = organizeCatalog(data.files, data.documents, choices);
  if (proposal.choicesRequired.length) throw new Error("Escolha um curso principal para cada matéria com mais de uma opção.");
  if (proposal.mode === "trail" && (!proposal.trailFolder || proposal.pendingDocuments.length)) throw new Error("Escolha a trilha e analise seus documentos antes de aplicar a organização.");
  if (!proposal.topics.length) throw new Error("Nenhuma aula pôde ser vinculada. Confira as pendências ou use explicitamente a sequência dos cursos.");
  const study = await getStudyData();
  if (!study.ready) throw new Error("Confira as migrações de estudo antes de organizar.");
  if (!study.simpleStudyReady) throw new Error("Aplique a migração 010 para salvar o roteiro por assuntos e registrar suas atividades. A leitura existente permanece salva.");
  const grouped = groupStudyTopics(proposal.topics, await getCurrentTopicLabels(data.rootId));
  const items = grouped.map((topic, index) => {
    const existing = study.subjects.find((s) => normalizeName(s.name) === normalizeName(topic.subject));
    if (existing && !existing.active) throw new Error(`Ative a disciplina ${topic.subject} no Ciclo antes de organizar.`);
    const subjectId = existing?.id ?? stableDriveId(user.id, `subject:${normalizeName(topic.subject)}`);
    const source = { type: "drive_auto", rootId: data.rootId, active: true, kind: topic.kind, activityFileIds: topic.activityFileIds, previousActivities: topic.previousActivities.map((a) => ({ topicId: stableDriveId(user.id, `${data.rootId}:${a.key}`), fileId: a.fileId })), trailOrder: topic.trail?.order ?? null, barrier: proposal.barrier === null ? null : proposal.barrier * TRAIL_ORDER_STRIDE, instruction: topic.trail?.instruction ?? null, sourceTitle: topic.trail?.title ?? null, sourceUrl: topic.trail?.url ?? null, ...(automatic ? { preparationId: automatic.preparationId, basisWarning: automatic.basisWarning } : {}) };
    return { subject_id: subjectId, subject_name: existing?.name ?? topic.subject, topic_id: stableDriveId(user.id, `${data.rootId}:${topic.key}`), topic_title: topic.title, sort_order: index, files: topic.files.map(({ file, primary }) => ({ drive_file_id: file.drive_file_id, is_primary: primary })), course_kind: topic.courseKind, source_ref: source };
  });
  if (automatic) { await automatic.commit(items); return { topics: proposal.topics.length, subjects: proposal.selected.length, pending: proposal.unresolvedTasks.length }; }
  const client = await createClient();
  const result = await client.rpc("apply_drive_organization", { p_root_id: data.rootId, p_run_id: data.runId, p_items: items });
  if (result.error) throw new Error("A organização não foi salva. Confira a migração 006 e recarregue se a pasta mudou. O lote anterior e seu progresso foram preservados.");
  return { topics: proposal.topics.length, subjects: proposal.selected.length, pending: proposal.unresolvedTasks.length };
}
