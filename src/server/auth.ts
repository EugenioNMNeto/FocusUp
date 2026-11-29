import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";
import { getSupabaseConfig } from "./supabase/config";

// React cache is scoped to the render request, never shared across users.
export const requireUser = cache(async () => {
  if (!getSupabaseConfig(process.env)) redirect("/login");
  const supabase = await createClient();
  let result;
  try {
    result = await supabase.auth.getUser();
  } catch {
    redirect("/login?status=unavailable");
  }
  if (result.error || !result.data.user) redirect("/login");
  return result.data.user;
});
