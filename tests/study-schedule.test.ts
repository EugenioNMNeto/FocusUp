import { describe, expect, it } from "vitest";
import { buildStudySchedule } from "../src/domain/study-schedule";
const base = { subjectId: "s", subjectName: "Português", topicId: "t", topicTitle: "Aula real", materialId: "m", materialTitle: "Vídeo real", url: "https://drive.google.com/open?id=fixture", weight: 1, deficit: 0, lastStudiedAt: null, positionSeconds: 0, remainingSeconds: 3600 };
describe("roteiro com datas e aulas", () => {
  it("distribui partes da mesma aula entre dias, respeitando descanso e pausas", () => {
    const result = buildStudySchedule({ candidates: [base], startDate: "2026-11-29", weeklyMinutes: [0, 30, 30, 30, 30, 30, 0], focusSeconds: 1500, breakSeconds: 300, days: 4 });
    expect(result.days[0]?.blocks).toHaveLength(0);
    for (const day of result.days) expect(day.blocks.reduce((sum, b) => sum + b.seconds + b.breakSeconds, 0)).toBeLessThanOrEqual(day.budgetSeconds);
    expect(result.days.flatMap((d) => d.blocks).reduce((sum, b) => sum + b.seconds, 0)).toBe(3600);
    expect(result.days[1]?.blocks[0]?.candidate.topicId).toBe("t");
  });
  it("estima material sem duração de forma explícita e não repete para preencher todos dias", () => {
    const result = buildStudySchedule({ candidates: [{ ...base, remainingSeconds: null }], startDate: "2026-11-30", weeklyMinutes: [0, 60, 60, 60, 60, 60, 0], focusSeconds: 1500, breakSeconds: 300, days: 7 });
    expect(result.days.flatMap((d) => d.blocks)).toHaveLength(1);
    expect(result.days[0]?.blocks[0]?.estimated).toBe(true);
    expect(result.days[0]?.blocks[0]?.seconds).toBe(1500);
  });
  it("prioriza a trilha, permite exceção de hoje e calcula mudança de mês", () => {
    const result = buildStudySchedule({ candidates: [{ ...base, topicId: "later", trailOrder: 100 }, { ...base, topicId: "first", trailOrder: 0 }], startDate: "2026-11-30", weeklyMinutes: [60, 60, 60, 60, 60, 60, 60], todayMinutes: 0, focusSeconds: 1500, breakSeconds: 300, days: 2 });
    expect(result.days[0]?.blocks).toHaveLength(0); expect(result.days[1]?.date).toBe("2026-12-01");
    expect(result.days[1]?.blocks[0]?.candidate.topicId).toBe("first");
  });
  it("não usa o intervalo da pausa como mais um bloco de foco", () => {
    const result = buildStudySchedule({ candidates: [{ ...base, remainingSeconds: 10000 }], startDate: "2026-11-30", weeklyMinutes: [60, 60, 60, 60, 60, 60, 60], focusSeconds: 1500, breakSeconds: 300, days: 1 });
    expect(result.days[0]?.blocks.reduce((sum, b) => sum + b.seconds, 0)).toBe(3000);
  });
});
