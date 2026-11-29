import Link from "next/link";
import { Check, Sprout, BookOpen, CalendarDays, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";

type Setup = { availabilityConfigured: boolean; subjects: number; topics: number; materials: number; todayMinutes: number };
export function DashboardContent({ displayName, preview = false, setup }: { displayName?: string; preview?: boolean; setup?: Setup }) {
  const StatusIcon = preview ? Eye : Check;
  const next = !setup?.subjects || !setup?.topics ? { href: "/drive", label: "Colar pasta e gerar meu roteiro", text: "Envie o link geral do Drive. O FocusUp identifica as matérias, lê a trilha e prepara as próximas aulas e os dias de estudo automaticamente." }
    : !setup.availabilityConfigured ? { href: "/configuracoes", label: "Personalizar meu tempo de estudo", text: "Seu roteiro está salvo. Você pode ajustar o tempo reservado para cada dia." }
    : !setup.materials ? { href: "/biblioteca", label: "Cadastrar meus materiais", text: "Disciplinas e assuntos já estão cadastrados. Vincule seus links para ter as fontes de estudo à mão." }
    : { href: "/roteiro", label: "Abrir meu roteiro de estudo", text: "Confira sua próxima aula e os dias de estudo. O roteiro acompanha seu progresso e o tempo disponível." };
  return <>
    <p className="mb-3 text-sm font-semibold text-primary">SEU ESPAÇO · INSS</p>
    <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{displayName ? `Olá, ${displayName}.` : "Seu começo está aqui."}</h1>
    <p className="mt-3 text-muted-foreground">Cada passo conta. Vamos preparar o caminho para seus estudos.</p>

    <section className="mt-9 grid gap-6 rounded-2xl border border-primary/15 bg-card p-6 shadow-sm sm:p-8 lg:grid-cols-[1fr_auto]" aria-labelledby="welcome-title">
      <div>
        <span className="mb-5 inline-flex items-center gap-2 rounded-full bg-accent px-3 py-2 text-sm font-semibold"><StatusIcon size={16} aria-hidden="true" />{preview ? "Conheça o FocusUp" : "Conta conectada"}</span>
        <h2 id="welcome-title" className="text-2xl font-bold">Um espaço só seu.</h2>
        <p className="mt-3 max-w-lg leading-relaxed text-muted-foreground">{preview ? "Este é o painel inicial do FocusUp. Para usar uma conta real e salvar seu progresso, conecte o Supabase seguindo as instruções do README." : next.text}</p>
        <Button asChild className="mt-6"><Link href={preview ? "/login" : next.href}>{preview ? "Voltar ao acesso" : next.label}</Link></Button>
      </div>
      <span className="hidden size-32 items-center justify-center self-center rounded-full bg-background text-primary lg:flex"><Sprout size={64} strokeWidth={1.5} aria-hidden="true" /></span>
    </section>

    <section className="mt-8 grid gap-5 sm:grid-cols-2" aria-label="Preparação inicial">
      <article className="rounded-2xl border border-border bg-card p-6">
        <CalendarDays className="mb-5 text-primary" size={24} aria-hidden="true" />
        <h2 className="text-lg font-semibold">Estudos no seu ritmo</h2>
        <p className="mt-2 leading-relaxed text-muted-foreground">{setup?.availabilityConfigured ? setup.todayMinutes === 0 ? "Hoje é dia de descanso na sua disponibilidade. Sem dívida de estudo." : `${setup.todayMinutes} minutos disponíveis hoje, incluindo pausas. Você pode ajustar só hoje nas configurações.` : "Defina sua disponibilidade semanal e ajuste quando precisar. Dias de descanso fazem parte do plano."}</p>
      </article>
      <article className="rounded-2xl border border-border bg-card p-6">
        <BookOpen className="mb-5 text-primary" size={24} aria-hidden="true" />
        <h2 className="text-lg font-semibold">Seus materiais, seu caminho</h2>
        <p className="mt-2 leading-relaxed text-muted-foreground">{setup ? `${setup.subjects} disciplinas ativas · ${setup.topics} assuntos · ${setup.materials} materiais disponíveis.` : "A biblioteca reúne os links que você cadastrar. Nenhuma aula é adicionada automaticamente."}</p>
      </article>
    </section>
    <p className="mt-8 text-sm text-muted-foreground">Ainda sem dados de estudo. Sessões, questões e evolução aparecerão quando esses registros estiverem disponíveis.</p>
  </>;
}
