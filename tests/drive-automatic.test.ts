import { describe, expect, it } from "vitest";
import { automaticOrganization, defaultStudyWeek } from "../src/domain/drive-automatic";
import type { CatalogFile } from "../src/domain/drive";
const file = (id: string, folder: string): CatalogFile => ({ drive_file_id: `fixture_${id}`, title: "Vídeo.mp4", url: `https://drive.google.com/open?id=fixture_${id}`, mime_type: "video/mp4", folder_path: folder, duration_seconds: null, modified_at: null });
describe("link único e decisões automáticas", () => {
  it("prefere o assunto citado na trilha à cobertura de outro curso da mesma disciplina", () => {
    const files = [file("a", "Geral/Direito Constitucional Prof. A/Aula 00 - Noções introdutórias"), file("b", "Geral/Direito Constitucional Prof. A/Aula 01"), file("c", "Geral/Direito Constitucional Prof. B/Aula 00 - Direitos fundamentais")];
    const doc = { ...file("trilha", "Geral/Trilha Regular"), title: "Trilha 00.pdf", mime_type: "application/pdf", steps: [{ number: 1, subject: "Direito Constitucional", kind: "theory" as const, lessons: [0], instruction: "Estudo da aula 00 - Teoria dos Direitos Fundamentais.\nLink: https://example.invalid" }], error: null };
    const result = automaticOrganization([...files, doc], [doc]);
    expect(result.proposal.selected[0]?.path).toContain("Prof. B");
  });
  it("usa o curso com aviso quando a trilha parcial não sustenta uma sequência completa", () => {
    const material = file("a", "Geral/Português/Aula 00");
    const doc = { ...file("trilha", "Geral/Trilha Regular"), title: "Trilha 00.pdf", mime_type: "application/pdf", steps: [{ number: 1, subject: "Português", kind: "theory" as const, lessons: [0], instruction: "Estudo da aula 00." }], error: "partial" };
    const result = automaticOrganization([material, doc], [doc]);
    expect(result.choices.mode).toBe("course");
    expect(result.proposal.topics).toHaveLength(1);
    expect(result.proposal.barrier).toBeNull();
    expect(result.warning).toContain("ordem");
  });
  it("uma tarefa não interpretada não impede estudar o restante do curso", () => {
    const material = file("a", "Geral/Português/Aula 00");
    const doc = { ...file("trilha", "Geral/Trilha Regular"), title: "Trilha 00.pdf", mime_type: "application/pdf", steps: [{ number: 1, subject: "Português", kind: "theory" as const, lessons: [0], instruction: "Estudo da aula 00." }, { number: 2, subject: null, kind: "unknown" as const, lessons: [], instruction: "Atividade não associada" }], error: null };
    const result = automaticOrganization([material, doc], [doc]);
    expect(result.choices.mode).toBe("course");
    expect(result.proposal.barrier).toBeNull();
    expect(result.warning).toBeTruthy();
  });
  it("escolhe um curso por disciplina sem exigir formulário manual e evita extras", () => {
    const files = [file("a", "Geral/Português Prof. A/Aula 01"), file("b", "Geral/Português Prof. B/Aula 01"), file("c", "Geral/Português Prof. B/Aula 02"), file("d", "Geral/Português TOP 10 assuntos/Aula 01")];
    const result = automaticOrganization(files, []);
    expect(result.proposal.choicesRequired).toHaveLength(0);
    expect(result.proposal.selected[0]?.path).toContain("Prof. B");
    expect(result.choices.mode).toBe("course");
    expect(result.warning).toBeTruthy();
  });
  it("prefere referência de professor expressa na trilha a maior quantidade de arquivos", () => {
    const files = [file("a", "Geral/Português Prof. Ana Teste/Aula 01"), file("b", "Geral/Português Prof. Bruno Teste/Aula 01"), file("c", "Geral/Português Prof. Bruno Teste/Aula 02")];
    const doc = { ...file("trilha", "Geral/Trilha Regular"), title: "Trilha 00.pdf", mime_type: "application/pdf", steps: [{ number: 1, subject: "Português", kind: "theory" as const, lessons: [1], instruction: "Estudo da aula 01 do curso da professora Ana Teste." }], error: null };
    const result = automaticOrganization([...files, doc], [doc]);
    expect(result.proposal.selected[0]?.path).toContain("Ana Teste"); expect(result.choices.mode).toBe("trail");
  });
  it("gera disponibilidade inicial apenas quando nunca houve cadastro", () => {
    expect(defaultStudyWeek(0)).toEqual([0, 60, 60, 60, 60, 60, 0]);
    expect(defaultStudyWeek(7)).toBeNull(); expect(defaultStudyWeek(1)).toBeNull();
  });
});
