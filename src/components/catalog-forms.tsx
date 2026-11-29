"use client";

import { useActionState } from "react";
import { saveSubject, saveTopic, saveMaterial } from "@/app/(app)/actions";
import type { Subject, Topic, Material, MaterialLink } from "@/server/study-data";
import { courseKinds } from "@/server/validation/setup";
import { Field, SelectField, Toggle, SaveButton, useFields } from "./setup-fields";
import { parseAutoSource } from "@/domain/drive-organization";

export function SubjectForm({ newId, initial }: { newId: string; initial?: Subject }) {
  const [state, action, pending] = useActionState(saveSubject, {});
  const f = useFields({ id: initial?.id ?? newId, name: initial?.name ?? "", base_weight: initial?.base_weight ?? 1, manual_multiplier: initial?.manual_multiplier ?? 1, active: initial?.active ?? true });
  if (state.success && !initial) return <div className="space-y-3"><p role="status">Disciplina salva com sucesso. Você pode editá-la na lista abaixo.</p><a href="/ciclo" className="inline-flex min-h-11 items-center font-semibold text-primary underline">Cadastrar outra disciplina</a></div>;
  return <form action={action} aria-busy={pending} className="space-y-5">
    <input type="hidden" {...f.input("id")} />
    <fieldset disabled={pending} className="space-y-5">
      <Field label="Nome da disciplina" required maxLength={160} {...f.input("name")} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Peso base (maior que 0)" type="number" required min={0.01} max={1000} step="any" {...f.input("base_weight")} />
        <Field label="Prioridade manual (0,5 a 2)" type="number" required min={0.5} max={2} step="any" {...f.input("manual_multiplier")} />
      </div>
      <p className="text-sm text-muted-foreground">Valores definidos por você. O peso inicial 1 é neutro e não representa distribuição oficial do edital.</p>
      <Toggle label="Disciplina ativa (desativar preserva assuntos e materiais)" {...f.toggle("active")} />
    </fieldset>
    <SaveButton state={state} pending={pending} label="Salvar disciplina" />
  </form>;
}

export function TopicForm({ newId, subjects, subjectId, nextOrder = 0, initial }: { newId: string; subjects: Subject[]; subjectId?: string; nextOrder?: number; initial?: Topic }) {
  const [state, action, pending] = useActionState(saveTopic, {});
  const f = useFields({ id: initial?.id ?? newId, subject_id: initial?.subject_id ?? subjectId ?? "", title: initial?.title ?? "", sort_order: initial?.sort_order ?? nextOrder });
  if (state.success && !initial) return <div className="space-y-3"><p role="status">Assunto salvo com sucesso. Você pode editá-lo na lista.</p><a href="/ciclo" className="inline-flex min-h-11 items-center font-semibold text-primary underline">Cadastrar outro assunto</a></div>;
  return <form action={action} aria-busy={pending} className="space-y-5">
    <input type="hidden" {...f.input("id")} />
    <fieldset disabled={pending} className="space-y-4">
      <SelectField label="Disciplina" required {...f.input("subject_id")}><option value="">Selecione</option>{subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}{!subject.active ? " (inativa)" : ""}</option>)}</SelectField>
      <Field label="Título do assunto" required maxLength={240} {...f.input("title")} />
      <Field label="Ordem na disciplina" type="number" required min={0} max={100000} step={1} {...f.input("sort_order")} />
      <p className="text-sm text-muted-foreground">Use a ordem da sua trilha validada ou a sequência que você definir. O cadastro não marca o assunto como estudado.</p>
    </fieldset>
    <SaveButton state={state} pending={pending} label="Salvar assunto" />
  </form>;
}

export function MaterialForm({ newId, topics, subjects, initial, link }: { newId: string; topics: Topic[]; subjects: Subject[]; initial?: Material; link?: MaterialLink }) {
  const [state, action, pending] = useActionState(saveMaterial, {});
  const f = useFields({ id: initial?.id ?? newId, topic_id: link?.topic_id ?? "", title: initial?.title ?? "", url: initial?.url ?? "", duration_minutes: initial?.duration_seconds === null || initial?.duration_seconds === undefined ? "" : initial.duration_seconds / 60, sort_order: link?.sort_order ?? 0, is_primary: link?.is_primary ?? false, available: initial?.available ?? true, course_kind: initial?.course_kind ?? "outro", teacher: initial?.teacher ?? "" });
  const sequenced = !!parseAutoSource(topics.find((t) => t.id === f.values.topic_id)?.source_ref)?.activityFileIds?.length;
  if (state.success && !initial) return <div className="space-y-3"><p role="status">Material salvo com sucesso. Você pode editá-lo na lista abaixo.</p><a href="/biblioteca" className="inline-flex min-h-11 items-center font-semibold text-primary underline">Cadastrar outro material</a></div>;
  return <form action={action} aria-busy={pending} className="space-y-5">
    <input type="hidden" {...f.input("id")} />
    <fieldset disabled={pending} className="space-y-4">
      {link ? <input type="hidden" {...f.input("topic_id")} /> : <SelectField label="Assunto" required {...f.input("topic_id")}><option value="">Selecione o assunto</option>{topics.map((topic) => <option key={topic.id} value={topic.id}>{subjects.find((subject) => subject.id === topic.subject_id)?.name} · {topic.title}</option>)}</SelectField>}
      <Field label="Título do material" required maxLength={240} {...f.input("title")} />
      <Field label="Link da fonte (HTTP ou HTTPS)" type="url" required maxLength={2048} {...f.input("url")} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Duração (minutos, opcional)" type="number" min={0} max={14400} step={1} {...f.input("duration_minutes")} />
        <Field label="Ordem no assunto" type="number" required min={0} max={100000} step={1} {...f.input("sort_order")} />
        <SelectField label="Modalidade" {...f.input("course_kind")}>{courseKinds.map((kind) => <option key={kind} value={kind}>{({ base: "Base", regular: "Regular", trilha: "Trilha", revisao: "Revisão", simulado: "Simulado", mentoria: "Mentoria", outro: "Outro" })[kind]}</option>)}</SelectField>
        <Field label="Professor ou fonte (opcional)" maxLength={160} {...f.input("teacher")} />
      </div>
      {sequenced ? <><input type="hidden" name="is_primary" value={f.values.is_primary && f.values.available ? "on" : ""} /><p className="text-sm text-muted-foreground">Este assunto tem uma sequência automática de atividades. Você pode corrigir os dados ou adicionar uma fonte alternativa; a ordem das continuações é preservada.</p></> : <Toggle label="Fonte principal deste assunto (substitui a anterior)" disabled={f.values.available !== true} {...f.toggle("is_primary")} />}
      <Toggle label="Material disponível (desmarcar retira a indicação de fonte principal)" {...f.toggle("available")} onChange={(event) => { f.toggle("available").onChange(event); if (!event.currentTarget.checked) f.setValue("is_primary", false); }} />
      <p className="text-sm text-muted-foreground">A duração fica desconhecida se não for informada. O FocusUp salva o link e não copia nem modifica o conteúdo da fonte.</p>
    </fieldset>
    <SaveButton state={state} pending={pending} label="Salvar material" />
  </form>;
}
