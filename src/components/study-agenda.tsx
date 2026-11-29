import type { getPlannerData } from "@/server/planner";
import { parseAutoSource } from "@/domain/drive-organization";
type Planner = Extract<Awaited<ReturnType<typeof getPlannerData>>, { ready: true }>;
export function StudyAgenda({ planner }: { planner: Planner }) {
  const { data, runtime, circuit, candidates } = planner;
  const topic = data.topics.find((t) => t.id === (runtime.session?.topic_id ?? planner.next?.topicId));
  const source = parseAutoSource(topic?.source_ref);
  const sequence = source?.activityFileIds?.flatMap((id) => {
    const m = data.materials.find((m) => m.drive_file_id === id);
    return m ? [{ id: m.id, title: m.title, completed: data.completions.some((c) => c.topic_id === topic?.id && c.material_id === m.id) }] : [];
  }) ?? (topic ? data.links.filter((l) => l.topic_id === topic.id && l.is_primary).flatMap((l) => {
    const m = data.materials.find((m) => m.id === l.material_id); return m ? [{ id: m.id, title: m.title, completed: false }] : [];
  }) : []);
  const slots = circuit.ready ? Array.from({ length: Math.min(5, circuit.state.slots.length) }, (_, i) => circuit.state.slots[(circuit.state.position + i + 1) % circuit.state.slots.length]!) : [];
  return <div className="mt-6 grid gap-5 lg:grid-cols-2">
    {!!sequence.length && <section className="rounded-2xl border border-border bg-card p-6"><h2 className="text-lg font-semibold">Atividades deste assunto</h2><ol className="mt-4 space-y-3 text-sm">{sequence.slice(0, 6).map((a, i) => <li key={a.id} className="flex gap-3"><span className="font-semibold text-primary">{a.completed ? "✓" : `${i + 1}.`}</span><span className={a.completed ? "text-muted-foreground line-through" : "break-words"}>{a.title}{runtime.session?.material_id === a.id ? " · agora" : ""}</span></li>)}</ol>{sequence.length > 6 && <p className="mt-3 text-sm text-muted-foreground">Mais {sequence.length - 6} atividades na Biblioteca.</p>}</section>}
    {!!slots.length && <section className="rounded-2xl border border-border bg-card p-6"><h2 className="text-lg font-semibold">Depois, no ciclo</h2><p className="mt-2 text-sm text-muted-foreground">A cada troca de disciplina, retomamos o próximo assunto pendente. Sem datas fixas.</p><ol className="mt-4 space-y-4">{slots.map((slot, i) => {
      const next = candidates.find((c) => c.subjectId === slot.subjectId);
      return <li key={i} className="flex gap-3 text-sm"><span className="font-semibold text-primary">{i + 1}.</span><div><p className="font-semibold">{data.subjects.find((s) => s.id === slot.subjectId)?.name ?? "Disciplina"}</p><p className="mt-1 text-muted-foreground">{next?.topicTitle ?? "Assuntos concluídos; confira a Biblioteca."} · {slot.seconds / 60} min</p></div></li>;
    })}</ol></section>}
  </div>;
}
