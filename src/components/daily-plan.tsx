import Link from "next/link";
import { randomUUID } from "node:crypto";
import type { getPlannerData } from "@/server/planner";
import { parseAutoSource } from "@/domain/drive-organization";
import { StartNextSession } from "./start-next-session";
import { Button } from "./ui/button";
import { formatDuration } from "@/domain/timer";
type Planner = Extract<Awaited<ReturnType<typeof getPlannerData>>, { ready: true }>;
export function DailyPlan({ planner }: { planner: Planner }) {
  const { runtime, data, remaining, plan, circuit } = planner;
  const next = planner.next ?? plan[0]?.candidate;
  const source = parseAutoSource(data.topics.find((t) => t.id === next?.topicId)?.source_ref);
  const warning = source?.basisWarning ?? data.topics.map((t) => parseAutoSource(t.source_ref)).find((s) => s?.active && s.basisWarning)?.basisWarning;
  const slot = circuit.ready ? circuit.state.slots[circuit.state.position] : undefined;
  const blocked = data.topics.filter((t) => !slot || t.subject_id === slot.subjectId).find((t) => {
    const ref = parseAutoSource(t.source_ref);
    return ref?.active && t.state !== "studied" && ref.activityFileIds?.some((id) => {
      const material = data.materials.find((m) => m.drive_file_id === id);
      return (!material || !material.available) && !data.completions.some((c) => c.topic_id === t.id && c.material_id === material?.id);
    });
  });
  return <section aria-labelledby="daily-title" className="mt-7 space-y-5">
    <div><h2 id="daily-title" className="text-2xl font-semibold">Seu próximo estudo</h2><p className="mt-2 text-sm text-muted-foreground">{Math.floor(remaining / 60)} min disponíveis hoje · {Math.floor(runtime.consumed_seconds / 60)} min utilizados, incluindo pausas. Um dia sem estudo não avança seu circuito.</p></div>
    {circuit.ready && slot && <p className="rounded-xl bg-accent p-4 text-sm font-semibold">Circuito · volta {circuit.state.round} · posição {circuit.state.position + 1}/{circuit.state.slots.length} · {formatDuration(Math.max(0, slot.seconds - circuit.state.focusedSeconds))} de foco restantes nesta posição</p>}
    {!circuit.ready && <p role="status" className="rounded-xl bg-muted p-4 text-sm">{"reason" in circuit && circuit.reason === "subjects_limit" ? "O circuito aceita até 50 matérias elegíveis. Ajuste as matérias ativas para usar a alternância automática; o estudo manual continua disponível." : "Confira a migração 009 e a conexão para habilitar o circuito persistente. O timer e os materiais existentes continuam disponíveis; sessões iniciadas sem o circuito não possuem posição/volta."}</p>}
    {warning && <p role="status" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-950">{warning}<Link href="/drive" className="ml-2 underline">Reprocessar a trilha</Link></p>}
    {blocked && !next && <p role="alert" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-950">Uma atividade de “{blocked.title}” ficou indisponível no Drive. Sua posição foi preservada. <Link href="/drive" className="underline">Reconectar e atualizar os materiais</Link></p>}
    <article className="space-y-4 rounded-2xl border border-primary/25 bg-card p-6">
      {runtime.session ? <><h3 className="text-xl font-semibold">Sua sessão está em andamento</h3><p>O cronômetro, o material e seu progresso estão salvos.</p><Button asChild><Link href="/estudo">Continuar de onde parei</Link></Button></> : next ? <>
        <p className="text-sm font-semibold text-primary">{next.subjectName} · {next.preferredKind === "questions" ? "Questões / revisão" : "Aprendizado teórico"}</p><h3 className="break-words text-xl font-semibold">{next.topicTitle}</h3>
        <p className="whitespace-pre-line leading-relaxed">{next.trailInstruction?.split(/\bLink\s*:/i)[0]?.trim() ?? "Estude o próximo trecho deste assunto. Ao parar, registre o ponto de retorno e confirme separadamente o que concluiu."}</p>
        <p className="break-words text-sm">Material recomendado: <strong>{next.materialTitle}</strong>{next.trailSourceTitle ? ` · orientação: ${next.trailSourceTitle}` : " · sequência inferida do curso, sem confirmação da trilha"}</p>
        {plan[0] ? <><p className="text-sm">{formatDuration(plan[0].seconds)} de foco neste bloco. A sessão pode exigir vários blocos; terminar o timer não conclui o assunto.</p><StartNextSession block={plan[0]} circuit={circuit.ready ? circuit.state : undefined} sessionId={randomUUID()} requestId={randomUUID()} /></> : <p role="status" className="text-sm">Sua próxima tarefa permanece aqui. Hoje está configurado como descanso ou o tempo disponível terminou. <Link href="/configuracoes" className="text-primary underline">Informar quanto tempo tenho hoje</Link></p>}
        <Button asChild variant="outline"><a href={next.url} target="_blank" rel="noopener noreferrer">Abrir material original</a></Button>
      </> : <><h3 className="text-xl font-semibold">{data.topics.length ? "Esta posição não tem atividade disponível" : "Prepare seus materiais"}</h3><p className="text-muted-foreground">Confira fontes e pendências da trilha. Nenhum assunto foi concluído automaticamente.</p><Button asChild><Link href="/drive">Preparar meu roteiro</Link></Button></>}
    </article>
  </section>;
}
