"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { credentialsSchema } from "@/server/validation/auth";
import { getSupabaseConfig } from "@/server/supabase/config";
import { createClient } from "@/server/supabase/server";

export type AuthState = { error?: string };

export async function signIn(_previous: AuthState, formData: FormData): Promise<AuthState> {
  const parsed = credentialsSchema.safeParse({ email: formData.get("email"), password: formData.get("password") });
  if (!parsed.success) return { error: "Informe um e-mail válido e sua senha." };
  if (!getSupabaseConfig(process.env)) return { error: "O acesso ainda não foi configurado. Consulte as instruções abaixo." };

  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signInWithPassword(parsed.data);
    if (error) {
      if (error.status === 429) return { error: "Muitas tentativas. Aguarde alguns minutos e tente novamente." };
      if (!error.status || error.status >= 500) return { error: "O serviço de acesso está indisponível. Tente novamente em instantes." };
      return { error: "Não foi possível entrar. Confira seu e-mail, senha e a confirmação da conta." };
    }
  } catch {
    return { error: "Não foi possível conectar. Verifique sua conexão e tente novamente." };
  }
  revalidatePath("/", "layout");
  redirect("/estudo");
}

export async function signOut(): Promise<AuthState> {
  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signOut();
    if (error) return { error: "Não foi possível encerrar a sessão. Tente novamente." };
  } catch {
    return { error: "Não foi possível conectar para sair. Verifique sua conexão e tente novamente." };
  }
  revalidatePath("/", "layout");
  redirect("/login");
}
