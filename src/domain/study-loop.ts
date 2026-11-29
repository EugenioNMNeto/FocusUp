import type { Candidate, PlanBlock } from "./study-engine";
export type CircuitSlot = { subjectId: string; seconds: number };
export type CircuitState = { version: number; round: number; position: number; focusedSeconds: number; slots: CircuitSlot[] };
export function createCircuit(subjects: { subjectId: string; weight: number }[], seconds: number): CircuitSlot[] {
  const eligible = [...new Map(subjects.filter((s) => Number.isFinite(s.weight) && s.weight > 0).map((s) => [s.subjectId, s])).values()].sort((a, b) => a.subjectId.localeCompare(b.subjectId));
  if (eligible.length > 50) throw new Error("circuit_subject_limit");
  if (!eligible.length || seconds < 300 || seconds > 10800) return [];
  const total = eligible.reduce((sum, s) => sum + s.weight, 0), target = eligible.length * 2;
  const counts = eligible.map((s) => ({ ...s, count: 1, score: 0 }));
  for (let i = eligible.length; i < target; i++) {
    counts.sort((a, b) => (b.weight / total * target - b.count) - (a.weight / total * target - a.count) || a.subjectId.localeCompare(b.subjectId)); counts[0]!.count++;
  }
  const slots: CircuitSlot[] = [], remaining = new Map(counts.map((s) => [s.subjectId, s.count]));
  for (let i = 0; i < target; i++) {
    for (const s of counts) s.score += s.count;
    const available = counts.filter((s) => remaining.get(s.subjectId)! > 0).sort((a, b) => b.score - a.score || a.subjectId.localeCompare(b.subjectId));
    const chosen = available.find((s) => s.subjectId !== slots.at(-1)?.subjectId) ?? available[0]!;
    chosen.score -= target; remaining.set(chosen.subjectId, remaining.get(chosen.subjectId)! - 1); slots.push({ subjectId: chosen.subjectId, seconds });
  }
  return slots;
}
export function nextInCircuit(candidates: Candidate[], state: CircuitState, cursor?: string | null) {
  void cursor; // A singleton cursor from manual sessions must not reorder a discipline.
  const slot = state.slots[state.position]; if (!slot) return;
  const eligible = candidates.filter((c) => c.subjectId === slot.subjectId);
  return [...eligible].sort((a, b) => (a.trailOrder ?? Infinity) - (b.trailOrder ?? Infinity))[0];
}
export function circuitBlock(candidate: Candidate | undefined, state: CircuitState, dailyRemaining: number, focusSeconds: number, breakSeconds: number): PlanBlock | undefined {
  const slot = state.slots[state.position]; if (!candidate || !slot || candidate.subjectId !== slot.subjectId || dailyRemaining < 300 || slot.seconds <= state.focusedSeconds) return;
  const kind = candidate.preferredKind ?? "theory";
  const minimum = kind === "questions" ? 300 : 60;
  const seconds = Math.floor(Math.min(dailyRemaining, focusSeconds, Math.max(minimum, slot.seconds - state.focusedSeconds), candidate.remainingSeconds ?? Infinity));
  if (seconds < (kind === "questions" ? 300 : 60)) return;
  return { candidate, kind, seconds, breakSeconds: Math.min(breakSeconds, Math.max(0, dailyRemaining - seconds)), reason: candidate.trailInstruction ?? "Continue este assunto. O cronômetro não confirma aprendizado; registre onde parou ao encerrar." };
}
