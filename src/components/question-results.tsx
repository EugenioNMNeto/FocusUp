"use client";
import { useActionState, useState } from "react";
import { saveQuestionResults } from "@/app/(app)/estudo/question-actions";
import { Field, SaveButton } from "./setup-fields";
import { Button } from "./ui/button";
export function QuestionResults({ sessionId, requestId, savedCorrect, savedWrong }: { sessionId: string; requestId: string; savedCorrect: number; savedWrong: number }) {
  const [request, setRequest] = useState(requestId);
  const [state, action, pending] = useActionState(saveQuestionResults, {});
  const confirmed = !!state.success && state.requestId === request;
  return <section className="rounded-2xl border border-border bg-card p-6" aria-labelledby="questions-title">
    <h2 id="questions-title" className="text-lg font-semibold">Questões</h2>
    <p className="mt-2 text-sm text-muted-foreground">Registre o que resolveu no material ou em outra plataforma. Nesta sessão: {savedCorrect} acertos · {savedWrong} erros confirmados.</p>
    {confirmed ? <div className="mt-4 space-y-3"><p role="status">{state.success}</p><Button variant="outline" onClick={() => { setRequest(crypto.randomUUID()); }}>Registrar mais questões</Button></div> : <form action={action} className="mt-4 space-y-4">
      <input type="hidden" name="session_id" value={sessionId} /><input type="hidden" name="request_id" value={request} />
      <fieldset disabled={pending} className="grid grid-cols-2 gap-4"><Field label="Acertos" name="correct" type="number" min={0} max={10000} step={1} required defaultValue={0} /><Field label="Erros" name="wrong" type="number" min={0} max={10000} step={1} required defaultValue={0} /></fieldset>
      <SaveButton pending={pending} state={state.requestId === request || !state.success ? state : {}} label="Salvar questões" />
    </form>}
  </section>;
}
