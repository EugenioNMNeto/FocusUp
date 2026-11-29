import { selectCandidate, type Candidate } from "./study-engine";
export type ScheduleBlock = { candidate: Candidate; seconds: number; breakSeconds: number; estimated: boolean };
export function buildStudySchedule(input: { candidates: Candidate[]; startDate: string; weeklyMinutes: number[]; todayMinutes?: number | null; focusSeconds: number; breakSeconds: number; days?: number }) {
  const remaining = input.candidates.map((c) => ({ ...c, remainingSeconds: c.preferredKind === "questions" || c.remainingSeconds === null ? input.focusSeconds : c.remainingSeconds }));
  const estimated = new Set(input.candidates.filter((c) => c.remainingSeconds === null || c.preferredKind === "questions").map((c) => c.topicId));
  const days: { date: string; weekday: number; budgetSeconds: number; blocks: ScheduleBlock[] }[] = [];
  const date = new Date(`${input.startDate}T12:00:00Z`);
  const focus = Math.max(300, input.focusSeconds), pause = Math.max(0, input.breakSeconds);
  for (let index = 0; index < Math.min(31, input.days ?? 14); index++) {
    const weekday = date.getUTCDay(), minutes = index === 0 && input.todayMinutes != null ? input.todayMinutes : input.weeklyMinutes[weekday] ?? 0;
    const budgetSeconds = Math.max(0, Math.floor(minutes * 60)); let available = budgetSeconds;
    const blocks: ScheduleBlock[] = [];
    while (available >= 300 && blocks.length < 300) {
      const eligible = remaining.filter((c) => (c.remainingSeconds ?? 0) >= (c.preferredKind === "questions" ? 300 : 60));
      const candidate = selectCandidate(eligible, Math.min(available, focus) / 60, date.toISOString());
      if (!candidate) break;
      const seconds = Math.min(available, focus, candidate.remainingSeconds ?? focus);
      const snapshot = { ...candidate };
      candidate.remainingSeconds = Math.max(0, (candidate.remainingSeconds ?? focus) - seconds);
      const more = remaining.some((c) => (c.remainingSeconds ?? 0) >= (c.preferredKind === "questions" ? 300 : 60));
      const breakSeconds = more ? Math.min(pause, available - seconds) : 0;
      blocks.push({ candidate: snapshot, seconds, breakSeconds, estimated: estimated.has(candidate.topicId) });
      const subjects = [...new Map(remaining.map((c) => [c.subjectId, c.weight])).values()], total = subjects.reduce((a, b) => a + b, 0) || 1;
      for (const c of remaining) { c.deficit += seconds / 60 * c.weight / total - (c.subjectId === candidate.subjectId ? seconds / 60 : 0); if (c.subjectId === candidate.subjectId) c.lastStudiedAt = date.toISOString(); }
      available -= seconds + breakSeconds;
    }
    days.push({ date: date.toISOString().slice(0, 10), weekday, budgetSeconds, blocks }); date.setUTCDate(date.getUTCDate() + 1);
  }
  return { days, unfinished: remaining.filter((c) => (c.remainingSeconds ?? 0) >= 60).length };
}
