"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth";
import { createClient } from "@/server/supabase/server";
import { classificationSchema, type Classification } from "@/domain/material-classification";
import { driveIdSchema } from "@/domain/drive";
import type { SaveState } from "../actions";
export async function reviewClassification(_state: SaveState, form: FormData): Promise<SaveState> {
  const user = await requireUser();
  const id = driveIdSchema.safeParse(form.get("fileId")), status = form.get("status");
  const hash = String(form.get("hash") ?? "");
  if (!id.success || !/^[a-f0-9]{64}$/.test(hash) || !["approved", "rejected"].includes(String(status))) return { error: "Confira o arquivo e a ação de revisão." };
  const client = await createClient();
  const original = await client.from("material_classifications").select("analysis,reviewed").eq("user_id", user.id).eq("drive_file_id", id.data).maybeSingle();
  if (original.error || !original.data) return { error: "Não foi possível carregar esta classificação. Recarregue e tente novamente." };
  let reviewed: Classification | null = null;
  if (status === "approved") {
    const base = classificationSchema.safeParse(original.data.reviewed ?? original.data.analysis);
    if (!base.success) return { error: "Reprocesse o arquivo antes de confirmar a classificação." };
    const parsed = classificationSchema.safeParse({ ...base.data, subject: String(form.get("subject") ?? "").trim() || null, topic: String(form.get("topic") ?? "").trim() || null, teacher: String(form.get("teacher") ?? "").trim() || null, course: String(form.get("course") ?? "").trim() || null, category: form.get("category") });
    if (!parsed.success) return { error: "Confira os nomes e a categoria do material." };
    reviewed = parsed.data;
  }
  const saved = await client.rpc("review_material_classification", { p_file_id: id.data, p_expected_hash: hash, p_status: status, p_reviewed: reviewed });
  if (saved.error) return { error: saved.error.code === "40001" ? "O arquivo mudou desde a análise. Reprocesse antes de confirmar." : "Não foi possível salvar a revisão. Seus dados anteriores foram preservados." };
  revalidatePath("/drive");
  return { success: "Revisão salva. Esta etapa valida a classificação; o roteiro e o histórico não foram substituídos." };
}
