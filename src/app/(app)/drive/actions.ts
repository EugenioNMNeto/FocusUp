"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth";
import { createClient } from "@/server/supabase/server";
import { driveImportSchema } from "@/server/validation/drive-import";
import { beginScan, scanStep, disconnectDrive, getDriveOverview, driveMessage, type DriveOverview } from "@/server/drive/service";
import { analyzeTrailDocument, applyOrganization } from "@/server/drive/organization";
import { startPreparation, processPreparation, getPreparationProgress, changePreparationStatus, cancelPreparation, preparationMessage } from "@/server/drive/preparation";
import { z } from "zod";

export type DriveActionState = { error?: string; success?: string; overview?: DriveOverview };
export async function startDriveScan(_state: DriveActionState, form: FormData): Promise<DriveActionState> {
  const user = await requireUser();
  const value = form.get("folder");
  if (typeof value !== "string" || value.length > 4096) return { error: "Cole o ID ou o link de uma pasta do Google Drive." };
  try { await cancelPreparation(); await beginScan(user.id, value); revalidatePath("/drive"); return { success: "Pasta confirmada. Inicie a catalogação abaixo.", overview: await getDriveOverview() }; }
  catch (error) { return { error: driveMessage(error) }; }
}
export async function synchronizeDrive(connectionId: string, runId: string): Promise<DriveActionState> {
  const user = await requireUser();
  try { await scanStep(user.id, connectionId, runId); return { overview: await getDriveOverview() }; }
  catch (error) { return { error: driveMessage(error), overview: await getDriveOverview() }; }
}
export async function disconnectGoogleDrive(): Promise<DriveActionState> {
  const user = await requireUser();
  try {
    await cancelPreparation();
    const result = await disconnectDrive(user.id);
    revalidatePath("/", "layout");
    return { success: result.revoked ? "Drive desconectado. Os tokens foram apagados; seus materiais e progresso foram preservados." : "Tokens apagados do FocusUp. O Google não confirmou a revogação; você pode remover o acesso do FocusUp nas conexões da sua Conta Google.", overview: await getDriveOverview() };
  } catch (error) { return { error: driveMessage(error) }; }
}

export async function startAutomaticPreparation(form: FormData) {
  await requireUser();
  const folder = form.get("folder");
  if (typeof folder !== "string" || folder.length > 4096) return { error: "Cole o link da pasta geral do Google Drive." };
  try { return { job: await startPreparation(folder) }; }
  catch (error) { return { error: preparationMessage(error) }; }
}
export async function advanceAutomaticPreparation(id: string) {
  await requireUser();
  if (!z.uuid().safeParse(id).success) return { stage: "error" as const, message: "Pedido inválido. Envie a pasta novamente." };
  return processPreparation(id);
}
export async function readAutomaticPreparationProgress(id: string) {
  await requireUser();
  if (!z.uuid().safeParse(id).success) return { stage: "error" as const, message: "Pedido inválido. Recarregue para conferir o andamento." };
  try { return await getPreparationProgress(id); }
  catch (error) { return { stage: "error" as const, message: preparationMessage(error) }; }
}
export async function setAutomaticPreparationStatus(id: string, status: "active" | "paused") {
  await requireUser();
  if (!z.uuid().safeParse(id).success || !["active", "paused"].includes(status)) return { error: "Pedido inválido." };
  try { await changePreparationStatus(id, status); return { success: true }; }
  catch (error) { return { error: driveMessage(error) }; }
}
export async function importDriveMaterials(_state: DriveActionState, form: FormData): Promise<DriveActionState> {
  await requireUser();
  let input: unknown;
  try { const raw = form.get("import"); if (typeof raw !== "string" || raw.length > 100000) return { error: "O lote ultrapassa o limite. Importe no máximo 20 arquivos por vez." }; input = JSON.parse(raw); }
  catch { return { error: "Não foi possível ler a revisão. Confira os campos e tente novamente." }; }
  const parsed = driveImportSchema.safeParse(input);
  if (!parsed.success) return { error: "Revise disciplina, títulos, assuntos, durações e a fonte principal. Use no máximo 20 arquivos e uma fonte principal por assunto." };
  try {
    const client = await createClient();
    const { error } = await client.rpc("import_drive_items", { p_subject_id: parsed.data.subject_id, p_subject_name: parsed.data.subject_name, p_items: parsed.data.items });
    if (error) return { error: error.code === "23505" ? "Já existe uma disciplina com esse nome. Selecione a existente para importar." : "Não foi possível importar. Confira a migração 005, os assuntos e se os arquivos continuam disponíveis no seu catálogo." };
    revalidatePath("/", "layout"); return { success: "Materiais importados. Eles já podem aparecer no plano e no timer conforme sua disponibilidade." };
  } catch { return { error: "Não foi possível confirmar a importação. Tente novamente com estes mesmos dados; o ID do Drive evita materiais duplicados." }; }
}

export async function analyzeTrail(fileId: string, connectionId: string, runId: string) {
  await requireUser();
  try { return { result: await analyzeTrailDocument(fileId, connectionId, runId) }; }
  catch (error) { return { error: driveMessage(error) }; }
}
export async function organizeDrive(_state: DriveActionState, form: FormData): Promise<DriveActionState> {
  await requireUser();
  try {
    const raw = form.get("choices");
    if (typeof raw !== "string" || raw.length > 200000) return { error: "Confira as escolhas dos cursos antes de organizar." };
    await cancelPreparation();
    const result = await applyOrganization(JSON.parse(raw));
    revalidatePath("/", "layout");
    return { success: `${result.subjects} disciplina(s) e ${result.topics} etapa(s) organizadas. ${result.pending ? `${result.pending} tarefa(s) da trilha precisam de correspondência; o plano para na primeira pendência.` : "Abra o plano para começar."}` };
  } catch (error) { return { error: error instanceof Error && !error.name.includes("Zod") && error.message.length < 260 ? error.message : "Não foi possível organizar. Confira as escolhas, a migração 006 e tente novamente." }; }
}
