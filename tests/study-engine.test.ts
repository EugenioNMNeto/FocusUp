import { describe, expect, it } from "vitest";
import { buildCandidates, buildDailyPlan, effectiveWeight, selectCandidate, type Candidate, type PlanningCatalog } from "../src/domain/study-engine";

const candidates: Candidate[] = [
  { subjectId: "a", subjectName: "A", topicId: "ta", topicTitle: "Assunto A", materialId: "ma", materialTitle: "Material A", url: "https://example.invalid/a", weight: 1, deficit: 0, lastStudiedAt: null, remainingSeconds: null, positionSeconds: 0 },
  { subjectId: "b", subjectName: "B", topicId: "tb", topicTitle: "Assunto B", materialId: "mb", materialTitle: "Material B", url: "https://example.invalid/b", weight: 1, deficit: 0, lastStudiedAt: null, remainingSeconds: null, positionSeconds: 0 },
];
const catalog: PlanningCatalog = {
  subjects: [{ id: "a", name: "A", active: true, base_weight: 1, manual_multiplier: 1 }],
  topics: [{ id: "ta", subject_id: "a", title: "A", sort_order: 0, state: "not_started" }],
  materials: [{ id: "ma", title: "Principal", url: "https://example.invalid/a", available: true, duration_seconds: 600, course_kind: "regular" }, { id: "mb", title: "Alternativa", url: "https://example.invalid/b", available: true, duration_seconds: null, course_kind: "base" }],
  links: [{ topic_id: "ta", material_id: "ma", is_primary: true, sort_order: 1 }, { topic_id: "ta", material_id: "mb", is_primary: false, sort_order: 0 }],
  progress: [], prerequisites: [], snapshots: [],
};
describe("motor de ciclo", () => {
  it("retoma a próxima continuação e não exige fontes alternativas", () => {
    const source_ref = JSON.stringify({ type: "drive_auto", rootId: "fixture", active: true, kind: "theory", trailOrder: 0, barrier: null, instruction: "Estudar o assunto", sourceTitle: "Trilha", sourceUrl: null, activityFileIds: ["file_a", "file_b"] });
    const input = { ...catalog, topics: [{ ...catalog.topics[0]!, source_ref }], materials: catalog.materials.map((m, i) => ({ ...m, drive_file_id: i ? "file_b" : "file_a" })), completions: [{ topic_id: "ta", material_id: "ma" }] };
    expect(buildCandidates(input, "2026-11-29T00:00:00Z")[0]?.materialId).toBe("mb");
    expect(buildCandidates({ ...input, completions: [...input.completions, { topic_id: "ta", material_id: "mb" }] }, "2026-11-29T00:00:00Z")).toHaveLength(0);
  });
  it("não conclui outra tarefa da trilha por ela reutilizar um material já concluído", () => {
    const source_ref = JSON.stringify({ type: "drive_auto", rootId: "fixture", active: true, kind: "theory", trailOrder: 2, barrier: null, instruction: "Continuar outro trecho da aula", sourceTitle: "Trilha", sourceUrl: "https://example.invalid/trail" });
    const result = buildCandidates({ ...catalog, topics: [{ ...catalog.topics[0]!, source_ref }], progress: [{ material_id: "ma", position_seconds: 600, completed_at: "2026-11-28" }] }, "2026-11-29T00:00:00Z");
    expect(result).toHaveLength(1);
    expect(result[0]?.remainingSeconds).toBeNull();
  });
  const auto = (value: Record<string, unknown>) => JSON.stringify({ type: "drive_auto", rootId: "root", active: true, kind: "theory", trailOrder: 0, barrier: null, instruction: "Tarefa real", sourceTitle: "Trilha 00", sourceUrl: "https://drive.google.com/open?id=fixture", ...value });
  it("prioriza sequência da trilha sobre pesos e informa sua origem", () => {
    const input = [{ ...candidates[0]!, trailOrder: 100, trailInstruction: "Tarefa posterior" }, { ...candidates[1]!, trailOrder: 0, trailInstruction: "Tarefa inicial", weight: 0.1 }];
    expect(selectCandidate(input, 25, "2026-11-28T12:00:00Z")?.subjectId).toBe("b");
    expect(buildDailyPlan(input, 1500, 1500, 300, "2026-11-28T12:00:00Z")[0]?.reason).toContain("Tarefa inicial");
  });
  it("não planeja tópicos automáticos desativados ou após uma tarefa não resolvida", () => {
    for (const source_ref of [auto({ active: false }), auto({ trailOrder: 200, barrier: 100 })]) {
      expect(buildCandidates({ ...catalog, topics: [{ ...catalog.topics[0]!, source_ref }] }, "2026-11-28T12:00:00Z")).toHaveLength(0);
    }
  });
  it("prática da trilha continua elegível após concluir o vídeo e usa atividade correta", () => {
    const input = { ...catalog, topics: [{ ...catalog.topics[0]!, source_ref: auto({ kind: "questions" }) }], progress: [{ material_id: "ma", position_seconds: 600, completed_at: "2026-11-28T12:00:00Z" }] };
    const result = buildCandidates(input, "2026-11-28T12:00:00Z");
    expect(result).toHaveLength(1);
    expect(buildDailyPlan(result, 1500, 1500, 300, "2026-11-28T12:00:00Z")[0]?.kind).toBe("questions");
  });
  it("prefere fonte principal e respeita pré-requisito não estudado", () => {
    expect(buildCandidates(catalog, "2026-11-28T12:00:00Z")[0]?.materialId).toBe("ma");
    expect(buildCandidates({ ...catalog, prerequisites: [{ topic_id: "ta", prerequisite_id: "ausente" }] }, "2026-11-28T12:00:00Z")).toEqual([]);
  });
  it("não força aula alternativa depois de concluir a principal", () => {
    const input = { ...catalog, progress: [{ material_id: "ma", position_seconds: 600, completed_at: "2026-11-28T12:00:00Z" }] };
    expect(buildCandidates(input, "2026-11-28T12:00:00Z")).toEqual([]);
    expect(buildCandidates(input, "2026-11-28T12:00:00Z", true).length).toBe(2);
  });
  it("usa o peso semanal congelado sem recalculá-lo pela idade diária", () => {
    expect(buildCandidates({ ...catalog, snapshots: [{ subject_id: "a", weight: 42 }] }, "2026-11-28T12:00:00Z")[0]?.weight).toBe(42);
  });
  it("desempata por identificador estável sem alterar entrada", () => {
    const before = structuredClone(candidates);
    expect(selectCandidate(candidates, 25, "2026-11-28T12:00:00Z")?.subjectId).toBe("a");
    expect(candidates).toEqual(before);
  });
  it("prefere maior déficit e respeita cursor parcial", () => {
    const input = [{ ...candidates[0]!, deficit: -20 }, { ...candidates[1]!, deficit: 20 }];
    expect(selectCandidate(input, 25, "2026-11-28T12:00:00Z")?.subjectId).toBe("b");
    expect(selectCandidate(input, 25, "2026-11-28T12:00:00Z", "ta")?.topicId).toBe("ta");
  });
  it("protege disciplina há mais de 14 dias sem estudo", () => {
    const input = [{ ...candidates[0]!, weight: 90, lastStudiedAt: "2026-11-27T00:00:00Z" }, { ...candidates[1]!, weight: 1, lastStudiedAt: "2026-11-01T00:00:00Z" }];
    expect(selectCandidate(input, 25, "2026-11-28T12:00:00Z")?.subjectId).toBe("b");
  });
  it("usa dificuldade neutra sem amostra e peso manual", () => {
    expect(effectiveWeight(10, 2, null, "2026-11-28T12:00:00Z")).toBe(25);
    expect(effectiveWeight(10, 1, "2026-11-28T12:00:00Z", "2026-11-28T12:00:00Z")).toBe(10);
  });
  it.each([0, 5, 15, 30, 90])("cabe no orçamento de %s minutos incluindo pausas", (minutes) => {
    const plan = buildDailyPlan(candidates, minutes * 60, 25 * 60, 5 * 60, "2026-11-28T12:00:00Z");
    expect(plan.reduce((total, block) => total + block.seconds + block.breakSeconds, 0)).toBeLessThanOrEqual(minutes * 60);
    if (minutes >= 5) expect(plan.length).toBeGreaterThan(0);
    else expect(plan).toEqual([]);
  });
  it("sugere questões em um bloco curto", () => { expect(buildDailyPlan(candidates, 5 * 60, 25 * 60, 5 * 60, "2026-11-28T12:00:00Z")[0]?.kind).toBe("questions"); });
  it("não inventa material quando faltam candidatos", () => { expect(buildDailyPlan([], 5400, 1500, 300, "2026-11-28T12:00:00Z")).toEqual([]); });
  it("limita teoria ao trecho restante e gerar duas vezes não altera déficit", () => {
    const input = [{ ...candidates[0]!, remainingSeconds: 600 }];
    const plan = buildDailyPlan(input, 1800, 1500, 300, "2026-11-28T12:00:00Z");
    expect(plan[0]?.seconds).toBe(600);
    expect(buildDailyPlan(input, 1800, 1500, 300, "2026-11-28T12:00:00Z")).toEqual(plan);
    expect(input[0]?.deficit).toBe(0);
  });
});
