"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth";
import { createClient } from "@/server/supabase/server";
import { startSessionSchema, transitionSchema } from "@/server/validation/session";
import type { StudyRuntime } from "@/server/study-runtime";
import { getPlannerData } from "@/server/planner";

export type SessionResult = { error?: string; runtime?: StudyRuntime; active?: boolean };
function errorMessage(code?: string) {
  if (["PGRST202", "PGRST205", "42P01"].includes(code ?? "")) return "Aplique as migrações 003 e 004 do plano e timer no Supabase e tente novamente.";
  if (code === "40001") return "A sessão mudou em outra aba. O estado foi sincronizado; confira antes de repetir a ação.";
  if (code === "55000" || code === "23505") return "Já existe uma sessão em andamento ou esta sessão foi concluída. Abra Estudar para ver o estado atual.";
  if (code === "23514") return "Confira o tempo disponível, a duração restante do material e os limites do bloco. Para estender além da disponibilidade, marque a opção explícita.";
  return "Não foi possível salvar esta ação. Confira a conexão e se o assunto/material está disponível para sua conta.";
}
export async function readSessionRuntime(): Promise<SessionResult> {
  await requireUser();
  try {
    const client = await createClient();
    const { data, error } = await client.rpc("get_study_runtime");
    return error || !data ? { error: errorMessage(error?.code) } : { runtime: data as StudyRuntime };
  } catch { return { error: "Não foi possível sincronizar a sessão. Verifique a conexão." }; }
}
export async function startSession(_previous: SessionResult, form: FormData): Promise<SessionResult> {
  const parsed = startSessionSchema.safeParse(Object.fromEntries(form.entries()));
  if (!parsed.success) return { error: "Escolha uma fonte e um tempo válido: teoria a partir de 1 minuto, questões a partir de 5 minutos." };
  await requireUser();
  const p = parsed.data;
  try {
    const client = await createClient();
    let result;
    if (form.get("circuit") === "true") {
      const planner = await getPlannerData();
      if (!planner.ready || !planner.circuit.ready) return { error: "Aplique a migração 009 do circuito e recarregue antes de começar." };
      const state = planner.circuit.state;
      const sameSession = planner.runtime.session?.id === p.session_id;
      if (!sameSession && (planner.next?.topicId !== p.topic_id || planner.next.materialId !== p.material_id || planner.plan[0]?.kind !== p.kind || Number(form.get("circuit_version")) !== state.version || Number(form.get("circuit_round")) !== state.round || Number(form.get("circuit_position")) !== state.position)) return { error: "O circuito mudou em outra aba. Recarregue para começar a próxima atividade atual." };
      result = await client.rpc("start_circuit_session", { p_request_id: p.request_id, p_session_id: p.session_id, p_topic_id: p.topic_id, p_material_id: p.material_id, p_kind: p.kind, p_seconds: Math.round(p.minutes * 60), p_slots: state.slots, p_version: Number(form.get("circuit_version")), p_round: Number(form.get("circuit_round")), p_position: Number(form.get("circuit_position")) });
    } else result = await client.rpc("mutate_study_session", { p_request_id: p.request_id, p_session_id: p.session_id, p_command: "start", p_topic_id: p.topic_id, p_material_id: p.material_id, p_kind: p.kind, p_planned_seconds: Math.round(p.minutes * 60) });
    const { error } = result;
    if (error) return { error: errorMessage(error.code), active: error.code === "55000" };
  } catch { return { error: "A confirmação do início não chegou. Tente novamente com estes mesmos dados ou abra Estudar para recuperar a sessão." }; }
  revalidatePath("/", "layout");
  redirect("/estudo");
}
export async function transitionSession(input: unknown): Promise<SessionResult> {
  const parsed = transitionSchema.safeParse(input);
  if (!parsed.success) return { error: "A ação contém campos inválidos. Confira o progresso e tente novamente." };
  await requireUser();
  const p = parsed.data;
  try {
    const client = await createClient();
    const { data, error } = await client.rpc("mutate_study_session", {
      p_request_id: p.request_id, p_session_id: p.session_id, p_command: p.command, p_expected_version: p.version,
      p_position_seconds: p.position_seconds ?? null, p_material_completed: p.material_completed ?? false,
      p_topic_studied: p.topic_studied ?? false, p_extra_seconds: p.extra_seconds ?? 0, p_allow_overtime: p.allow_overtime ?? false,
    });
    if (error) {
      const latest = await client.rpc("get_study_runtime");
      return { error: errorMessage(error.code), runtime: latest.error ? undefined : latest.data as StudyRuntime };
    }
    revalidatePath("/", "layout");
    return { runtime: data as StudyRuntime };
  } catch { throw new Error("A confirmação da ação não chegou. Reenvie a ação pendente ao reconectar."); }
}
