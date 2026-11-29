import { describe, expect, it } from "vitest";
import { groupStudyTopics } from "../src/domain/study-topics";
import { parseTrail, type OrganizedTopic } from "../src/domain/drive-organization";
const topic = (id: string, title: string): OrganizedTopic => ({ key: `course:Português:aula:0:${id}`, subject: "Português", title, sortOrder: 0, kind: "theory", courseKind: "regular", trail: null, files: [{ primary: true, file: { drive_file_id: id, title, folder_path: "Curso/Português/Aula 00 - Classes de palavras/Vídeos", url: `https://drive.google.com/open?id=${id}`, mime_type: "video/mp4", modified_at: null, duration_seconds: null } }] });
describe("assuntos e continuações", () => {
  it("usa a disciplina do cabeçalho, mesmo quando o enunciado menciona outra", () => {
    expect(parseTrail("T AREFA 9\nRaciocínio Lógico-Matemático\nEstudo da aula 00: diferenças entre a língua portuguesa e a lógica.").steps[0]?.subject).toBe("Raciocínio Lógico-Matemático");
  });
  it("agrupa partes na mesma aula, preservando ordem, IDs e alternativas", () => {
    const a = topic("fixture_part_01", "01 - Introdução.mp4"), b = topic("fixture_part_02", "02 - Substantivos.mp4");
    const grouped = groupStudyTopics([a, b]);
    expect(grouped).toHaveLength(1);
    expect(grouped[0]).toMatchObject({ title: "Classes de palavras", activityFileIds: ["fixture_part_01", "fixture_part_02"], previousActivities: [{ key: a.key, fileId: "fixture_part_01" }, { key: b.key, fileId: "fixture_part_02" }] });
    expect(grouped[0]!.files.filter((f) => f.primary)).toHaveLength(1);
  });
  it("não mistura cursos nem tarefas distintas da trilha", () => {
    const a = topic("fixture_part_01", "Parte 1"), b = topic("fixture_part_02", "Parte 2");
    b.key = "course:Outro:aula:0:fixture_part_02";
    expect(groupStudyTopics([a, b])).toHaveLength(2);
  });
  it("classificação igual sem número de aula não funde teoria e questões de tarefas distintas", () => {
    const a = topic("fixture_part_01", "Constituição.pdf"), b = topic("fixture_part_02", "Exercícios.pdf");
    a.key = "trail:doc:1:fixture_part_01"; b.key = "trail:doc:2:fixture_part_02";
    b.kind = "questions";
    a.files[0]!.file.folder_path = b.files[0]!.file.folder_path = "Curso/Português/Materiais";
    const groups = groupStudyTopics([a, b], new Map([["fixture_part_01", "Constituição"], ["fixture_part_02", "Constituição"]]));
    expect(groups).toHaveLength(2);
    expect(groups.map((g) => g.kind)).toEqual(["theory", "questions"]);
  });
});
