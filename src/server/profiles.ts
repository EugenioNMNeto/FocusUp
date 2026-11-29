import "server-only";
import { cache } from "react";
import { createClient } from "./supabase/server";

export const getProfile = cache(async (userId: string) => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("profiles")
    .select("display_name, timezone, focus_min, break_min")
    .eq("user_id", userId).maybeSingle();
  if (error || !data) throw new Error("Não foi possível carregar o perfil.");
  return data as { display_name: string; timezone: string; focus_min: number; break_min: number };
});
