"use client";

import { useActionState, useId, useState } from "react";
import { saveMaterialBatch } from "@/app/(app)/actions";
import { materialUrlSchema } from "@/server/validation/setup";
import type { Subject, Topic } from "@/server/study-data";
import { Field, SelectField, SaveButton } from "./setup-fields";
import { Button } from "./ui/button";

type Row = { id: string; title: string; url: string; duration_minutes: string; sort_order: number; available: boolean; course_kind: string; teacher: string };
export function BulkMaterialForm({ topics, subjects }: { topics: Topic[]; subjects: Subject[] }) {
  const textareaId = useId();
  const [text, setText] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState("");
  const [topicId, setTopicId] = useState("");
  const [primaryId, setPrimaryId] = useState("");
  const [state, action, pending] = useActionState(saveMaterialBatch, {});
  function review() {
    const urls = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    if (urls.length < 1 || urls.length > 20 || urls.some((url) => !materialUrlSchema.safeParse(url).success)) {
      setError("Cole de 1 a 20 links HTTP/HTTPS válidos, um por linha, sem credenciais."); return;
    }
    setError(""); setPrimaryId("");
    setRows(urls.map((url, index) => ({ id: crypto.randomUUID(), title: "", url, duration_minutes: "", sort_order: index, available: true, course_kind: "outro", teacher: "" })));
  }
  function update(id: string, field: "title" | "url" | "duration_minutes", value: string) {
    setRows((previous) => previous.map((row) => row.id === id ? { ...row, [field]: value } : row));
  }
  if (state.success) return <div className="space-y-3"><p role="status">Lote salvo com sucesso. Os materiais aparecem na lista da biblioteca.</p><a href="/biblioteca" className="inline-flex min-h-11 items-center font-semibold text-primary underline">Concluir e limpar lote</a></div>;
  if (!rows.length) return <div className="space-y-4">
    <label htmlFor={textareaId} className="block text-sm font-semibold">Links, um por linha (até 20)</label>
    <textarea id={textareaId} value={text} onChange={(event) => setText(event.target.value)} maxLength={42000} rows={5} className="w-full rounded-xl border border-border bg-card p-4 text-base" />
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    <p className="text-sm text-muted-foreground">Você revisará os links e preencherá cada título antes de salvar. Nada será adicionado automaticamente.</p>
    <Button type="button" onClick={review} variant="outline">Revisar links</Button>
  </div>;
  return <form action={action} aria-busy={pending} className="space-y-6">
    <input type="hidden" name="items" value={JSON.stringify(rows.map((row) => ({ ...row, is_primary: row.id === primaryId })))} />
    <fieldset disabled={pending} className="space-y-6">
      <SelectField label="Assunto dos materiais" name="topic_id" required value={topicId} onChange={(event) => setTopicId(event.target.value)}><option value="">Selecione</option>{topics.map((topic) => <option key={topic.id} value={topic.id}>{subjects.find((subject) => subject.id === topic.subject_id)?.name} · {topic.title}</option>)}</SelectField>
      {rows.map((row, index) => <section key={row.id} className="space-y-4 rounded-xl border border-border p-4" aria-label={`Revisão do material ${index + 1}`}>
        <Field label={`Título do material ${index + 1}`} required maxLength={240} value={row.title} onChange={(event) => update(row.id, "title", event.target.value)} />
        <Field label="Link" type="url" required maxLength={2048} value={row.url} onChange={(event) => update(row.id, "url", event.target.value)} />
        <Field label="Duração em minutos (opcional)" type="number" min={0} max={14400} step={1} value={row.duration_minutes} onChange={(event) => update(row.id, "duration_minutes", event.target.value)} />
      </section>)}
      <SelectField label="Fonte principal (opcional, substitui a anterior)" value={primaryId} onChange={(event) => setPrimaryId(event.target.value)}><option value="">Nenhuma neste lote</option>{rows.map((row, index) => <option key={row.id} value={row.id}>{row.title || `Material ${index + 1}`}</option>)}</SelectField>
    </fieldset>
    <SaveButton state={state} pending={pending} label="Salvar materiais revisados" />
    <Button type="button" variant="ghost" disabled={pending} onClick={() => setRows([])}>Voltar à lista de links</Button>
  </form>;
}
