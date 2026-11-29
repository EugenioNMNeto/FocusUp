import { z } from "zod";

const number = (schema: z.ZodNumber) => z.preprocess((value) => typeof value === "string" && value.trim() !== "" ? Number(value) : value, schema);
const minutes = number(z.number().int().min(0).max(1440));
const order = number(z.number().int().min(0).max(100000));
const optionalDuration = z.preprocess((value) => value === "" || value === undefined ? null : value, number(z.number().int().min(0).max(14400)).nullable());
const timezone = z.string().trim().min(1).max(100).refine((value) => {
  if (!/^[A-Za-z][A-Za-z0-9_+./-]*$/.test(value)) return false;
  try { new Intl.DateTimeFormat("en", { timeZone: value }); return true; } catch { return false; }
}, "Informe um fuso válido, como America/Sao_Paulo.");

export const materialUrlSchema = z.string().trim().max(2048).refine((value) => {
  if (/\s/.test(value)) return false;
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password;
  } catch { return false; }
}, "Use um link HTTP ou HTTPS válido, sem credenciais.");

export const preferencesSchema = z.object({
  display_name: z.string().trim().max(80), timezone,
  focus_min: number(z.number().int().min(5).max(180)),
  break_min: number(z.number().int().min(0).max(60)),
  weekly: z.array(minutes).length(7),
  today_date: z.iso.date(),
  today_mode: z.enum(["weekly", "custom"]),
  today_minutes: z.preprocess((value) => value === "" || value === undefined ? null : value, minutes.nullable()),
}).refine((value) => value.today_mode !== "custom" || value.today_minutes !== null, "Informe os minutos de hoje.");

export const subjectSchema = z.object({
  id: z.uuid(), name: z.string().trim().min(1).max(160),
  base_weight: number(z.number().positive().max(1000)),
  manual_multiplier: number(z.number().min(0.5).max(2)), active: z.boolean(),
});
export const topicSchema = z.object({
  id: z.uuid(), subject_id: z.uuid(), title: z.string().trim().min(1).max(240), sort_order: order,
});
export const courseKinds = ["base", "regular", "trilha", "revisao", "simulado", "mentoria", "outro"] as const;
export const materialSchema = z.object({
  id: z.uuid(), topic_id: z.uuid(), title: z.string().trim().min(1).max(240), url: materialUrlSchema,
  duration_minutes: optionalDuration, sort_order: order, is_primary: z.boolean(), available: z.boolean(),
  course_kind: z.enum(courseKinds), teacher: z.string().trim().max(160),
});
export const batchSchema = z.object({
  topic_id: z.uuid(), items: z.array(materialSchema.omit({ topic_id: true })).min(1).max(20),
}).refine((value) => value.items.filter((item) => item.is_primary).length <= 1, "Escolha no máximo uma fonte principal.")
  .refine((value) => new Set(value.items.map((item) => item.id)).size === value.items.length, "Há materiais repetidos no envio.");
