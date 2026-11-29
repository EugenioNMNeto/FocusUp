import type { Metadata } from "next";
import { BookOpen, LockKeyhole, Sprout } from "lucide-react";
import { redirect } from "next/navigation";
import { Brand } from "@/components/brand";
import { LoginForm } from "@/components/auth-form";
import { getSupabaseConfig } from "@/server/supabase/config";
import { createClient } from "@/server/supabase/server";

export const metadata: Metadata = { title: "Entrar" };
export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const configured = !!getSupabaseConfig(process.env);
  let signedIn = false;
  let unavailable = (await searchParams).status === "unavailable";
  if (configured) {
    try {
      const supabase = await createClient();
      const { data, error } = await supabase.auth.getUser();
      signedIn = !!data.user;
      if (error && (!error.status || error.status >= 500)) unavailable = true;
    } catch { unavailable = true; }
  }
  if (signedIn) redirect("/dashboard");

  return <main id="conteudo" className="mx-auto grid min-h-dvh max-w-7xl lg:grid-cols-2">
    <section className="relative flex flex-col justify-between overflow-hidden p-6 sm:p-12 lg:p-16" aria-labelledby="intro-title">
      <Brand />
      <div className="my-12 lg:my-20">
        <span className="mb-6 inline-flex items-center gap-2 rounded-full border border-primary/20 bg-white/70 px-4 py-2 text-sm font-semibold text-primary"><Sprout size={16} aria-hidden="true" /> Um passo de cada vez</span>
        <h1 id="intro-title" className="max-w-lg text-4xl font-bold leading-tight tracking-tight sm:text-5xl">Seu próximo nível<br />começa <span className="text-primary">agora.</span></h1>
        <p className="mt-6 max-w-sm text-lg leading-relaxed text-muted-foreground">Um espaço para organizar sua preparação, respeitar seu ritmo e seguir em frente.</p>
        <div className="mt-10 flex max-w-sm items-center gap-4 rounded-2xl border border-primary/10 bg-card p-5 shadow-sm">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-accent"><BookOpen size={24} aria-hidden="true" /></span>
          <div><p className="font-semibold">Seu foco tem um lugar.</p><p className="mt-1 text-sm text-muted-foreground">Preparação para concursos · INSS</p></div>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">Consistência se constrói no seu ritmo.</p>
    </section>

    <section className="flex items-center justify-center bg-card px-6 py-12 sm:px-12 lg:my-6 lg:mr-6 lg:rounded-3xl lg:border lg:border-border" aria-labelledby="login-title">
      <div className="w-full max-w-sm">
        <span className="mb-6 inline-flex size-12 items-center justify-center rounded-2xl bg-background text-primary"><LockKeyhole size={23} aria-hidden="true" /></span>
        <h2 id="login-title" className="text-3xl font-bold tracking-tight">Bom ter você aqui.</h2>
        <p className="mb-8 mt-3 leading-relaxed text-muted-foreground">Entre para acessar seu espaço de estudos.</p>
        {unavailable && <p role="alert" className="mb-6 rounded-xl bg-amber-50 p-4 text-sm text-amber-950">O serviço de acesso está indisponível. Verifique a conexão e tente entrar novamente.</p>}
        {configured ? <>
          <LoginForm />
          <details className="mt-6 text-sm text-muted-foreground"><summary className="min-h-11 cursor-pointer py-3 font-medium">Precisa de acesso ou esqueceu a senha?</summary><p className="mt-2 leading-relaxed">Neste MVP pessoal, as contas são criadas pelo responsável no Supabase. Solicite a criação da conta ou a recuperação de senha por esse mesmo canal.</p></details>
        </> : <div className="rounded-2xl border border-border bg-background p-5" role="status">
          <h3 className="font-semibold">Vamos preparar seu acesso</h3>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">O serviço de acesso ainda não está conectado. Configure o ambiente seguindo o README do projeto e reinicie o aplicativo para entrar com sua conta.</p>
        </div>}
        <p className="mt-8 border-t border-border pt-6 text-sm leading-relaxed text-muted-foreground">Seu progresso é pessoal. O FocusUp não altera seus materiais originais.</p>
      </div>
    </section>
  </main>;
}
