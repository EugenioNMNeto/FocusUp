"use server";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth";
import { createClient } from "@/server/supabase/server";
import { questionResultsSchema } from "@/server/validation/questions";
import type { SaveState } from "../actions";
type QuestionState = SaveState & { requestId?: string };
export async function saveQuestionResults(_previous: QuestionState, form: FormData): Promise<QuestionState> {
  const parsed = questionResultsSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Informe acertos e erros inteiros, com pelo menos uma questão." };
  await requireUser();
  try {
    const client = await createClient(), p = parsed.data;
    const result = await client.rpc("record_question_results", { p_session_id: p.session_id, p_request_id: p.request_id, p_correct: p.correct, p_wrong: p.wrong });
    if (result.error) return { error: ["PGRST202", "42P01"].includes(result.error.code) ? "Aplique a migração 010 para salvar questões." : "Não foi possível confirmar os resultados. Tente novamente com os mesmos valores." };
    revalidatePath("/estudo");
    return { success: `${p.correct} acertos e ${p.wrong} erros salvos.`, requestId: p.request_id };
  } catch { return { error: "Sem confirmação do servidor. Reenvie os mesmos valores ao reconectar." }; }
}
