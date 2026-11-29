import { z } from "zod";
import type { CatalogFile } from "./drive";
export const TRAIL_ORDER_STRIDE = 100000;

export const normalizeName = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const natural = new Intl.Collator("pt-BR", { numeric: true, sensitivity: "base" });
const lessonPattern = /\b(?:video\s*aula|aula|video|pdf)\s*(?:n\s*)?\d+\b/;
function courseHierarchy(path: string) {
  const parts = path.split("/");
  const lesson = parts.findIndex((part, index) => index > 0 && lessonPattern.test(normalizeName(part)));
  return { parts, end: lesson < 0 ? parts.length : lesson };
}
const subjects: [string, RegExp][] = [
  ["Direito Previdenciário", /\b(previdenciari[oa]|seguridade social|seguranca social)\b/],
  ["Português", /\b(portugues|lingua portuguesa)\b/],
  ["Raciocínio Lógico-Matemático", /\b(raciocinio logico|rlm|matematica|raciocinio logico matematico)\b/],
  ["Informática", /\b(informatica|tecnologia da informacao)\b/],
  ["Direito Constitucional", /\b(constitucional)\b/], ["Direito Administrativo", /\b(administrativo)\b/],
  ["Ética", /\b(etica)\b/], ["Direitos Humanos", /\b(direitos humanos)\b/],
  ["Legislação Especial", /\b(legislacao especial)\b/], ["Conhecimentos Específicos", /\b(conhecimentos especificos)\b/],
];
function identifySubject(text: string): string | null {
  let matches = subjects.filter(([, pattern]) => pattern.test(normalizeName(text)));
  if (matches.length > 1) matches = matches.filter(([name]) => name !== "Conhecimentos Específicos");
  return matches.length === 1 ? matches[0]![0] : null;
}
function taskSubject(text: string) {
  const lines = text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  const heading = lines.find((line) => !/^t\s*a\s*r\s*e\s*f\s*a\b/i.test(line));
  return (heading ? identifySubject(heading) : null) ?? identifySubject(text);
}
export type CourseKind = "regular" | "base" | "revisao" | "simulado" | "mentoria" | "trilha" | "outro";
function courseKind(path: string): CourseKind {
  const { parts, end } = courseHierarchy(path);
  for (const segment of parts.slice(1, end).reverse()) {
    const s = normalizeName(segment);
    if (/\btrilha\b/.test(s)) return "trilha";
    if (/\bsimulado/.test(s)) return "simulado";
    if (/\bmentoria/.test(s)) return "mentoria";
    if (/\b(passo estrategico|hora da verdade|revisao|reta final|ultima jornada|resumos para concursos)\b/.test(s)) return "revisao";
    if (/\b(monitoria|temas do momento)\b/.test(s)) return "outro";
    if (/\btop\s*\d+\s*assuntos\b|\bresolvendo\b.*\bprovas\b/.test(s)) return "outro";
    if (/\b(comecando do zero|basico|introdutorio)\b/.test(s)) return "base";
    if (/\b(regular|completo|extensivo)\b/.test(s)) return "regular";
  }
  return "regular"; // Inference from the identified course folder, never an official label.
}
export const isTrailDocument = (file: CatalogFile) => {
  const { parts, end } = courseHierarchy(file.folder_path);
  const dedicated = parts.slice(1, end).some((part) => /\btrilhas?\b/.test(normalizeName(part)));
  return (dedicated || /^trilha\s*(?:estrategica\s*)?\d+\b/.test(normalizeName(file.title))) && ["application/pdf", "text/plain", "application/vnd.google-apps.document"].includes(file.mime_type);
};
export function trailFamily(file: CatalogFile) {
  const { parts, end } = courseHierarchy(file.folder_path);
  const dedicated = parts.findIndex((part, index) => index > 0 && index < end && /\btrilhas?\b/.test(normalizeName(part)) && !/\btrilha\s*\d+\b/.test(normalizeName(part)));
  if (dedicated > 0) return parts.slice(0, dedicated + 1).join("/");
  const numbered = parts.findIndex((part, index) => index > 0 && /\btrilha\s*\d+\b/.test(normalizeName(part)));
  return parts.slice(0, numbered > 0 ? numbered : parts.length).join("/");
}
export function trailDocumentLabel(file: CatalogFile) {
  const family = trailFamily(file);
  const relative = file.folder_path.startsWith(`${family}/`) ? file.folder_path.slice(family.length + 1).replace(/\/(?:pdfs?|videos?)$/i, "") : "";
  if (/\btrilha\s*\d+\b|\b(como utilizar|comece por aqui|instrucoes|orientacoes)\b/.test(normalizeName(relative))) return relative;
  const parts = file.folder_path.split("/");
  return parts.find((part) => /\btrilha\s*\d+\b/.test(normalizeName(part)))
    ?? parts.find((part) => /\b(como utilizar|comece por aqui|instrucoes|orientacoes)\b/.test(normalizeName(part)))
    ?? file.title;
}
const isGuide = (file: CatalogFile) => /\b(instrucoes|orientacoes|leia|apresentacao|como utilizar|comece por aqui)\b/.test(normalizeName(`${file.folder_path} ${file.title}`));
const isVideo = (file: CatalogFile) => file.mime_type.startsWith("video/");
const isStudyFile = (file: CatalogFile) => isVideo(file) || file.mime_type === "application/pdf" || file.mime_type === "application/vnd.google-apps.document" || file.mime_type === "text/plain";
export function lessonNumber(file: CatalogFile): number | null {
  const parts = [...file.folder_path.split("/").slice(1), file.title];
  // A named aula folder is stronger evidence than a video part numbered inside it.
  for (const part of parts) {
    const match = normalizeName(part).match(/\b(?:video\s*aula|aula)\s*(?:n\s*)?(\d{1,4})\b/);
    if (match) return Number(match[1]);
  }
  return null;
}
export type Course = { key: string; path: string; subject: string; kind: CourseKind; files: CatalogFile[] };
export function classifyCatalog(files: CatalogFile[]) {
  const map = new Map<string, Course>();
  const unclassified: CatalogFile[] = [], trailDocuments: CatalogFile[] = [];
  for (const file of files) {
    if (isTrailDocument(file)) { trailDocuments.push(file); continue; }
    if (!isStudyFile(file)) continue;
    const { parts, end: lessonBoundary } = courseHierarchy(file.folder_path);
    let subject: string | null = null, subjectIndex = -1;
    for (let index = lessonBoundary - 1; index > 0; index--) {
      const found = identifySubject(parts[index]!);
      if (found) { subject = found; subjectIndex = index; break; }
    }
    subject ??= identifySubject(parts.slice(lessonBoundary).join("/")) ?? identifySubject(file.title);
    if (!subject) { unclassified.push(file); continue; }
    let end = subjectIndex < 0 ? lessonBoundary : subjectIndex + 1;
    // Keep an explicitly named professor branch distinct; ignore Aula/PDF/Video containers.
    if (end < lessonBoundary && /^(prof|professor|professora)\b/.test(normalizeName(parts[end]!))) end++;
    const path = parts.slice(0, end).join("/");
    const kind = courseKind(file.folder_path);
    const key = `${subject}|${kind}|${path}`;
    const course = map.get(key) ?? { key, path, subject, kind, files: [] };
    course.files.push(file); map.set(key, course);
  }
  const courses = [...map.values()].sort((a, b) => natural.compare(a.subject, b.subject) || natural.compare(a.path, b.path));
  for (const course of courses) course.files.sort((a, b) => natural.compare(a.folder_path, b.folder_path) || natural.compare(a.title, b.title) || a.drive_file_id.localeCompare(b.drive_file_id));
  trailDocuments.sort((a, b) => natural.compare(a.folder_path, b.folder_path) || natural.compare(a.title, b.title));
  return { courses, unclassified, trailDocuments };
}

