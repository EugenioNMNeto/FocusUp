import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return <main id="conteudo" className="mx-auto max-w-lg px-6 py-20"><p className="text-sm font-semibold text-primary">FOCUSUP · 404</p><h1 className="mt-4 text-3xl font-bold">Página não encontrada.</h1><p className="mt-4 text-muted-foreground">Este endereço não está disponível.</p><Button asChild className="mt-6"><Link href="/dashboard">Voltar ao início</Link></Button></main>;
}
