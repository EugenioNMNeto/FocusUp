"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth";
import { createClient } from "@/server/supabase/server";
import { preferencesSchema, subjectSchema, topicSchema, materialSchema, batchSchema } from "@/server/validation/setup";

export type SaveState = { error?: string; success?: string };
type Client = Awaited<ReturnType<typeof createClient>>;
type WriteResult = { error: { code?: string } | null };

async function write(operation: (client: Client, userId: string) => PromiseLike<WriteResult>): Promise<SaveState> {
  const user = await requireUser();
  try {
    const client = await createClient();
    const { error } = await operation(client, user.id);
    if (error) {
      if (["42P01", "PGRST205", "PGRST202"].includes(error.code ?? "")) return { error: "O banco precisa da migração de cadastro inicial. Aplique 202611280002_study_setup.sql e tente novamente." };
      if (error.code === "23505") return { error: "Já existe um cadastro com esse identificador ou nome. Confira a lista antes de tentar novamente." };
      if (error.code === "22007") return { error: "O dia local mudou ou o fuso foi alterado. Recarregue a página e confira a exceção de hoje." };
      return { error: "Não foi possível salvar. Confira os campos e se os registros vinculados continuam disponíveis para sua conta." };
    }
    revalidatePath("/", "layout");
    return { success: "Salvo com sucesso." };
  } catch { return { error: "Não foi possível conectar para salvar. Suas alterações continuam no formulário; tente novamente." }; }
}

function fields(form: FormData) { return Object.fromEntries(form.entries()); }
const checked = (form: FormData, name: string) => form.get(name) === "on";

export async function savePreferences(_state: SaveState, form: FormData): Promise<SaveState> {
  const parsed = preferencesSchema.safeParse({ ...fields(form), weekly: Array.from({ length: 7 }, (_, day) => form.get(`day_${day}`)) });
  if (!parsed.success) return { error: "Confira o fuso, os tempos e os sete dias. Use minutos inteiros entre 0 e 1440; foco de 5 a 180 e pausa de 0 a 60." };
  const p = parsed.data;
  return write((client) => client.rpc("save_study_preferences", {
    p_display_name: p.display_name, p_timezone: p.timezone, p_focus_min: p.focus_min, p_break_min: p.break_min,
    p_weekly: p.weekly, p_today_mode: p.today_mode, p_today_minutes: p.today_minutes, p_today_date: p.today_date,
  }));
}
export async function saveSubject(_state: SaveState, form: FormData): Promise<SaveState> {
  const parsed = subjectSchema.safeParse({ ...fields(form), active: checked(form, "active") });
  if (!parsed.success) return { error: "Informe o nome, um peso maior que 0 (até 1000) e uma prioridade de 0,5 a 2." };
  return write((client, userId) => client.from("subjects").upsert({ ...parsed.data, user_id: userId }, { onConflict: "id" }));
}
export async function saveTopic(_state: SaveState, form: FormData): Promise<SaveState> {
  const parsed = topicSchema.safeParse(fields(form));
  if (!parsed.success) return { error: "Escolha uma disciplina, preencha o título e informe uma ordem inteira de 0 a 100000." };
  return write((client, userId) => client.from("topics").upsert({ ...parsed.data, user_id: userId }, { onConflict: "id" }));
}
export async function saveMaterial(_state: SaveState, form: FormData): Promise<SaveState> {
  const parsed = materialSchema.safeParse({ ...fields(form), is_primary: checked(form, "is_primary"), available: checked(form, "available") });
  if (!parsed.success) return { error: "Confira assunto, título, link HTTP/HTTPS sem credenciais, duração inteira (0 a 14400 minutos) e ordem (0 a 100000)." };
  const p = parsed.data;
  return write((client) => client.rpc("save_manual_material", {
    p_id: p.id, p_topic_id: p.topic_id, p_title: p.title, p_url: p.url, p_duration_minutes: p.duration_minutes,
    p_sort_order: p.sort_order, p_is_primary: p.is_primary, p_available: p.available, p_course_kind: p.course_kind, p_teacher: p.teacher,
  }));
}
export async function saveMaterialBatch(_state: SaveState, form: FormData): Promise<SaveState> {
  let input: unknown;
  try {
    const raw = form.get("items");
    if (typeof raw !== "string" || raw.length > 100000) return { error: "O lote excede o limite permitido." };
    input = { topic_id: form.get("topic_id"), items: JSON.parse(raw) };
  } catch { return { error: "Não foi possível ler o lote. Revise os links antes de enviar." }; }
  const parsed = batchSchema.safeParse(input);
  if (!parsed.success) return { error: "Revise os títulos, links e durações. Envie de 1 a 20 materiais, com no máximo uma fonte principal." };
  return write((client) => client.rpc("save_manual_material_batch", { p_topic_id: parsed.data.topic_id, p_items: parsed.data.items }));
}
