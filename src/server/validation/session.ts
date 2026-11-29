import { z } from "zod";
export const startSessionSchema = z.object({
  session_id: z.uuid(), request_id: z.uuid(), topic_id: z.uuid(), material_id: z.uuid(),
  kind: z.enum(["theory", "questions"]),
  minutes: z.coerce.number().finite().min(1).max(180),
}).refine((value) => value.kind !== "questions" || value.minutes >= 5, "Questões precisam de pelo menos 5 minutos.");
export const transitionSchema = z.object({
  session_id: z.uuid(), request_id: z.uuid(), command: z.enum(["pause", "resume", "finish", "extend"]),
  version: z.number().int().positive(),
  position_seconds: z.number().int().min(0).max(864000).nullable().optional(),
  material_completed: z.boolean().optional(), topic_studied: z.boolean().optional(),
  extra_seconds: z.number().int().min(60).max(10800).optional(), allow_overtime: z.boolean().optional(),
}).strict().refine((value) => value.command !== "extend" || value.extra_seconds !== undefined, "Informe a extensão.");
export type SessionCommand = z.infer<typeof transitionSchema>;
