import "server-only";
import { cache } from "react";
import { getStudyData } from "./study-data";
import { getStudyRuntime } from "./study-runtime";
import { buildCandidates, buildDailyPlan, selectCandidate } from "@/domain/study-engine";
import { getCircuit } from "./study-loop";
import { circuitBlock, nextInCircuit } from "@/domain/study-loop";

export const getPlannerData = cache(async () => {
  const [data, runtime] = await Promise.all([getStudyData(), getStudyRuntime()]);
  if (!data.ready || !runtime) return { ready: false as const };
  const catalog = { ...data, progress: runtime.progress, snapshots: runtime.snapshots, prerequisites: runtime.prerequisites };
  const candidates = buildCandidates(catalog, runtime.server_now);
  const manualCandidates = buildCandidates(catalog, runtime.server_now, true);
  const remaining = Math.max(0, runtime.available_seconds - runtime.consumed_seconds);
  const circuit = await getCircuit(candidates, data.subjects);
  const next = circuit.ready ? nextInCircuit(candidates, circuit.state) : selectCandidate(candidates, data.profile.focus_min, runtime.server_now, runtime.cursor_topic_id);
  const block = circuit.ready ? circuitBlock(next, circuit.state, remaining, data.profile.focus_min * 60, data.profile.break_min * 60) : undefined;
  return { ready: true as const, data, runtime, candidates, manualCandidates, remaining, circuit, next,
    plan: circuit.ready ? block ? [block] : [] : buildDailyPlan(candidates, remaining, data.profile.focus_min * 60, data.profile.break_min * 60, runtime.server_now, runtime.cursor_topic_id).slice(0, 1) };
});
