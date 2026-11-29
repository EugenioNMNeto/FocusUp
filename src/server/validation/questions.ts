import { z } from "zod";
const count = z.preprocess((v) => v === "" || v === null ? undefined : v, z.coerce.number().int().min(0).max(10000));
export const questionResultsSchema = z.object({ session_id: z.uuid(), request_id: z.uuid(), correct: count, wrong: count }).refine((v) => v.correct + v.wrong > 0);
