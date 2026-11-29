import { describe, expect, it } from "vitest";
import { getTimerView, formatDuration, runtimeForSession, type Session } from "../src/domain/timer";
const session: Session = { id: "a", subject_id: "a", topic_id: "t", material_id: "m", kind: "theory", status: "running", planned_seconds: 1500, focused_seconds: 300, paused_seconds: 30, break_seconds: 300, started_at: "2026-11-28T12:00:00Z", last_transition_at: "2026-11-28T12:05:00Z", segment_until: "2026-11-28T12:25:00Z", version: 1, ended_at: null, local_date: "2026-11-28" };
describe("timer baseado em timestamps", () => {
  it("recusa aplicar timer de outra sessão aos controles e progresso atuais", () => {
    expect(runtimeForSession("original", { session: { id: "nova" }, progress: 700 })).toBeNull();
    expect(runtimeForSession("original", { session: { id: "original" }, progress: 60 })).toEqual({ session: { id: "original" }, progress: 60 });
    expect(runtimeForSession("original", { session: null })).toEqual({ session: null });
  });
  it("recupera foco após recarga sem depender de ticks", () => { expect(getTimerView(session, "2026-11-28T12:10:00Z")).toEqual({ focusedSeconds: 600, pausedSeconds: 30, remainingSeconds: 900, expired: false }); });
  it("não conta indefinidamente após expirar", () => { expect(getTimerView(session, "2026-11-29T12:10:00Z")).toEqual({ focusedSeconds: 1500, pausedSeconds: 30, remainingSeconds: 0, expired: true }); });
  it("pausa não adiciona foco e para de consumir orçamento ao atingir o limite", () => {
    const paused = { ...session, status: "paused" as const, segment_until: "2026-11-28T12:10:00Z" };
    expect(getTimerView(paused, "2026-11-29T12:00:00Z")).toEqual({ focusedSeconds: 300, pausedSeconds: 330, remainingSeconds: 1200, expired: false });
  });
  it("não retrocede foco se relógio informado vier antes da transição", () => { expect(getTimerView(session, "2026-11-28T12:00:00Z").focusedSeconds).toBe(300); });
  it("sessão concluída permanece imutável na projeção", () => { expect(getTimerView({ ...session, status: "completed" }, "2026-11-29T00:00:00Z").focusedSeconds).toBe(300); });
  it("formata segundos sem valores negativos", () => { expect(formatDuration(125)).toBe("02:05"); expect(formatDuration(-1)).toBe("00:00"); });
});
