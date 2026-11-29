import Link from "next/link";
import { Button } from "./ui/button";
export function PlannerUnavailable() {
  return <section role="alert" className="mt-8 rounded-2xl border border-border bg-card p-6"><h2 className="text-xl font-semibold">O estudo ainda não está disponível.</h2><p className="my-4 leading-relaxed text-muted-foreground">Confira a conexão. Se você acabou de atualizar o aplicativo, aplique as migrações 003 e 004 no SQL Editor do Supabase, na ordem indicada no README, e recarregue a página.</p><Button asChild variant="outline"><a href="/estudo">Tentar novamente</a></Button><p className="mt-4 text-sm"><Link href="/biblioteca" className="text-primary underline">Você pode continuar abrindo seus materiais na Biblioteca.</Link></p></section>;
}
