import "server-only";
import { randomUUID } from "node:crypto";
import { requireUser } from "../auth";
import { createClient } from "../supabase/server";
import { getStudyData } from "../study-data";
import { initialScan, parseDriveFolder } from "@/domain/drive";
import { automaticOrganization, defaultStudyWeek, preferredTrailFamily } from "@/domain/drive-automatic";
import { classifyCatalog, trailDocumentLabel } from "@/domain/drive-organization";
import { readConnection, DriveStoreError } from "./store";
import { scanStep, publicConnection, driveMessage, withAccess } from "./service";
import { analyzeTrailDocument, applyOrganization, getOrganizationData } from "./organization";
import { DRIVE_CONTENT_SCOPE } from "./crypto";
import { getDriveFolder } from "./google";
import type { Preparation } from "./preparation-model";
import { documentWork } from "@/domain/preparation-progress";
import { preparationSaveFailure } from "@/domain/preparation-failure";

type Job = Preparation & { expectedRunId: string | null; initialRootId: string | null; initialized: boolean };
class PreparationError extends Error {}
export const preparationMessage = (error: unknown) => error instanceof PreparationError ? error.message : driveMessage(error);
async function operation(op: string, id: string | null = null, payload: Record<string, unknown> = {}): Promise<Record<string, unknown> | null> {
  const client = await createClient();
  const { data, error } = await client.rpc("drive_preparation", { p_operation: op, p_id: id, p_payload: payload });
  if (error) {
    if (op === "apply" && !["40001", "55000"].includes(error.code)) throw new PreparationError(preparationSaveFailure(error.code));
    if (["42P01", "PGRST202"].includes(error.code)) { if (op === "read") return null; throw new PreparationError("Aplique a migração 007 de preparação automática no Supabase para habilitar o fluxo de link único."); }
    if (error.code === "40001") throw new DriveStoreError("changed");
    if (error.code === "55000") throw new DriveStoreError("busy");
    throw new DriveStoreError("storage");
  }
  return data as Record<string, unknown> | null;
}
function asJob(data: Record<string, unknown> | null): Job | null {
  if (!data) return null;
  return { id: data.id as string, rootId: data.root_id as string, resourceKey: data.resource_key as string | null, status: data.status as Job["status"], createdAt: Date.parse(data.created_at as string), consentAttempted: data.consent_attempted as boolean, connectionId: data.connection_id as string | null, expectedRunId: data.expected_run_id as string | null, initialRootId: data.initial_root_id as string | null, initialized: data.initialized as boolean };
}
export async function readPreparation(userId: string) { const user = await requireUser(); if (user.id !== userId) throw new DriveStoreError("changed"); return asJob(await operation("read")); }
export async function markPreparationConsent(userId: string) { const job = await readPreparation(userId); if (job?.status === "active") await operation("consent", job.id); }
export async function bindPreparationAfterOAuth(userId: string) {
  const job = await readPreparation(userId);
  if (job?.status !== "active" || !job.consentAttempted) return;
  await operation("bind", job.id);
}
export async function cancelPreparation() { const user = await requireUser(), job = await readPreparation(user.id); if (job?.status === "active") await operation("pause", job.id); }
export async function getPreparationView() {
  const user = await requireUser(), job = await readPreparation(user.id);
  return job ? { id: job.id, status: job.status, consentAttempted: job.consentAttempted } : null;
}
export async function startPreparation(folder: string) {
  await requireUser(); const root = parseDriveFolder(folder);
  const job = asJob(await operation("start", randomUUID(), { root_id: root.id, resource_key: root.resourceKey }));
  if (!job) throw new DriveStoreError("storage");
  return { id: job.id, status: job.status, consentAttempted: false };
}
export async function changePreparationStatus(id: string, status: "active" | "paused") {
  const user = await requireUser(), job = await readPreparation(user.id);
  if (!job || job.id !== id) throw new DriveStoreError("changed");
  if (job.status !== "ready") await operation(status === "active" ? "resume" : "pause", id);
}
export type PreparationProgress = { stage: "catalog" | "analysis" | "applying" | "ready" | "consent" | "paused" | "error" | "waiting"; message: string; autoConsent?: boolean; files?: number; folders?: number; completedFolders?: number | null; documentsCompleted?: number; documentsTotal?: number; tasksFound?: number; documentsWithWarnings?: number; retryAfterMs?: number };
export async function getPreparationProgress(id: string): Promise<PreparationProgress> {
  const user = await requireUser(), job = await readPreparation(user.id);
  if (!job || job.id !== id) return { stage: "error", message: "O pedido mudou. Recarregue para ver o andamento atual." };
  if (job.status === "ready") return { stage: "ready", message: "Roteiro salvo. Sua próxima tarefa está pronta para estudar." };
  const connection = await readConnection(user.id);
  if (!connection || !connection.scopes.includes(DRIVE_CONTENT_SCOPE)) return { stage: "consent", message: "Autorize a leitura dos documentos no Google para continuar.", autoConsent: !job.consentAttempted };
  if (job.connectionId && connection.connection_id !== job.connectionId) throw new DriveStoreError("changed");
  if (!job.initialized || connection.sync_status !== "ready") {
    const progress = job.initialized ? publicConnection(connection) : null;
    return { stage: job.status === "paused" ? "paused" : "catalog", message: job.status === "paused" ? "Preparação pausada; o progresso confirmado está salvo." : "Encontrando materiais e atualizando o catálogo.", files: progress?.seen, folders: progress?.pendingFolders, completedFolders: progress?.completedFolders };
  }
  const data = await getOrganizationData();
  if (!data.ready) return { stage: "error", message: data.error };
  if (data.rootId !== job.rootId || connection.run_id !== job.expectedRunId) throw new DriveStoreError("changed");
  const family = preferredTrailFamily(classifyCatalog(data.files).trailDocuments);
  const work = documentWork(data.files, data.documents, family, job.createdAt);
  return { stage: job.status === "paused" ? "paused" : work.pending.length ? "analysis" : "applying", message: job.status === "paused" ? "Preparação pausada; continue o mesmo pedido quando quiser." : work.pending.length ? "Retomando a leitura dos documentos que faltam." : "Leitura concluída ou reaproveitada. Associando os materiais e salvando o roteiro…", files: data.files.length, documentsCompleted: work.completed, documentsTotal: work.total, tasksFound: work.tasks, documentsWithWarnings: work.warnings };
}
export async function processPreparation(id: string): Promise<PreparationProgress> {
  const user = await requireUser(), job = await readPreparation(user.id);
  if (!job || job.id !== id) return { stage: "error", message: "O pedido mudou ou expirou. Envie a pasta novamente para continuar." };
  if (job.status === "ready") return { stage: "ready", message: "Roteiro preparado." };
  if (job.status === "paused") return { stage: "paused", message: "Preparação pausada. O progresso já confirmado está salvo." };
  const lease = randomUUID(); let leased = false;
  try {
    const connection = await readConnection(user.id);
    if (connection && job.connectionId && connection.connection_id !== job.connectionId) throw new DriveStoreError("changed");
    if (!connection && job.connectionId) throw new DriveStoreError("changed");
    if (!connection || !connection.scopes.includes(DRIVE_CONTENT_SCOPE) || connection.sync_status === "needs_reconnect") return { stage: "consent", message: "O Google precisa autorizar a leitura dos documentos. Ao voltar, a preparação continua sozinha.", autoConsent: !job.consentAttempted };
    if (connection.sync_status === "disconnecting") throw new DriveStoreError("changed");
    await operation("lease", job.id, { lease_id: lease }); leased = true;
    if (!job.initialized) {
      const root = { id: job.rootId, resourceKey: job.resourceKey };
      const folder = await withAccess(user.id, connection, (token) => getDriveFolder(token, root));
      const resourceKey = root.resourceKey ?? folder.resourceKey ?? null;
      await operation("begin", job.id, { lease_id: lease, root_id: root.id, root_name: folder.name, resource_key: resourceKey, run_id: randomUUID(), cursor: initialScan(root.id, folder.name, resourceKey) }); leased = false;
      return { stage: "catalog", message: "Pasta recebida. Descobrindo as matérias e os arquivos." };
    }
    if (!connection.run_id) throw new DriveStoreError("changed");
    if (connection.sync_status !== "ready") {
      if (connection.sync_status === "partial") return { stage: "error", message: "O catálogo está parcial. A busca atingiu um limite ou o Google informou dados incompletos; confira os detalhes abaixo." };
      await scanStep(user.id, connection.connection_id, connection.run_id);
      const updated = await readConnection(user.id), progress = updated ? publicConnection(updated) : null;
      return { stage: "catalog", message: progress?.currentPath ? `Lendo: ${progress.currentPath}` : "Catalogação salva. Preparando a leitura da trilha.", files: progress?.seen, folders: progress?.pendingFolders, completedFolders: progress?.completedFolders };
    }
    const study = await getStudyData();
    if (!study.ready) throw new DriveStoreError("migration");
    const data = await getOrganizationData(); if (!data.ready) return { stage: "error", message: data.error };
    const automatic = automaticOrganization(data.files, data.documents);
    const work = documentWork(data.files, data.documents, automatic.proposal.trailFolder, job.createdAt);
    const counters = (value: typeof work) => ({ files: data.files.length, documentsCompleted: value.completed, documentsTotal: value.total, tasksFound: value.tasks, documentsWithWarnings: value.warnings });
    const pending = work.pending[0];
    if (pending) {
      const result = await analyzeTrailDocument(pending.drive_file_id, connection.connection_id, connection.run_id);
      if (result.error && ["quota", "unavailable", "needs_reconnect"].includes(result.error)) return { stage: "error", ...counters(work), message: result.error === "quota" ? "O Google limitou temporariamente a leitura. O progresso está salvo; tente continuar mais tarde." : "Não foi possível ler este documento. Confira a conexão/autorizações e tente continuar." };
      const updated = documentWork(data.files, [...data.documents.filter((d) => d.drive_file_id !== pending.drive_file_id), { ...pending, steps: result.steps ?? [], error: result.error, analyzedAt: new Date().toISOString() }], automatic.proposal.trailFolder, job.createdAt);
      return { stage: "analysis", ...counters(updated), message: `${trailDocumentLabel(pending)}: ${result.tasks} tarefas identificadas. Continuando a preparação…` };
    }
    if (!automatic.proposal.topics.length) return { stage: "error", message: "Não foi possível identificar aulas nos arquivos acessíveis. Os detalhes e as exceções estão disponíveis abaixo." };
    const client = await createClient();
    const existing = await client.from("availability").select("weekday").eq("user_id", user.id);
    if (existing.error) throw new DriveStoreError("storage");
    const defaults = defaultStudyWeek(existing.data?.length ?? 0);
    if (defaults) {
      const saved = await client.from("availability").upsert(defaults.map((minutes, weekday) => ({ user_id: user.id, weekday, minutes })), { onConflict: "user_id,weekday", ignoreDuplicates: true });
      if (saved.error) throw new DriveStoreError("storage");
    }
    await applyOrganization(automatic.choices, { preparationId: job.id, basisWarning: automatic.warning, expected: { rootId: job.rootId, runId: job.expectedRunId!, connectionId: job.connectionId! }, commit: async (items) => { await operation("apply", job.id, { lease_id: lease, items }); leased = false; } });
    return { stage: "ready", ...counters(work), message: automatic.warning ?? "Roteiro salvo. Sua próxima tarefa está pronta para estudar." };
  } catch (error) {
    if (error instanceof DriveStoreError && error.code === "busy") return { stage: "waiting", message: "Há um passo em andamento. A preparação continuará automaticamente assim que ele terminar.", retryAfterMs: 1000 };
    return { stage: "error", message: preparationMessage(error) };
  }
  finally { if (leased) try { await operation("release", job.id, { lease_id: lease }); } catch { /* A new job/pause/root may have invalidated this lease. */ } }
}
