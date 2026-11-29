"use server";
import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/server/auth";
import { getProfile } from "@/server/profiles";
import { createClient } from "@/server/supabase/server";
import { getLocalDay } from "@/domain/availability";
import type { SaveState } from "../actions";
export async function saveTodayBudget(_previous: SaveState, form: FormData): Promise<SaveState> {
  const parsed = z.string().trim().regex(/^\d{1,4}$/).transform(Number).pipe(z.number().int().min(0).max(1440)).safeParse(form.get("minutes"));
  if (!parsed.success) return { error: "Informe minutos inteiros de 0 a 1440. Zero significa descanso." };
  const user = await requireUser(), profile = await getProfile(user.id), client = await createClient();
  const today = getLocalDay(new Date(), profile.timezone);
  const result = await client.from("availability_overrides").upsert({ user_id: user.id, local_date: today.date, minutes: parsed.data }, { onConflict: "user_id,local_date" });
  if (result.error) return { error: "Não foi possível salvar o tempo de hoje. Confira a conexão e tente novamente." };
  revalidatePath("/", "layout"); return { success: "Tempo de hoje salvo. Sua semana e a ordem do circuito foram preservadas." };
}
