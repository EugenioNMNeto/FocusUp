import { z } from "zod";
import { classifyCatalog, lessonNumber, normalizeName } from "./drive-organization.ts";

export const CLASSIFIER_VERSION = "focusup-classifier-4";
export const categories = ["theory_video", "theory_pdf", "highlighted_pdf", "questions", "review", "summary", "mindmap", "mock", "mentoring", "trail", "guide", "unknown"] as const;
export const inputSchema = z.object({ fileId: z.string().regex(/^[\w-]{5,200}$/), title: z.string().min(1).max(1024), path: z.string().max(4096), mimeType: z.string().max(160), modifiedAt: z.string().nullable(), text: z.string().max(6000) }).strict();
export type ClassificationInput = z.infer<typeof inputSchema>;
const label = z.string().trim().min(1).max(240).nullable();
export const classificationSchema = z.object({
  fileId: z.string().min(5).max(200), subject: label, topic: label, teacher: label, course: z.string().trim().min(1).max(4096).nullable(),
  lesson: z.number().int().min(0).max(9999).nullable(), category: z.enum(categories), level: z.enum(["introductory", "regular", "advanced", "unknown"]), confidence: z.enum(["high", "medium", "low"]),
  evidence: z.array(z.object({ field: z.enum(["subject", "topic", "teacher", "course", "lesson", "category", "level"]), quote: z.string().trim().min(1).max(240) }).strict()).max(14),
}).strict();
export type Classification = z.infer<typeof classificationSchema>;
export function sourceText(input: ClassificationInput) { return `${input.path}\n${input.title}\n${input.mimeType}\n${input.text}`; }
export function validateClassification(raw: unknown, source: ClassificationInput): Classification {
  const input = inputSchema.parse(source), value = classificationSchema.parse(raw), text = normalizeName(sourceText(input));
  if (value.fileId !== input.fileId) throw new Error("classification_id");
  const literalSource = sourceText(input).normalize("NFC").replace(/\s+/g, " ");
  for (const evidence of value.evidence) if (normalizeName(evidence.quote).length < 2 || !literalSource.includes(evidence.quote.normalize("NFC").replace(/\s+/g, " "))) throw new Error("classification_evidence");
  for (const field of ["subject", "topic", "teacher", "course", "lesson", "category", "level"] as const) {
    const result = value[field];
    if (result === null || result === "unknown") continue;
    if (!value.evidence.some((e) => e.field === field)) throw new Error("classification_missing_evidence");
    // Names must occur in the supplied source, not come from the model's knowledge.
    if (["topic", "teacher", "course"].includes(field) && (normalizeName(String(result)).length < 2 || !text.includes(normalizeName(String(result))))) throw new Error("classification_invented_label");
    if (field === "subject") {
      const observed = classifyCatalog([{ drive_file_id: input.fileId, title: input.title, folder_path: input.path, mime_type: input.mimeType, url: "https://drive.google.com/", duration_seconds: null, modified_at: input.modifiedAt }]).courses.map((c) => c.subject);
      if (!observed.includes(String(result)) && !text.includes(normalizeName(String(result)))) throw new Error("classification_invented_subject");
    }
    if (field === "lesson" && !new RegExp(`\\b(?:aula|videoaula)\\s*0*${result}\\b`).test(text)) throw new Error("classification_invented_lesson");
  }
  if (input.mimeType.startsWith("video/") && ["theory_pdf", "highlighted_pdf"].includes(value.category)) throw new Error("classification_format");
  if (value.category === "theory_video" && !input.mimeType.startsWith("video/")) throw new Error("classification_format");
  return value;
}

export function ruleClassification(source: ClassificationInput): Classification | null {
  const input = inputSchema.parse(source), normalized = normalizeName(`${input.path} ${input.title}`);
  const file = { drive_file_id: input.fileId, title: input.title, folder_path: input.path, mime_type: input.mimeType, url: "https://drive.google.com/", duration_seconds: null, modified_at: input.modifiedAt };
  const catalog = classifyCatalog([file]), course = catalog.courses[0];
  let category: Classification["category"] = "unknown";
  let quote = input.title;
  const explicit: [Classification["category"], RegExp][] = [["highlighted_pdf", /\bgrifada?s?\b/], ["mindmap", /\bmapas? menta(?:is|l)\b/], ["summary", /\bresumos?\b/], ["mock", /\bsimulados?\b/], ["mentoring", /\bmentorias?\b/], ["questions", /\bquestoes comentadas\b/], ["review", /\brevisao\b/]];
  const match = explicit.find(([, regex]) => regex.test(normalized));
  if (catalog.trailDocuments.length) { category = "trail"; quote = input.path.slice(-240); }
  else if (match) { category = match[0]; quote = input.path.slice(-240); if (match[1].test(normalizeName(input.title))) quote = input.title; }
  else if (course && input.mimeType.startsWith("video/")) category = "theory_video";
  else if (course && input.mimeType === "application/pdf") category = "theory_pdf";
  if (category === "unknown") return null;
  const lesson = lessonNumber(file), evidence: Classification["evidence"] = [{ field: "category", quote: quote.slice(0, 240) }];
  const subject = course?.subject ?? null;
  if (subject) {
    const part = input.path.split("/").find((p) => normalizeName(p).includes(normalizeName(subject))) ?? input.title;
    evidence.push({ field: "subject", quote: part.slice(0, 240) });
  }
  const coursePath = course?.path ?? null;
  if (coursePath) evidence.push({ field: "course", quote: coursePath.slice(-240) });
  if (lesson !== null) {
    const found = sourceText(input).match(/(?:video\s*aula|aula)\s*(?:n\s*)?\d{1,4}/i)?.[0];
    if (found) evidence.push({ field: "lesson", quote: found });
  }
  const lessonFolder = input.path.split("/").find((part) => /\b(?:video\s*aula|aula)\s*\d{1,4}\s*[-–:]/i.test(part));
  const topic = lessonFolder?.match(/\b(?:video\s*aula|aula)\s*\d{1,4}\s*[-–:]\s*(.+)/i)?.[1]?.trim().slice(0, 240) || null;
  const teacher = course?.path.match(/\bProf(?:essor(?:a|es)?|essora(?:s)?|a|s|ª|º)?\.?\s+([^/()]+?)(?=\s+[-–]\s+|[()/]|$)/i)?.[1]?.trim().slice(0, 160) || null;
  if (topic) evidence.push({ field: "topic", quote: topic });
  if (teacher) evidence.push({ field: "teacher", quote: teacher });
  return validateClassification({ fileId: input.fileId, subject, course: coursePath, topic, teacher, lesson, category, level: "unknown", confidence: "medium", evidence }, input);
}

export function groupClassifications(values: Classification[]) {
  const groups = new Map<string, { subject: string | null; topic: string | null; course: string | null; relation: "same_topic_candidate"; files: Classification[] }>();
  for (const value of values) {
    const key = value.topic && value.subject ? JSON.stringify([normalizeName(value.subject), normalizeName(value.topic), value.course, value.teacher]) : value.fileId;
    const group = groups.get(key) ?? { subject: value.subject, topic: value.topic, course: value.course, relation: "same_topic_candidate" as const, files: [] };
    group.files.push(value); groups.set(key, group);
  }
  return [...groups.values()];
}
