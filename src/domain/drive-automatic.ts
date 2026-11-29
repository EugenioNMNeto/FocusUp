import type { CatalogFile } from "./drive";
import { classifyCatalog, lessonNumber, normalizeName, organizeCatalog, trailFamily, TRAIL_ORDER_STRIDE, type Course, type OrganizationChoices, type TrailDocument } from "./drive-organization";

function courseScore(course: Course, documents: TrailDocument[]) {
  const name = normalizeName(course.path.split("/").at(-1) ?? course.path);
  const teacher = name.match(/\bprof(?:essor|essora|a)?\s+(.+)/)?.[1]?.trim();
  const reference = teacher && teacher.length >= 3 && documents.some((d) => d.steps.some((s) => s.subject === course.subject && new RegExp(`(?:^| )${teacher}(?: |$)`).test(normalizeName(s.instruction)))) ? 1 : 0;
  const lessons = new Set(course.files.map(lessonNumber).filter((n) => n !== null)).size;
  const formats = Number(course.files.some((f) => f.mime_type.startsWith("video/"))) + Number(course.files.some((f) => f.mime_type === "application/pdf"));
  const ignored = new Set(["tarefa", "estudo", "aula", "aulas", "teoria", "inicio", "final", "inclusive", "topico", "questoes", "revisao", "direito", "constitucional", "previdenciario", "administrativo", "portugues", "informatica"]);
  let alignment = 0;
  for (const step of documents.flatMap((d) => d.steps).filter((s) => s.subject === course.subject)) {
    const terms = [...new Set(normalizeName(step.instruction.split(/\bLink\s*:/i)[0]!).split(" ").filter((t) => t.length >= 5 && !ignored.has(t)))];
    const paths = normalizeName(course.files.filter((f) => step.lessons.includes(lessonNumber(f) ?? -1)).map((f) => f.folder_path.slice(course.path.length)).join(" "));
    alignment += terms.filter((term) => paths.split(" ").includes(term)).length;
  }
  return [reference, alignment, lessons, formats, course.files.length];
}
export function preferredTrailFamily(documents: CatalogFile[]) {
  const families = [...new Set(documents.map(trailFamily))];
  const count = (family: string) => documents.filter((f) => trailFamily(f) === family && /\btrilha\s*\d/.test(normalizeName(f.folder_path + " " + f.title))).length;
  families.sort((a, b) => Number(count(b) > 0) - Number(count(a) > 0) || Number(/regular/.test(normalizeName(b))) - Number(/regular/.test(normalizeName(a))) || count(b) - count(a) || a.localeCompare(b));
  return families[0] ?? null;
}
export function automaticOrganization(files: CatalogFile[], documents: TrailDocument[]) {
  const catalog = classifyCatalog(files), courses: Record<string, string> = {};
  const decisions: { subject: string; course: string; reason: string }[] = [];
  for (const subject of new Set(catalog.courses.map((c) => c.subject))) {
    let candidates = catalog.courses.filter((c) => c.subject === subject && ["regular", "base"].includes(c.kind));
    if (candidates.some((c) => c.kind === "regular")) candidates = candidates.filter((c) => c.kind === "regular");
    candidates.sort((a, b) => { const x = courseScore(a, documents), y = courseScore(b, documents); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return y[i]! - x[i]!; return a.key.localeCompare(b.key); });
    const selected = candidates[0];
    if (selected) { courses[subject] = selected.key; decisions.push({ subject, course: selected.path, reason: courseScore(selected, documents)[0] ? "Professor citado nas instruções da trilha." : courseScore(selected, documents)[1] ? "Correspondência nominal entre o resumo da tarefa e o assunto da aula; alternativas preservadas." : "Curso principal por cobertura de aulas e formatos; alternativas preservadas." }); }
  }
  const families = [...new Set(catalog.trailDocuments.map(trailFamily))];
  let choices: OrganizationChoices = { courses, trailFolder: preferredTrailFamily(catalog.trailDocuments), mode: families.length ? "trail" : "course" };
  let proposal = organizeCatalog(files, documents, choices), warning: string | null = null;
  const verifiedStart = proposal.barrier !== null && proposal.topics.some((t) => t.trail && t.trail.order < proposal.barrier! * TRAIL_ORDER_STRIDE);
  if (verifiedStart) warning = "A trilha foi associada parcialmente. O roteiro utiliza apenas as tarefas vinculadas antes da primeira pendência; a sequência posterior precisa de conferência.";
  if (!families.length || (proposal.mode === "trail" && !proposal.pendingDocuments.length && (proposal.unresolvedTasks.length > 0 || !proposal.topics.length))) {
    warning = families.length ? "As instruções da trilha não puderam ser associadas integralmente. Este roteiro usa a ordem identificada nos cursos, sem afirmar que reproduz a trilha original." : "Nenhuma trilha interpretável foi localizada. Roteiro organizado pela sequência identificada nos cursos.";
    choices = { ...choices, mode: "course" }; proposal = organizeCatalog(files, documents, choices);
  }
  return { choices, proposal, decisions, warning };
}
export const defaultStudyWeek = (existingDays: number): number[] | null => existingDays === 0 ? [0, 60, 60, 60, 60, 60, 0] : null;
