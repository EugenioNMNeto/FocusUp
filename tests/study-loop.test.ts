import { describe, expect, it } from "vitest";
import { createCircuit, nextInCircuit, circuitBlock } from "../src/domain/study-loop";
const a = { subjectId: "a", subjectName: "A", topicId: "a0", topicTitle: "Primeiro assunto", materialId: "m0", materialTitle: "Fonte", url: "https://example.invalid/a", weight: 1, deficit: 0, lastStudiedAt: null, remainingSeconds: null, positionSeconds: 0 };
describe("circuito independente de datas", () => {
  it("informa limite de matérias sem descartar nenhuma silenciosamente", () => {
    expect(() => createCircuit(Array.from({ length: 51 }, (_, i) => ({ subjectId: `fixture-${i}`, weight: 1 })), 3600)).toThrow("circuit_subject_limit");
  });
  it("distribui frequência por peso sem abandonar matérias", () => {
    const slots = createCircuit([{ subjectId: "a", weight: 9 }, { subjectId: "b", weight: 1 }], 3600);
    expect(slots.filter((s) => s.subjectId === "a").length).toBeGreaterThan(slots.filter((s) => s.subjectId === "b").length);
    expect(slots.some((s) => s.subjectId === "b")).toBe(true);
    expect(createCircuit([{ subjectId: "a", weight: 9 }, { subjectId: "b", weight: 1 }], 3600)).toEqual(slots);
  });
  it("retoma a posição parcial e segue a ordem interna da matéria, não a global", () => {
    const candidates = [a, { ...a, subjectId: "b", topicId: "b0", trailOrder: 0 }, { ...a, topicId: "a1", trailOrder: 40 }, { ...a, topicId: "a0", trailOrder: 20 }];
    const state = { version: 1, round: 1, position: 0, focusedSeconds: 1800, slots: [{ subjectId: "a", seconds: 3600 }, { subjectId: "b", seconds: 3600 }] };
    expect(nextInCircuit(candidates, state)?.topicId).toBe("a0");
    expect(nextInCircuit(candidates, state, "a1")?.topicId).toBe("a0");
    expect(circuitBlock(a, state, 900, 1500, 300)?.seconds).toBe(900);
    expect(circuitBlock(a, state, 0, 1500, 300)).toBeUndefined();
    expect(state.focusedSeconds).toBe(1800);
  });
  it("permite terminar resíduos menores que o mínimo do timer sem abandonar a posição", () => {
    const state = { version: 1, round: 1, position: 0, focusedSeconds: 299, slots: [{ subjectId: "a", seconds: 300 }] };
    expect(circuitBlock(a, state, 1500, 1500, 300)?.seconds).toBe(60);
    expect(circuitBlock({ ...a, preferredKind: "questions" }, state, 1500, 1500, 300)?.seconds).toBe(300);
  });
});
