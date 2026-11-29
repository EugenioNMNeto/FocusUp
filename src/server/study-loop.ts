import "server-only";
import { z } from "zod";
import { requireUser } from "./auth";
import { createClient } from "./supabase/server";
import { createCircuit, type CircuitState } from "@/domain/study-loop";
import type { Candidate } from "@/domain/study-engine";
const stateSchema = z.object({ version: z.number().int().positive(), round: z.number().int().positive(), position: z.number().int().nonnegative(), focused_seconds: z.number().int().nonnegative(), slots: z.array(z.object({ subjectId: z.uuid(), seconds: z.number().int().min(300).max(10800) })).min(1).max(100) });
export async function getCircuit(candidates: Candidate[], subjects: { id: string; base_weight: number; manual_multiplier: number }[]) {
  const user = await requireUser(), client = await createClient();
  const [row, profile] = await Promise.all([client.from("study_circuits").select("version,round,position,focused_seconds,slots").eq("user_id", user.id).maybeSingle(), client.from("profiles").select("loop_minutes").eq("user_id", user.id).single()]);
  if (row.error || profile.error) return { ready: false as const };
  const minutes = z.number().int().min(5).max(180).safeParse(profile.data.loop_minutes);
  if (!minutes.success) return { ready: false as const };
  const eligible = subjects.filter((s) => candidates.some((c) => c.subjectId === s.id));
  if (eligible.length > 50) return { ready: false as const, reason: "subjects_limit" as const };
  const slots = createCircuit(eligible.map((s) => ({ subjectId: s.id, weight: s.base_weight * s.manual_multiplier })), minutes.data * 60);
  let state: CircuitState = { version: 0, round: 1, position: 0, focusedSeconds: 0, slots };
  if (row.data) {
    const saved = stateSchema.safeParse(row.data); if (!saved.success) return { ready: false as const };
    state = { ...saved.data, focusedSeconds: saved.data.focused_seconds };
    if (candidates.length && !candidates.some((c) => c.subjectId === state.slots[state.position]?.subjectId)) {
      const settled = await client.rpc("settle_finished_circuit");
      const current = stateSchema.safeParse(settled.data);
      if (!settled.error && current.success) state = { ...current.data, focusedSeconds: current.data.focused_seconds };
    }
  }
  if (slots.length && state.position === 0 && state.focusedSeconds === 0) {
    const synchronized = await client.rpc("sync_study_circuit", { p_slots: slots, p_expected_version: state.version });
    const saved = stateSchema.safeParse(synchronized.data);
    if (synchronized.error || !saved.success) return { ready: false as const };
    state = { ...saved.data, focusedSeconds: saved.data.focused_seconds };
  }
  return { ready: true as const, state, minutes: minutes.data };
}
