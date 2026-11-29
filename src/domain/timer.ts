export type Session = {
  id: string; subject_id: string; topic_id: string; material_id: string;
  kind: "theory" | "questions"; status: "running" | "paused" | "completed";
  planned_seconds: number; focused_seconds: number; paused_seconds: number;
  break_seconds: number; started_at: string; last_transition_at: string; segment_until: string;
  version: number; ended_at: string | null;
  local_date: string;
};
export function getTimerView(session: Session, serverNow: string) {
  const now = Date.parse(serverNow);
  const elapsed = Math.max(0, Math.floor((Math.min(now, Date.parse(session.segment_until)) - Date.parse(session.last_transition_at)) / 1000));
  const focusedSeconds = Math.min(session.planned_seconds, session.focused_seconds + (session.status === "running" ? elapsed : 0));
  return {
    focusedSeconds,
    pausedSeconds: session.paused_seconds + (session.status === "paused" ? elapsed : 0),
    remainingSeconds: Math.max(0, session.planned_seconds - focusedSeconds),
    expired: session.status === "running" && now >= Date.parse(session.segment_until),
  };
}
export function formatDuration(seconds: number): string {
  const value = Math.max(0, Math.floor(seconds));
  return `${Math.floor(value / 60).toString().padStart(2, "0")}:${(value % 60).toString().padStart(2, "0")}`;
}
export function runtimeForSession<T extends { session: { id: string } | null }>(sessionId: string, next: T): T | null {
  return next.session && next.session.id !== sessionId ? null : next;
}
