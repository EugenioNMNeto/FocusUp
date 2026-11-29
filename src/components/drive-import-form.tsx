"use client";
import { useActionState, useState } from "react";
import Link from "next/link";
import { importDriveMaterials } from "@/app/(app)/drive/actions";
import type { CatalogEntry } from "@/server/drive/service";
import type { Subject, Topic, Material, MaterialLink } from "@/server/study-data";
import { Field, SelectField, Toggle, SaveButton } from "./setup-fields";
import { Button } from "./ui/button";

type ReviewRow = { file: CatalogEntry; title: string; topicTitle: string; newTopicId: string; topicId: string; duration: string; order: string; primary: boolean };
export function DriveImportForm({ entries, subjects, topics, materials, links, newSubjectId }: { entries: CatalogEntry[]; subjects: Subject[]; topics: Topic[]; materials: Material[]; links: MaterialLink[]; newSubjectId: string }) {
  const [state, action, pending] = useActionState(importDriveMaterials, {});
  const [selected, setSelected] = useState<string[]>([]);
  const [rows, setRows] = useState<ReviewRow[]>([]);
  const [subjectId, setSubjectId] = useState(subjects.find((subject) => subject.active)?.id ?? "new");
  const [subjectName, setSubjectName] = useState("");
  const [createdSubjectId] = useState(newSubjectId);
  const [kind, setKind] = useState("outro");
  const [teacher, setTeacher] = useState("");
  function review() {
    setRows(entries.filter((file) => selected.includes(file.drive_file_id)).map((file, index) => {
      const material = materials.find((item) => item.drive_file_id === file.drive_file_id);
      const link = material ? links.find((item) => item.material_id === material.id) : undefined;
      const topic = topics.find((item) => item.id === link?.topic_id && item.subject_id === subjectId);
      return { file, title: material?.title ?? file.title.slice(0, 240), topicTitle: file.title.slice(0, 240), newTopicId: crypto.randomUUID(), topicId: topic?.id ?? "new",
        duration: String(material?.duration_seconds ?? file.duration_seconds ?? ""), order: String(link?.sort_order ?? index), primary: topic ? link?.is_primary ?? false : true };
    }));
  }
  function update(fileId: string, update: Partial<Omit<ReviewRow, "file">>) {
    setRows((previous) => previous.map((row) => row.file.drive_file_id === fileId ? { ...row, ...update } : row));
  }
  if (state.success) return <section className="mt-6 space-y-4 rounded-2xl border border-primary/20 bg-card p-6"><h3 className="text-xl font-semibold">Materiais importados</h3><p role="status" className="text-muted-foreground">{state.success}</p><div className="flex flex-wrap gap-3"><Button asChild><Link href="/dashboard">Ver meu plano de estudo</Link></Button><Button asChild variant="outline"><a href="/drive">Importar outro lote</a></Button></div></section>;
  if (!rows.length) return <div className="space-y-4">
    <p className="text-sm leading-relaxed text-muted-foreground">Selecione até 20 arquivos desta página. Você confirmará a disciplina e o assunto de cada arquivo antes de importar. Nomes de arquivos não são uma classificação pedagógica validada.</p>
    {!entries.length && <p role="status" className="rounded-xl bg-muted p-5">Ainda não há arquivos nesta página. Confirme a pasta e conclua a catalogação, ou ajuste a busca. Pastas e atalhos não são materiais importáveis.</p>}
    <ul className="divide-y divide-border">{entries.map((file) => <li key={file.drive_file_id} className="py-4">
      <label className="flex min-h-11 cursor-pointer items-start gap-3"><input className="mt-1 size-5 shrink-0 accent-primary" type="checkbox" checked={selected.includes(file.drive_file_id)} disabled={!file.available || (selected.length >= 20 && !selected.includes(file.drive_file_id))} onChange={(event) => setSelected((previous) => event.target.checked ? [...previous, file.drive_file_id] : previous.filter((id) => id !== file.drive_file_id))} />
        <span className="min-w-0"><span className="block break-words font-medium">{file.title}</span><span className="mt-1 block break-words text-sm text-muted-foreground">{file.folder_path} · {file.mime_type} · {file.duration_seconds === null ? "Duração não informada" : `${file.duration_seconds} segundos`}</span><span className="mt-1 block text-sm text-muted-foreground">{!file.available ? "Não encontrado na última catalogação completa; revise o acesso." : materials.some((item) => item.drive_file_id === file.drive_file_id) ? "Já importado; revisar atualizará o material sem apagar progresso." : "Aguardando revisão"}</span></span>
      </label>
    </li>)}</ul>
    {!!entries.length && <Button type="button" disabled={!selected.length} onClick={review}>Revisar {selected.length} arquivo(s) selecionado(s)</Button>}
  </div>;
  const items = rows.map((row) => ({ drive_file_id: row.file.drive_file_id, title: row.title, topic_id: row.topicId === "new" ? row.newTopicId : row.topicId, topic_title: row.topicId === "new" ? row.topicTitle : null,
    duration_seconds: row.duration === "" ? null : Number(row.duration), sort_order: Number(row.order), is_primary: row.primary, course_kind: kind, teacher }));
  return <form action={action} aria-busy={pending} className="space-y-6">
    <input type="hidden" name="import" value={JSON.stringify({ subject_id: subjectId === "new" ? createdSubjectId : subjectId, subject_name: subjectId === "new" ? subjectName : null, items })} />
    <fieldset disabled={pending} className="space-y-5">
      <legend className="mb-4 text-xl font-semibold">Confirme a organização dos materiais</legend>
      <SelectField label="Disciplina do lote" value={subjectId} onChange={(event) => {
        const id = event.target.value; setSubjectId(id);
        setRows((previous) => previous.map((row) => row.topicId !== "new" && !topics.some((topic) => topic.id === row.topicId && topic.subject_id === id) ? { ...row, topicId: "new", primary: true } : row));
      }}><option value="new">Criar uma disciplina com nome confirmado por mim</option>{subjects.filter((subject) => subject.active).map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</SelectField>
      {subjectId === "new" && <Field label="Nome da nova disciplina" required maxLength={160} value={subjectName} onChange={(event) => setSubjectName(event.target.value)} />}
      <div className="grid gap-4 sm:grid-cols-2"><SelectField label="Modalidade do lote" value={kind} onChange={(event) => setKind(event.target.value)}><option value="outro">Outro / ainda não classificado</option><option value="base">Base</option><option value="regular">Regular</option><option value="trilha">Trilha</option><option value="revisao">Revisão</option><option value="simulado">Simulado</option><option value="mentoria">Mentoria</option></SelectField><Field label="Professor ou fonte (opcional)" maxLength={160} value={teacher} onChange={(event) => setTeacher(event.target.value)} /></div>
      {rows.map((row) => <section key={row.file.drive_file_id} className="space-y-4 rounded-xl border border-border p-4" aria-label={`Revisar ${row.file.title}`}>
        <p className="break-words text-sm text-muted-foreground">Arquivo original: {row.file.title}</p>
        <Field label="Título do material revisado" required maxLength={240} value={row.title} onChange={(event) => update(row.file.drive_file_id, { title: event.target.value })} />
        <SelectField label="Assunto" value={row.topicId} onChange={(event) => update(row.file.drive_file_id, { topicId: event.target.value, primary: event.target.value === "new" })}><option value="new">Criar assunto com título confirmado abaixo</option>{topics.filter((topic) => topic.subject_id === subjectId).map((topic) => <option key={topic.id} value={topic.id}>{topic.title}</option>)}</SelectField>
        {row.topicId === "new" && <><Field label="Título do novo assunto (revise a sugestão do nome do arquivo)" required maxLength={240} value={row.topicTitle} onChange={(event) => update(row.file.drive_file_id, { topicTitle: event.target.value })} /><p className="text-sm text-muted-foreground">Confirme se este nome representa o assunto que você estudará. O app não leu o conteúdo do arquivo.</p></>}
        <div className="grid gap-4 sm:grid-cols-2"><Field label="Duração em segundos (opcional)" type="number" min={0} max={864000} step={1} value={row.duration} onChange={(event) => update(row.file.drive_file_id, { duration: event.target.value })} /><Field label="Ordem do material / novo assunto" type="number" required min={0} max={100000} step={1} value={row.order} onChange={(event) => update(row.file.drive_file_id, { order: event.target.value })} /></div>
        <Toggle label="Usar como fonte principal deste assunto (substitui a anterior)" checked={row.primary} onChange={(event) => update(row.file.drive_file_id, { primary: event.target.checked })} />
      </section>)}
    </fieldset>
    <SaveButton state={state} pending={pending} label="Importar materiais revisados" />
    <Button type="button" variant="ghost" disabled={pending} onClick={() => setRows([])}>Voltar à seleção de arquivos</Button>
  </form>;
}