export const trailTaskSchema = z.object({ number: z.number().int().nonnegative(), subject: z.string().nullable(), kind: z.enum(["theory", "questions", "review", "unknown"]), lessons: z.array(z.number().int().min(0).max(9999)).max(50), instruction: z.string().min(1).max(3000) });
export type TrailTask = z.infer<typeof trailTaskSchema>;
export type TrailDocument = CatalogFile & { steps: TrailTask[]; error: string | null; analyzedAt?: string };
export function parseTrail(text: string): { steps: TrailTask[]; warnings: string[] } {
  const clean = text.replace(/\r\n?/g, "\n").replace(/\u0000/g, "").slice(0, 500000);
  const markers = [...clean.matchAll(/^[ \t]*T[ \t]*A[ \t]*R[ \t]*E[ \t]*F[ \t]*A\s*(?:N[º°o.]?\s*)?[:#-]?\s*(\d{1,4})\b/gim)];
  const steps: TrailTask[] = [];
  for (let index = 0; index < Math.min(200, markers.length); index++) {
    const marker = markers[index]!;
    const body = clean.slice(marker.index!, markers[index + 1]?.index ?? clean.length).trim();
    const summary = body.split(/\bLink\s*:/i)[0]!.slice(0, 1200);
    const normalized = normalizeName(summary);
    const subject = taskSubject(summary);
    const lessons = new Set<number>();
    const references = summary.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
    let unsupportedRange = false;
    for (const match of references.matchAll(/\baulas?\s*(?:n[º°o.]?\s*)?(\d{1,4}(?:(?:\s*(?:,|e|a|ate|[-–])\s*)\d{1,4})*)/g)) {
      const firstToken = match[1]!.match(/^\d+/)![0];
      const first = Number(firstToken); lessons.add(first); let previous = first;
      for (const continuation of match[1]!.slice(firstToken.length).matchAll(/(,|e|ate|a|[-–])\s*(\d{1,4})/g)) {
        const last = Number(continuation[2]);
        if (["a", "ate", "-", "–"].includes(continuation[1]!)) {
          if (last < previous || last - previous >= 50) unsupportedRange = true;
          else for (let n = previous; n <= last; n++) lessons.add(n);
        } else lessons.add(last);
        previous = last;
      }
    }
    const kind = /\b(revisao|revisar|releitura)\b/.test(normalized) ? "review" : /\b(questoes|exercicios|resolucao|resolver)\b/.test(normalized) && !/\b(estudo|leitura|assistir|videoaula)\b/.test(normalized) ? "questions" : /\b(estudo|leitura|assistir|videoaula|teoria)\b/.test(normalized) ? "theory" : "unknown";
    steps.push({ number: Number(marker[1]), subject, kind: unsupportedRange || lessons.size > 50 ? "unknown" : kind, lessons: [...lessons].slice(0, 50), instruction: body.slice(0, 3000) });
  }
  const duplicate = new Set(steps.map((step) => step.number)).size !== steps.length;
  return { steps, warnings: !steps.length ? [clean.trim() ? "Nenhuma tarefa numerada foi identificada. A trilha precisa de conferência." : "O documento não possui texto extraível. OCR não está disponível."] : markers.length > 200 ? ["Limite de 200 tarefas atingido; documento parcial."] : duplicate ? ["Números de tarefa repetidos: confira o documento antes de seguir a sequência."] : [] };
}
export type OrganizationChoices = { courses?: Record<string, string>; trailFolder?: string | null; mode?: "course" | "trail"; taskFiles?: Record<string, string[]>; taskKinds?: Record<string, "theory" | "questions"> };
export type OrganizedTopic = { key: string; subject: string; title: string; sortOrder: number; kind: "theory" | "questions"; files: { file: CatalogFile; primary: boolean }[]; courseKind: CourseKind; trail: { order: number; instruction: string; title: string; url: string; task: number } | null };
export function organizeCatalog(files: CatalogFile[], documents: TrailDocument[], choices: OrganizationChoices) {
  const catalog = classifyCatalog(files);
  const selected: Course[] = [], choicesRequired: string[] = [];
  for (const subject of new Set(catalog.courses.map((c) => c.subject))) {
    const courses = catalog.courses.filter((c) => c.subject === subject && ["regular", "base"].includes(c.kind));
    const explicit = courses.find((c) => c.key === choices.courses?.[subject]);
    const preferred = courses.filter((c) => c.kind === (courses.some((c) => c.kind === "regular") ? "regular" : "base"));
    if (explicit) selected.push(explicit);
    else if (preferred.length === 1) selected.push(preferred[0]!);
    else if (preferred.length > 1) choicesRequired.push(subject);
  }
  const topics: OrganizedTopic[] = [];
  function append(course: Course, matching: CatalogFile[], prefix: string, trail: OrganizedTopic["trail"], kind: "theory" | "questions") {
    const groups = new Map<string, CatalogFile[]>();
    for (const file of matching) { const lesson = lessonNumber(file); const key = lesson === null ? file.drive_file_id : `lesson:${lesson}`; groups.set(key, [...(groups.get(key) ?? []), file]); }
    const lessonGroups = [...groups.values()].sort((a, b) => (lessonNumber(a[0]!) ?? 0) - (lessonNumber(b[0]!) ?? 0));
    const explicitVideo = trail && /\b(assistir|videoaulas?)\b/.test(normalizeName(trail.instruction.split(/\bLink\s*:/i)[0]!));
    const primaries = kind === "questions" ? matching.slice(0, 1) : lessonGroups.flatMap((group) => {
      const videos = group.filter(isVideo), documents = group.filter((f) => !isVideo(f));
      if (trail && !explicitVideo && documents.length) return documents.slice(0, 1);
      return videos.length ? videos : group;
    });
    for (const [part, primary] of primaries.entries()) {
      const firstOfLesson = !primaries.slice(0, part).some((f) => lessonNumber(f) === lessonNumber(primary));
      const alternatives = kind === "questions" ? matching.slice(1) : firstOfLesson ? matching.filter((f) => f !== primary && (trail && !isVideo(primary) || !isVideo(f)) && lessonNumber(f) === lessonNumber(primary)) : [];
      topics.push({ key: `${prefix}:${primary.drive_file_id}`, subject: course.subject, title: `${trail ? `Tarefa ${trail.task} · ` : ""}${primary.title.replace(/\.[^.]+$/, "")}`.slice(0, 240), sortOrder: topics.length, kind, files: [{ file: primary, primary: true }, ...alternatives.map((file) => ({ file, primary: false }))], courseKind: course.kind, trail: trail ? { ...trail, order: trail.order * TRAIL_ORDER_STRIDE + part } : null });
    }
  }
  const folders = [...new Set([...catalog.trailDocuments, ...documents].map(trailFamily))];
  const defaultFolder = folders.length === 1 ? folders[0] : folders.filter((path) => /regular/.test(normalizeName(path))).length === 1 ? folders.find((path) => /regular/.test(normalizeName(path))) : null;
  const trailFolder = choices.trailFolder ?? defaultFolder ?? null;
  const docs = documents.filter((d) => trailFamily(d) === trailFolder).map((d) => ({ ...d, steps: d.steps.map((task) => ({ ...task, subject: task.subject ?? taskSubject(task.instruction.split(/\bLink\s*:/i)[0]!) })) })).sort((a, b) => natural.compare(a.folder_path, b.folder_path) || natural.compare(a.title, b.title));
  const mode = choices.mode ?? "trail";
  const unresolvedTasks: { key: string; order: number; task: TrailTask; document: TrailDocument }[] = [];
  let order = 0;
  if (mode === "trail") {
    for (const doc of docs) {
      // An unreadable/empty document is a barrier, not proof that there were no tasks.
      if (!doc.steps.length && isGuide(doc) && doc.error === "no_tasks") continue;
      if ((doc.error && doc.error !== "partial") || !doc.steps.length) { unresolvedTasks.push({ key: doc.drive_file_id, order: order++, task: { number: 0, subject: null, kind: "unknown", lessons: [], instruction: doc.error ?? "Nenhuma tarefa identificada neste documento." }, document: doc }); continue; }
      const firstAmbiguous = doc.steps.findIndex((s, i) => doc.steps.some((other, j) => j !== i && other.number === s.number));
      const reliable = firstAmbiguous < 0 ? doc.steps : doc.steps.slice(0, firstAmbiguous);
      for (const task of reliable) {
        const key = `${doc.drive_file_id}:${task.number}`;
        const override = choices.taskFiles?.[key];
        const overrideCourses = override?.length ? selected.filter((c) => override.every((id) => c.files.some((f) => f.drive_file_id === id))) : [];
        const course = override ? overrideCourses.length === 1 ? overrideCourses[0] : undefined : selected.find((c) => c.subject === task.subject);
        const matching = course?.files.filter((f) => override ? override.includes(f.drive_file_id) : task.lessons.includes(lessonNumber(f) ?? -1)) ?? [];
        const missingLesson = !override && task.lessons.some((lesson) => !matching.some((f) => lessonNumber(f) === lesson));
        const kind = choices.taskKinds?.[key] ?? task.kind;
        if (!course || !matching.length || missingLesson || kind === "unknown") unresolvedTasks.push({ key, order, task, document: doc });
        else append(course, matching, `trail:${doc.drive_file_id}:${task.number}`, { order, instruction: task.instruction, title: trailDocumentLabel(doc), url: doc.url, task: task.number }, kind === "theory" ? "theory" : "questions");
        order++;
      }
      if (doc.error === "partial" || firstAmbiguous >= 0) unresolvedTasks.push({ key: `${doc.drive_file_id}:partial`, order: order++, task: { number: 0, subject: null, kind: "unknown", lessons: [], instruction: "O documento tem tarefas além do trecho interpretado ou numeração ambígua. Confira a continuação antes de avançar." }, document: doc });
    }
  } else for (const course of selected) {
    const groups = new Map<string, CatalogFile[]>();
    for (const f of course.files) { const lesson = lessonNumber(f); const key = lesson === null ? f.drive_file_id : `aula:${lesson}`; groups.set(key, [...(groups.get(key) ?? []), f]); }
    for (const [key, matching] of groups) append(course, matching, `course:${course.key}:${key}`, null, "theory");
  }
  const pendingDocuments = catalog.trailDocuments.filter((d) => trailFamily(d) === trailFolder && !documents.some((done) => done.drive_file_id === d.drive_file_id && done.modified_at === d.modified_at));
  return { ...catalog, topics, selected, choicesRequired, trailFolder, folders, mode, pendingDocuments, unresolvedTasks, barrier: unresolvedTasks.length ? Math.min(...unresolvedTasks.map((t) => t.order)) : null };
}

export const autoSourceSchema = z.object({ type: z.literal("drive_auto"), rootId: z.string(), active: z.boolean(), kind: z.enum(["theory", "questions"]), trailOrder: z.number().nullable(), barrier: z.number().nullable(), instruction: z.string().nullable(), sourceTitle: z.string().nullable(), sourceUrl: z.string().nullable(), preparationId: z.uuid().optional(), basisWarning: z.string().nullable().optional(), activityFileIds: z.array(z.string()).max(500).optional() });
export function parseAutoSource(value?: string | null) {
  try { const parsed = autoSourceSchema.safeParse(JSON.parse(value ?? "")); return parsed.success ? parsed.data : null; } catch { return null; }
}
