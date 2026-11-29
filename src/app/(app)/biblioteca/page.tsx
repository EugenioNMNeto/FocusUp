import type { Metadata } from "next";
import Link from "next/link";
import { getStudyData } from "@/server/study-data";
import { materialUrlSchema } from "@/server/validation/setup";
import { parseAutoSource } from "@/domain/drive-organization";
import { SetupUnavailable } from "@/components/setup-unavailable";
import { Button } from "@/components/ui/button";
export const metadata: Metadata = { title: "Biblioteca" };
export default async function LibraryPage({ searchParams }: { searchParams: Promise<{ subject?: string; q?: string; page?: string }> }) {
  const data = await getStudyData();
  if (!data.ready) return <><h1 className="text-3xl font-bold">Biblioteca</h1><SetupUnavailable href="/biblioteca" /></>;
  const params = await searchParams;
  const subject = typeof params.subject === "string" ? params.subject : "";
  const query = typeof params.q === "string" ? params.q.slice(0, 240) : "";
  const files = new Map(data.materials.map((m) => [m.id, m]));
  const topics = data.topics.filter((t) => {
    if (subject && t.subject_id !== subject || parseAutoSource(t.source_ref)?.active === false) return false;
    const titles = data.links.filter((l) => l.topic_id === t.id).map((l) => files.get(l.material_id)?.title ?? "");
    return !query || `${t.title} ${titles.join(" ")}`.toLocaleLowerCase("pt-BR").includes(query.toLocaleLowerCase("pt-BR"));
  });
  const page = Math.min(Math.max(0, Math.floor(Number(params.page) || 0)), Math.max(0, Math.ceil(topics.length / 20) - 1));
  const visible = topics.slice(page * 20, page * 20 + 20);
  const pageLink = (n: number) => `/biblioteca?${new URLSearchParams({ subject, q: query, page: String(n) })}`;
  return <>
    <p className="mb-3 text-sm font-semibold text-primary">SEUS MATERIAIS</p><h1 className="text-3xl font-bold">Biblioteca</h1>
    <p className="mt-3 text-muted-foreground">Assuntos organizados por disciplina. Continuações ficam juntas; materiais equivalentes são alternativas.</p>
    <div className="mt-6 flex flex-wrap gap-3"><Button asChild><Link href="/drive">Mapear pasta do Google Drive</Link></Button><Button asChild variant="outline"><Link href="/estudo">Ir estudar</Link></Button></div>
    <form method="get" className="mt-7 grid items-end gap-4 rounded-2xl border border-border bg-card p-5 sm:grid-cols-[1fr_1fr_auto]">
      <div><label htmlFor="library-subject" className="mb-2 block text-sm font-semibold">Disciplina</label><select id="library-subject" name="subject" defaultValue={subject} className="min-h-12 w-full rounded-xl border border-border bg-card p-3"><option value="">Todas</option>{data.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
      <div><label htmlFor="library-query" className="mb-2 block text-sm font-semibold">Buscar assunto ou material</label><input id="library-query" name="q" defaultValue={query} maxLength={240} className="min-h-12 w-full rounded-xl border border-border p-3" /></div><Button type="submit" variant="outline">Buscar</Button>
    </form>
    <p role="status" className="mt-5 text-sm text-muted-foreground">{topics.length} assuntos · página {page + 1}</p>
    {!topics.length && <section className="mt-5 rounded-2xl border border-dashed border-border p-6"><h2 className="text-lg font-semibold">{data.topics.length ? "Nenhum assunto corresponde à busca." : "Comece pelo link da sua pasta."}</h2><p className="mt-2 text-muted-foreground">{data.topics.length ? "Ajuste os filtros para ver seus materiais." : "O mapeamento encontra os materiais e prepara sua sequência sem cadastros por arquivo."}</p></section>}
    <div className="mt-6 space-y-6">{data.subjects.filter((s) => visible.some((t) => t.subject_id === s.id)).map((s) => <section key={s.id}><h2 className="mb-4 text-xl font-semibold">{s.name}</h2><div className="space-y-3">{visible.filter((t) => t.subject_id === s.id).map((t) => {
      const source = parseAutoSource(t.source_ref), sequence = source?.activityFileIds ?? [];
      const linked = data.links.filter((l) => l.topic_id === t.id).flatMap((l) => { const m = files.get(l.material_id); return m ? [{ ...m, main: sequence.length ? sequence.includes(m.drive_file_id ?? "") : l.is_primary }] : []; });
      linked.sort((a, b) => Number(b.main) - Number(a.main) || (sequence.indexOf(a.drive_file_id ?? "") - sequence.indexOf(b.drive_file_id ?? "")));
      return <details key={t.id} className="rounded-2xl border border-border bg-card p-5"><summary className="min-h-11 cursor-pointer py-2"><span className="font-semibold">{t.title}</span><span className="ml-3 text-sm text-muted-foreground">{t.state === "studied" ? "Estudado" : "Pendente"} · {linked.filter((m) => m.main).length} atividades</span></summary>
        <ul className="mt-4 divide-y divide-border">{linked.filter((m) => !query || m.title.toLocaleLowerCase("pt-BR").includes(query.toLocaleLowerCase("pt-BR")) || t.title.toLocaleLowerCase("pt-BR").includes(query.toLocaleLowerCase("pt-BR"))).slice(0, 30).map((m) => <li key={m.id} className="py-4"><p className="mb-2 text-xs font-semibold text-primary">{!m.available ? "INDISPONÍVEL" : m.main ? "SEQUÊNCIA PRINCIPAL" : "ALTERNATIVA"}</p>{m.available && materialUrlSchema.safeParse(m.url).success ? <a className="inline-flex min-h-11 items-center break-words text-sm underline" href={m.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{m.title}</a> : <p className="text-sm">{m.title}</p>}</li>)}</ul>
        {linked.length > 30 && <p className="mt-3 text-sm text-muted-foreground">Mostrando 30 de {linked.length} materiais deste assunto. Use a busca para localizar um título.</p>}
        {source?.sourceTitle && <p className="mt-3 text-sm text-muted-foreground">Referência: {source.sourceTitle}</p>}
        <details className="mt-3"><summary className="min-h-11 cursor-pointer py-2 text-sm text-muted-foreground">Corrigir dados do material</summary><ul className="mt-2 space-y-2">{linked.filter((m) => !query || m.title.toLocaleLowerCase("pt-BR").includes(query.toLocaleLowerCase("pt-BR"))).slice(0, 30).map((m) => <li key={m.id}><Link href={`/biblioteca/manual?material=${m.id}`} className="inline-flex min-h-11 items-center text-sm text-primary underline">Editar {m.title}</Link></li>)}</ul></details>
      </details>;
    })}</div></section>)}</div>
    <nav aria-label="Páginas da biblioteca" className="mt-6 flex gap-4">{page > 0 && <Button asChild variant="outline"><Link href={pageLink(page - 1)}>Anterior</Link></Button>}{(page + 1) * 20 < topics.length && <Button asChild variant="outline"><Link href={pageLink(page + 1)}>Próxima</Link></Button>}</nav>
    <details className="mt-8 text-sm"><summary className="min-h-11 cursor-pointer py-3">Cadastro manual e correções</summary><p className="my-3 text-muted-foreground">Use somente se precisar complementar o mapeamento.</p><Link href="/biblioteca/manual" className="mr-5 inline-flex min-h-11 items-center text-primary underline">Adicionar ou corrigir material</Link><Link href="/ciclo" className="inline-flex min-h-11 items-center text-primary underline">Editar disciplinas e assuntos</Link></details>
  </>;
}
