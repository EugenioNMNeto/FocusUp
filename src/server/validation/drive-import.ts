import { z } from "zod";
import { driveIdSchema } from "@/domain/drive";
import { courseKinds } from "./setup";
export const driveImportSchema = z.object({
  subject_id: z.uuid(), subject_name: z.string().trim().max(160).nullable(),
  items: z.array(z.object({
    drive_file_id: driveIdSchema, title: z.string().trim().min(1).max(240), topic_id: z.uuid(), topic_title: z.string().trim().min(1).max(240).nullable(),
    sort_order: z.number().int().min(0).max(100000), duration_seconds: z.number().int().min(0).max(864000).nullable(),
    is_primary: z.boolean(), course_kind: z.enum(courseKinds), teacher: z.string().trim().max(160),
  })).min(1).max(20),
}).refine((value) => new Set(value.items.map((item) => item.drive_file_id)).size === value.items.length, "Há arquivos repetidos.")
  .refine((value) => new Set(value.items.filter((item) => item.is_primary).map((item) => item.topic_id)).size === value.items.filter((item) => item.is_primary).length, "Escolha no máximo uma fonte principal por assunto.");
