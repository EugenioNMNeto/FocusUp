import Link from "next/link";
import { Brand } from "@/components/brand";
import { AppNav } from "@/components/app-nav";
import { LogoutForm } from "@/components/auth-form";
import { Button } from "@/components/ui/button";

export function WorkspaceShell({ children, preview = false }: { children: React.ReactNode; preview?: boolean }) {
  const accountAction = preview ? <Button asChild variant="ghost"><Link href="/login">Voltar ao acesso</Link></Button> : <LogoutForm />;
  return <div className="min-h-dvh md:pl-64">
    <aside className="fixed inset-y-0 left-0 hidden w-64 flex-col border-r border-border bg-card p-6 md:flex">
      <Brand />
      <p className="mb-10 mt-3 pl-1 text-sm text-muted-foreground">Seu espaço de estudos</p>
      <AppNav preview={preview} />
      <div className="mt-auto border-t border-border pt-5">{accountAction}<p className="mt-5 text-sm leading-relaxed text-muted-foreground">Pequenos passos.<br />Um novo nível a cada dia.</p></div>
    </aside>
    <header className="flex items-center justify-between gap-3 border-b border-border bg-card px-5 py-4 md:hidden"><Brand />{accountAction}</header>
    <main id="conteudo" className="mx-auto max-w-6xl px-5 pb-32 pt-8 sm:px-10 md:pb-12 md:pt-12">
      {preview && <p role="status" className="mb-8 rounded-xl border border-primary/20 bg-accent p-4 text-sm leading-relaxed"><strong>Prévia local.</strong> Você está visualizando a interface sem uma conta conectada. Nenhum dado é salvo.</p>}
      {children}
    </main>
    <div className="fixed inset-x-0 bottom-0 border-t border-border bg-card px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] md:hidden"><AppNav mobile preview={preview} /></div>
  </div>;
}
