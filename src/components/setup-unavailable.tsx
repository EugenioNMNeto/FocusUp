import { Button } from "./ui/button";

export function SetupUnavailable({ href }: { href: string }) {
  return <section role="alert" className="mt-8 rounded-2xl border border-border bg-card p-6">
    <h2 className="text-xl font-semibold">Não foi possível carregar os cadastros.</h2>
    <p className="my-4 leading-relaxed text-muted-foreground">Confira a conexão. No primeiro acesso desta etapa, aplique a migração <code>202611280002_study_setup.sql</code> no SQL Editor do Supabase e recarregue a página. As instruções estão no README.</p>
    <Button asChild variant="outline"><a href={href}>Tentar novamente</a></Button>
  </section>;
}
