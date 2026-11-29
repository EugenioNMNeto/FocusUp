"use client";
import { useActionState } from "react";
import Link from "next/link";
import { startSession } from "@/app/(app)/estudo/actions";
import type { Candidate, PlanBlock } from "@/domain/study-engine";
import { Field, SelectField, SaveButton, useFields } from "./setup-fields";

export function StartSessionForm({ candidates, suggested, focusMinutes, remainingSeconds, sessionId, requestId }: { candidates: Candidate[]; suggested?: PlanBlock; focusMinutes: number; remainingSeconds: number; sessionId: string; requestId: string }) {
  const [state, action, pending] = useActionState(startSession, {});
  const first = suggested?.candidate ?? candidates[0];
  const f = useFields({ session_id: sessionId, request_id: requestId, candidate_key: first ? `${first.topicId}:${first.materialId}` : "", kind: suggested?.kind ?? (first?.theoryEligible === false ? "questions" : "theory"), minutes: suggested ? suggested.seconds / 60 : Math.min(focusMinutes, Math.floor(remainingSeconds / 60)) });
  const options = candidates.filter((candidate) => f.values.kind === "questions" || candidate.theoryEligible !== false);
  const chosen = options.find((candidate) => `${candidate.topicId}:${candidate.materialId}` === f.values.candidate_key) ?? options[0];
  if (!candidates.length || remainingSeconds < 60) return null;
  return <form action={action} aria-busy={pending} className="space-y-5">
    <input type="hidden" {...f.input("session_id")} /><input type="hidden" {...f.input("request_id")} />
    <input type="hidden" name="topic_id" value={chosen?.topicId ?? ""} /><input type="hidden" name="material_id" value={chosen?.materialId ?? ""} />
    <fieldset disabled={pending} className="space-y-4">
      <SelectField label="Atividade" {...f.input("kind")}><option value="theory">Teoria com material</option><option value="questions">Prática de questões (registro de resultados em etapa futura)</option></SelectField>
      <SelectField label="Assunto e fonte (você pode trocar a sugestão)" required name="candidate_key" value={chosen ? `${chosen.topicId}:${chosen.materialId}` : ""} onChange={f.input("candidate_key").onChange}><option value="">Selecione</option>{options.map((candidate) => <option key={`${candidate.topicId}:${candidate.materialId}`} value={`${candidate.topicId}:${candidate.materialId}`}>{candidate.subjectName} · {candidate.topicTitle} · {candidate.materialTitle}</option>)}</SelectField>
      <Field label="Duração do bloco (minutos)" type="number" min={f.values.kind === "questions" ? 5 : 1} max={Math.min(focusMinutes, remainingSeconds / 60)} step="any" required {...f.input("minutes")} />
      {chosen && <p className="text-sm leading-relaxed text-muted-foreground">Posição manual salva: {chosen.positionSeconds} segundos. {chosen.remainingSeconds === null ? "Duração da fonte não informada; o timer não inferirá conclusão." : `Restam ${chosen.remainingSeconds} segundos informados do material.`}</p>}
      {!options.length && <p role="status" className="text-sm text-muted-foreground">Não há teoria pendente com fonte disponível. Selecione prática ou revise o cadastro.</p>}
    </fieldset>
    <SaveButton state={state} pending={pending} label="Iniciar sessão" />
    {state.active && <Link href="/estudo" className="inline-flex min-h-11 items-center text-primary underline">Recuperar sessão em andamento</Link>}
  </form>;
}
