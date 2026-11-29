import { describe, expect, it } from "vitest";
import { documentWork, readingPercent, mergePreparationProgress } from "../src/domain/preparation-progress";
import type { TrailDocument } from "../src/domain/drive-organization";
const file = { drive_file_id: "fixture_trail_01", title: "Trilha 00.pdf", folder_path: "Geral/Trilha Regular/Trilha 00", mime_type: "application/pdf", url: "https://example.invalid/doc", duration_seconds: null, modified_at: "2026-11-28T00:00:00Z" };
const doc: TrailDocument = { ...file, steps: [{ number: 1, subject: "Português", kind: "theory", lessons: [0], instruction: "Estudo da aula 00" }], error: null, analyzedAt: "2026-11-28T00:00:00Z" };
const created = Date.parse("2026-11-29T00:00:00Z");
describe("progresso real de leitura", () => {
  it("retém a pausa confirmada mesmo com resposta tardia, mas aceita conclusão já salva", () => {
    const paused = { stage: "paused", message: "Pausa confirmada", documentsCompleted: 2 };
    expect(mergePreparationProgress(paused, { stage: "analysis", message: "Continuando", documentsCompleted: 3 }, true)).toMatchObject({ stage: "paused", message: "Pausa confirmada", documentsCompleted: 3 });
    expect(mergePreparationProgress(paused, { stage: "ready", message: "Salvo" }, true).stage).toBe("ready");
  });
  it("reaproveita sucesso inalterado e considera erro antigo pendente neste pedido", () => {
    expect(documentWork([file], [doc], "Geral/Trilha Regular", created)).toMatchObject({ total: 1, completed: 1, tasks: 1, pending: [] });
    expect(documentWork([file], [{ ...doc, error: "no_tasks", steps: [] }], "Geral/Trilha Regular", created)).toMatchObject({ completed: 0, total: 1 });
  });
  it("conta tentativa sem tarefas recente sem alegar compreensão e ignora outra família", () => {
    const result = documentWork([file, { ...file, drive_file_id: "fixture_other_01", folder_path: "Geral/Outra Trilha/Trilha 00" }], [{ ...doc, steps: [], error: "no_tasks", analyzedAt: "2026-11-29T01:00:00Z" }], "Geral/Trilha Regular", created);
    expect(result).toMatchObject({ total: 1, completed: 1, tasks: 0, warnings: 1 });
  });
  it("mantém fonte alterada e falha transitória pendentes; não inventa percentual sem total", () => {
    expect(documentWork([file], [{ ...doc, modified_at: null }], "Geral/Trilha Regular", created).pending).toHaveLength(1);
    expect(documentWork([file], [{ ...doc, error: "quota" }], "Geral/Trilha Regular", created).pending).toHaveLength(1);
    expect(readingPercent(0, 0)).toBeNull(); expect(readingPercent(3, 24)).toBe(12); expect(readingPercent(24, 24)).toBe(100);
  });
});
