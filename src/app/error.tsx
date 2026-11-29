"use client";

import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <section role="alert" className="mx-auto my-12 max-w-lg rounded-2xl border border-border bg-card p-8">
    <h1 className="text-2xl font-bold">Não foi possível carregar seu espaço.</h1>
    <p className="mt-4 leading-relaxed text-muted-foreground">Verifique a conexão e tente novamente. Se o problema continuar no primeiro acesso, confira se a migração do banco foi aplicada conforme o README.</p>
    <Button onClick={reset} className="mt-6">Tentar novamente</Button>
  </section>;
}
