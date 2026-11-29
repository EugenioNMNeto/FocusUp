import "server-only";
import { cache } from "react";
import { requireUser } from "./auth";
import { createClient } from "./supabase/server";
import type { Session } from "@/domain/timer";

export type StudyRuntime = {
  server_now: string; local_date: string; available_seconds: number; consumed_seconds: number;
  session: Session | null; cursor_topic_id: string | null; history: Session[];
  progress: { material_id: string; position_seconds: number; completed_at: string | null }[];
  snapshots: { subject_id: string; weight: number }[];
  prerequisites: { topic_id: string; prerequisite_id: string }[];
};
export const getStudyRuntime = cache(async (): Promise<StudyRuntime | null> => {
  await requireUser();
  try {
    const client = await createClient();
    const { data, error } = await client.rpc("get_study_runtime");
    return error || !data ? null : data as StudyRuntime;
  } catch { return null; }
});
