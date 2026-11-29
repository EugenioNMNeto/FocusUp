import type { Metadata } from "next";
import Link from "next/link";
import { randomUUID } from "node:crypto";
import { getStudyData } from "@/server/study-data";
import { SubjectForm, TopicForm } from "@/components/catalog-forms";
import { SetupUnavailable } from "@/components/setup-unavailable";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Disciplinas e assuntos" };

export default async function CyclePage() {
  const data = await getStudyData();
  if (!data.ready) return <><h1 className="text-3xl font-bold">Disciplinas e assuntos</h1><SetupUnavailable href="/ciclo" /></>;
  return <>
    <p className="mb-3 text-sm font-semibold text-primary">PREPARE SEU CICLO</p>
    <h1 className="text-3xl font-bold tracking-tight">Disciplinas e assuntos</h1>
    <p className="mt-3 leading-relaxed text-muted-foreground">Cadastre o que você vai estudar e organize a ordem. O plano diário usa suas prioridades e continua o assunto que ficou em andamento.</p>
    <section className="mt-8 rounded-2xl border border-border bg-card p-6"><h2 className="mb-6 text-xl font-semibold">Nova disciplina</h2><SubjectForm newId={randomUUID()} /></section>
    {!data.subjects.length && <p role="status" className="mt-6 rounded-2xl border border-dashed border-border p-6 text-muted-foreground">Nenhuma disciplina cadastrada. Comece pelo formulário acima e adicione somente o conteúdo que você confirmou na sua preparação.</p>}
    <div className="mt-8 space-y-6">{data.subjects.map((subject) => {
      const topics = data.topics.filter((topic) => topic.subject_id === subject.id);
      return <section key={subject.id} className="rounded-2xl border border-border bg-card p-6" aria-labelledby={`subject-${subject.id}`}>
        <div className="flex flex-wrap items-start justify-between gap-3"><h2 id={`subject-${subject.id}`} className="break-words text-xl font-semibold">{subject.name}</h2><span className="rounded-full bg-muted px-3 py-2 text-sm">{subject.active ? "Ativa" : "Inativa"} · Peso {subject.base_weight} · Prioridade {subject.manual_multiplier}</span></div>
        <details className="mt-5 rounded-xl border border-border p-4"><summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold">Editar disciplina</summary><div className="mt-4"><SubjectForm newId={subject.id} initial={subject} /></div></details>
        <h3 className="mb-3 mt-6 font-semibold">Assuntos · {topics.length}</h3>
        {!topics.length && <p className="text-sm text-muted-foreground">Ainda sem assuntos. Cadastre o primeiro abaixo.</p>}
        <ul className="space-y-3">{topics.map((topic) => <li key={topic.id}><details className="rounded-xl border border-border p-4"><summary className="min-h-11 cursor-pointer break-words py-2"><span className="font-medium">{topic.sort_order} · {topic.title}</span><span className="ml-3 text-sm text-muted-foreground">Editar assunto</span></summary><div className="mt-4"><TopicForm newId={topic.id} subjects={data.subjects} initial={topic} /></div></details></li>)}</ul>
        <details className="mt-5 rounded-xl bg-background p-4"><summary className="min-h-11 cursor-pointer py-2 font-semibold text-primary">Adicionar assunto</summary><div className="mt-4"><TopicForm newId={randomUUID()} subjects={data.subjects} subjectId={subject.id} nextOrder={Math.min(100000, topics.reduce((max, topic) => Math.max(max, topic.sort_order), 0) + 1)} /></div></details>
      </section>;
    })}</div>
    {!!data.topics.length && <Button asChild className="mt-8"><Link href="/biblioteca">Vincular materiais aos assuntos</Link></Button>}
  </>;
}
