"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth";
import { createClient } from "@/server/supabase/server";
import type { SaveState } from "../actions";
export async function saveCircuitMinutes(_previous: SaveState, form: FormData): Promise<SaveState> {
  const minutes = z.coerce.number().int().min(5).max(180).safeParse(form.get("minutes"));
  if (!minutes.success) return { error: "Informe de 5 a 180 minutos inteiros." };
  const user = await requireUser(), client = await createClient();
  const result = await client.from("profiles").update({ loop_minutes: minutes.data }).eq("user_id", user.id);
  if (result.error) return { error: "Não foi possível salvar a duração. Confira a migração 009 e sua conexão." };
  revalidatePath("/", "layout"); return { success: "Duração salva. O circuito atual é preservado até a próxima volta." };
}
export async function skipCircuitPosition(_previous: SaveState, form: FormData): Promise<SaveState> {
  await requireUser();
  if (form.get("confirm") !== "on") return { error: "Confirme que deseja pular sem contar o tempo restante." };
  const input = z.object({ version: z.coerce.number().int().positive(), round: z.coerce.number().int().positive(), position: z.coerce.number().int().nonnegative() }).safeParse(Object.fromEntries(form));
  if (!input.success) return { error: "Recarregue para conferir a posição atual." };
  const client = await createClient();
  const result = await client.rpc("skip_circuit_position", { p_version: input.data.version, p_round: input.data.round, p_position: input.data.position });
  if (result.error) return { error: result.error.code === "55000" ? "Finalize a sessão em andamento antes de pular a posição." : "O circuito mudou ou a conexão falhou. Recarregue antes de tentar novamente." };
  revalidatePath("/", "layout"); return { success: "Posição pulada sem contar estudo ou concluir assunto." };
}
