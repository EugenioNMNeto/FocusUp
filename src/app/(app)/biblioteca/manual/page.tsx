import Link from "next/link";
import { randomUUID } from "node:crypto";
import { getStudyData } from "@/server/study-data";
import { MaterialForm } from "@/components/catalog-forms";
import { BulkMaterialForm } from "@/components/bulk-material-form";
import { SetupUnavailable } from "@/components/setup-unavailable";
export default async function ManualLibraryPage({ searchParams }: { searchParams: Promise<{ material?: string }> }) {
  const data = await getStudyData();
  const params = await searchParams;
  if (!data.ready) return <SetupUnavailable href="/biblioteca/manual" />;
  return <><Link className="inline-flex min-h-11 items-center text-primary underline" href="/biblioteca">Voltar à Biblioteca</Link><h1 className="mt-4 text-2xl font-bold">Adicionar ou corrigir um material</h1><p className="mt-3 text-muted-foreground">Alternativa para links que não vieram do mapeamento. O cadastro é opcional.</p>{!data.topics.length ? <Link className="mt-5 inline-flex min-h-11 items-center text-primary underline" href="/ciclo">Cadastrar disciplina e assunto</Link> : <><section className="mt-6 rounded-2xl border border-border bg-card p-6"><MaterialForm newId={randomUUID()} topics={data.topics} subjects={data.subjects} /></section><details className="mt-5 rounded-2xl border border-border bg-card p-6"><summary className="min-h-11 cursor-pointer py-2 font-semibold">Colar vários links</summary><BulkMaterialForm topics={data.topics} subjects={data.subjects} /></details><details className="mt-5 rounded-2xl border border-border bg-card p-6"><summary className="min-h-11 cursor-pointer py-2 font-semibold">Corrigir material cadastrado</summary>{(params.material ? data.materials.filter((m) => m.id === params.material) : data.materials.slice(0, 30)).map((m) => <details key={m.id} className="mt-4 border-t border-border pt-3"><summary className="min-h-11 cursor-pointer py-2 text-sm">{m.title}</summary><MaterialForm newId={m.id} initial={m} link={data.links.find((l) => l.material_id === m.id)} topics={data.topics} subjects={data.subjects} /></details>)}</details></>}</>;
}
