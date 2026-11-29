"use client";
import { useActionState } from "react";
import { categories } from "@/domain/material-classification";
import type { ClassificationRow } from "@/server/classifications";
import { reviewClassification } from "@/app/(app)/drive/classification-actions";
import { Field, SelectField } from "./setup-fields";
import { Button } from "./ui/button";
export const categoryLabels: Record<typeof categories[number], string> = { theory_video: "Videoaula teórica", theory_pdf: "Apostila / teoria", highlighted_pdf: "Apostila grifada", questions: "Questões comentadas", review: "Revisão", summary: "Resumo", mindmap: "Mapa mental", mock: "Simulado", mentoring: "Mentoria", trail: "Trilha Estratégica", guide: "Orientações", unknown: "Não classificado" };
export function ClassificationReview({ row }: { row: ClassificationRow }) {
  const [state, action, pending] = useActionState(reviewClassification, {});
  const value = row.reviewed ?? row.analysis;
  return <article className="space-y-3 rounded-xl border border-border p-4">
    <h3 className="break-words font-semibold">{row.title}</h3><p className="break-words text-sm text-muted-foreground">{row.path}</p>
    <p className="text-sm">{row.model} · {row.status === "approved" ? "Revisão confirmada" : row.status === "rejected" ? "Rejeitada" : "Sugestão para avaliar"}{row.stale ? " · Arquivo alterado: reprocessamento necessário" : ""}{!row.available ? " · Indisponível no catálogo" : ""}</p>
    {row.error && <p role="status" className="text-sm text-destructive">Não foi possível classificar este arquivo. Repita a amostra no processador para tentar novamente.</p>}
    {value && <><p className="text-sm">{value.subject ?? "Disciplina incerta"} · {value.topic ?? "Assunto não identificado"} · {categoryLabels[value.category]}</p><p className="text-sm text-muted-foreground">Confiança informada pelo classificador: {value.confidence === "high" ? "alta" : value.confidence === "medium" ? "média" : "baixa"}. Não é uma medida de acurácia.</p>
      <details><summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">Evidências e correção opcional</summary>
        <ul className="mb-4 space-y-2 text-sm">{value.evidence.map((e, index) => <li key={index} className="break-words"><strong>{e.field}:</strong> {e.quote}</li>)}</ul>
        <form action={action} className="space-y-4"><input type="hidden" name="fileId" value={row.fileId} /><input type="hidden" name="hash" value={row.hash} /><fieldset disabled={pending || row.stale || !row.available} className="grid gap-4 sm:grid-cols-2"><Field label="Disciplina" name="subject" maxLength={240} defaultValue={value.subject ?? ""} /><Field label="Assunto" name="topic" maxLength={240} defaultValue={value.topic ?? ""} /><Field label="Professor" name="teacher" maxLength={240} defaultValue={value.teacher ?? ""} /><Field label="Curso / origem" name="course" maxLength={4096} defaultValue={value.course ?? ""} /><SelectField label="Tipo de material" name="category" defaultValue={value.category}>{categories.map((c) => <option key={c} value={c}>{categoryLabels[c]}</option>)}</SelectField></fieldset><div className="flex flex-wrap gap-3"><Button name="status" value="approved" disabled={pending || row.stale || !row.available}>{pending ? "Salvando…" : "Confirmar classificação"}</Button><Button name="status" value="rejected" variant="outline" disabled={pending || row.stale || !row.available}>Rejeitar sugestão</Button></div>{state.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}{state.success && <p role="status" className="text-sm">{state.success}</p>}</form>
      </details></>}
  </article>;
}
