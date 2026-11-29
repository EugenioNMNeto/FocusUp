import { describe, expect, it } from "vitest";
import { classifyCatalog, organizeCatalog, parseTrail, trailDocumentLabel } from "../src/domain/drive-organization";
import type { CatalogFile } from "../src/domain/drive";
// Synthetic fixtures, never seeded into the application.
const file = (id: string, path: string, title: string, mime = "video/mp4"): CatalogFile => ({ drive_file_id: `fixture_file_${id}`, folder_path: path, title, mime_type: mime, url: `https://drive.google.com/open?id=fixture_file_${id}`, duration_seconds: null, modified_at: null });
const root = "INSS + PASSO";
const regular = `${root}/Cursos Regulares/Português - Professora Teste`;
describe("organização automática do acervo", () => {
  it("usa a pasta específica para matéria e modalidade, ignorando PASSO na raiz", () => {
    const result = classifyCatalog([file("a", `${regular}/Aula 00`, "Vídeo 02 - Texto.mp4"), file("b", `${root}/Passo Estratégico/Português/Aula 00`, "Revisão.pdf", "application/pdf")]);
    expect(result.courses.map((c) => [c.subject, c.kind])).toEqual(expect.arrayContaining([["Português", "regular"], ["Português", "revisao"]]));
  });
  it("mantém nomes completos e deixa disciplina desconhecida para exceção", () => {
    const title = "Nome ".repeat(70);
    const result = classifyCatalog([file("a", regular, title), file("b", `${root}/Pasta sem contexto`, "01.mp4")]);
    expect(result.courses[0]?.files[0]?.title).toBe(title);
    expect(result.unclassified).toHaveLength(1);
  });
  it("ordena aulas e partes numericamente, sem obrigar PDF equivalente", () => {
    const result = organizeCatalog([file("10", `${regular}/Aula 10`, "Vídeo 01.mp4"), file("2b", `${regular}/Aula 02`, "Vídeo 10.mp4"), file("2a", `${regular}/Aula 02`, "Vídeo 02.mp4"), file("pdf", `${regular}/Aula 02`, "Aula 02.pdf", "application/pdf")], [], { mode: "course" });
    expect(result.topics.map((t) => t.files.find((f) => f.primary)?.file.drive_file_id)).toEqual(["fixture_file_2a", "fixture_file_2b", "fixture_file_10"]);
    expect(result.topics.flatMap((t) => t.files).filter((f) => f.file.mime_type === "application/pdf")).toHaveLength(1);
  });
  it("exige uma escolha por matéria quando dois cursos regulares competem", () => {
    const result = organizeCatalog([file("a", regular, "Aula 01.mp4"), file("b", `${root}/Cursos Regulares/Português - Outro Professor`, "Aula 01.mp4")], [], {});
    expect(result.choicesRequired).toContain("Português");
    expect(result.topics).toHaveLength(0);
  });
  it("não inclui simulados e mentorias automaticamente no curso principal", () => {
    const result = organizeCatalog([file("a", regular, "Aula 01.mp4"), file("b", `${root}/Mentorias/Português`, "Encontro.mp4"), file("c", `${root}/Simulados/Português`, "Simulado.pdf", "application/pdf")], [], { mode: "course" });
    expect(result.topics).toHaveLength(1);
  });
  it("não transforma aulas que repetem a disciplina em cursos concorrentes", () => {
    const result = classifyCatalog([file("a", `${regular}/Aula 01 - Português`, "Vídeo.mp4"), file("b", `${regular}/Aula 02 - Português`, "Vídeo.mp4")]);
    expect(result.courses).toHaveLength(1);
    expect(classifyCatalog([file("c", `${regular}/Aula 03 - Revisão`, "Vídeo.mp4")]).courses[0]?.kind).toBe("regular");
  });
  it("agrupa Videoaula e nomes com barra na aula sem criar cursos ou professores falsos", () => {
    const parent = `${root}/INSS Noções de Direito Administrativo`;
    const result = classifyCatalog([file("a", `${parent}/Videoaula 01 - Prof. Teste - Direito Administrativo/Videos`, "Video 1.mp4"), file("b", `${parent}/Videoaula 02 - Prof. Teste - Direito Administrativo/Videos`, "Video 1.mp4"), file("c", `${parent}/Aula 13 - Lei 9.784/1999 (Lei do Processo Administrativo)/PDFs`, "Apostila.pdf", "application/pdf")]);
    expect(result.courses).toHaveLength(1);
    expect(result.courses[0]?.path).toBe(parent);
    expect(result.courses[0]?.files).toHaveLength(3);
    const doc = { ...file("trail", `${root}/Trilha Estratégica Regular`, "Trilha 00.pdf", "application/pdf"), steps: parseTrail("TAREFA 1\nDireito Administrativo\nEstudo da aula 02.").steps, error: null };
    expect(organizeCatalog(result.courses[0]!.files, [doc], { mode: "trail" }).topics[0]?.files[0]?.file.drive_file_id).toBe("fixture_file_b");
  });
  it("separa última jornada, monitorias e temas extras do curso regular", () => {
    const result = classifyCatalog([file("a", `${root}/INSS Noções de Direito Administrativo/Aula 00`, "Video.mp4"), file("b", `${root}/INSS - A última jornada Preparação Completa: Direito Administrativo/Videoaula 01/Videos`, "Video.mp4"), file("c", `${root}/Temas do Momento/Videoaula 08 - Direito Administrativo/Videos`, "Video Direito Administrativo.mp4")]);
    expect(result.courses.filter((c) => c.kind === "regular")).toHaveLength(1);
    expect(organizeCatalog(result.courses.flatMap((c) => c.files), [], { mode: "course" }).choicesRequired).toHaveLength(0);
  });
  it("não oferece resolução de provas e TOP assuntos como cursos regulares concorrentes", () => {
    const result = organizeCatalog([file("main", `${root}/INSS Português/Aula 01`, "Video.mp4"), file("extra1", `${root}/INSS - Português: TOP 10 assuntos para gabaritar/Videoaula 01`, "Video.mp4"), file("extra2", `${root}/INSS - Português: Resolvendo as 10 últimas provas do Cebraspe/Videoaula 01`, "Video.mp4")], [], { mode: "course" });
    expect(result.choicesRequired).toHaveLength(0);
    expect(result.selected[0]?.files[0]?.drive_file_id).toBe("fixture_file_main");
  });
});
describe("trilhas com evidência, sem inventar conteúdo", () => {
  it("reconhece T AREFA e usa o resumo, não recomendações do corpo, para disciplina/aula/atividade", () => {
    const parsed = parseTrail("T AREFA 1\n\nPortuguês\n\nEstudo da aula 00, do início até o tópico indicado.\n\nLink: https://www.estrategiaconcursos.com.br/app/dashboard/cursos/123/aulas/\nDepois você fará revisão e questões. Na próxima aula 01 veremos outro tema.\nT A R E F A 2\nInformática\nResolução de questões da aula 00.\nLink: https://example.invalid/");
    expect(parsed.steps).toHaveLength(2);
    expect(parsed.steps[0]).toMatchObject({ subject: "Português", kind: "theory", lessons: [0] });
    expect(parsed.steps[1]).toMatchObject({ subject: "Informática", kind: "questions", lessons: [0] });
  });
  it("mantém a tarefa de leitura no PDF e oferece vídeo como alternativa sem expandir trecho em uma playlist inteira", () => {
    const pdf = file("pdf", `${regular}/Aula 00`, "Apostila.pdf", "application/pdf");
    const video = file("video", `${regular}/Aula 00`, "Vídeo 01.mp4");
    const doc = { ...file("trail", `${root}/Trilha Regular`, "Trilha 00.pdf", "application/pdf"), steps: parseTrail("T AREFA 1\nPortuguês\nEstudo da aula 00, até o tópico indicado.\nLink: https://example.invalid/").steps, error: null };
    const result = organizeCatalog([pdf, video], [doc], { mode: "trail" });
    expect(result.topics).toHaveLength(1);
    expect(result.topics[0]?.files.find((f) => f.primary)?.file.drive_file_id).toBe("fixture_file_pdf");
    expect(result.topics[0]?.files.some((f) => !f.primary && f.file.drive_file_id === "fixture_file_video")).toBe(true);
  });
  const text = "TAREFA 1\nPortuguês\nEstudo da aula 02.\nTAREFA 2\nDireito Constitucional\nResolução de questões da aula 01.\nTAREFA 3\nPortuguês\nEstudo da aula 99.";
  it("extrai tarefas, disciplina, atividade e referência conservando instrução", () => {
    const result = parseTrail(text);
    expect(result.steps).toHaveLength(3);
    expect(result.steps[0]).toMatchObject({ number: 1, subject: "Português", lessons: [2], kind: "theory" });
    expect(result.steps[1]).toMatchObject({ subject: "Direito Constitucional", lessons: [1], kind: "questions" });
    expect(result.steps[0]?.instruction).toContain("Estudo da aula 02");
  });
  it("dá prioridade à trilha real e mantém referência não encontrada como barreira", () => {
    const doc = { ...file("trail", `${root}/Trilha Estratégica Regular`, "Trilha 00.pdf", "application/pdf"), steps: parseTrail(text).steps, error: null };
    const result = organizeCatalog([file("one", `${regular}/Aula 01`, "Vídeo 01.mp4"), file("two", `${regular}/Aula 02`, "Vídeo 01.mp4")], [doc], { mode: "trail" });
    expect(result.topics[0]?.files[0]?.file.drive_file_id).toBe("fixture_file_two");
    expect(result.topics[0]?.trail?.instruction).toContain("Estudo da aula 02");
    expect(result.unresolvedTasks).toHaveLength(2);
    expect(result.barrier).toBe(1);
  });
  it("não chama texto sem tarefas ou PDF sem texto de trilha interpretada", () => {
    expect(parseTrail("Introdução genérica").steps).toHaveLength(0);
    expect(parseTrail("").warnings.length).toBeGreaterThan(0);
  });
  it("recusa associar aula quando a tarefa não identifica matéria de forma única", () => {
    expect(parseTrail("TAREFA 1\nPortuguês e Informática\nEstudo da aula 01.").steps[0]?.subject).toBeNull();
  });
  it("agrupa trilhas em subpastas numeradas na mesma sequência e não bloqueia por guia introdutório", () => {
    const docs = [
      { ...file("guide", `${root}/Trilha Estratégica Regular`, "Instruções.pdf", "application/pdf"), steps: [], error: "no_tasks" },
      { ...file("t0", `${root}/Trilha Estratégica Regular/Trilha 00`, "Documento.pdf", "application/pdf"), steps: parseTrail("TAREFA 1\nPortuguês\nEstudo da aula 02.").steps, error: null },
      { ...file("t1", `${root}/Trilha Estratégica Regular/Trilha 01`, "Documento.pdf", "application/pdf"), steps: parseTrail("TAREFA 2\nPortuguês\nEstudo da aula 01.").steps, error: null },
    ];
    const result = organizeCatalog([file("a", `${regular}/Aula 01`, "Vídeo.mp4"), file("b", `${regular}/Aula 02`, "Vídeo.mp4"), ...docs], docs, { mode: "trail" });
    expect(result.folders).toHaveLength(1);
    expect(result.topics.map((t) => t.files[0]?.file.drive_file_id)).toEqual(["fixture_file_b", "fixture_file_a"]);
    expect(result.barrier).toBeNull();
  });
  it("reúne guias na família da trilha e não confunde tira-dúvidas de monitoria com trilha", () => {
    const guide = { ...file("guide", `${root}/INSS Trilha Estratégica Regular/Como utilizar a Trilha Estratégica - Comece por aqui!/PDFs`, "Apostila.pdf", "application/pdf"), steps: [], error: "no_tasks" };
    const trail = { ...file("trail", `${root}/INSS Trilha Estratégica Regular/Trilha 00/PDFs`, "Apostila.pdf", "application/pdf"), steps: parseTrail("TAREFA 1\nPortuguês\nEstudo da aula 01.").steps, error: null };
    const monitor = file("monitor", `${root}/INSS - Monitoria/Aula 02 - Tira-Dúvidas Trilha Estratégica/PDFs`, "Apostila.pdf", "application/pdf");
    const result = organizeCatalog([guide, trail, monitor, file("a", `${regular}/Aula 01`, "Vídeo.mp4")], [guide, trail], { mode: "trail" });
    expect(result.trailDocuments).toHaveLength(2);
    expect(result.folders).toHaveLength(1);
    expect(result.trailFolder).toBe(`${root}/INSS Trilha Estratégica Regular`);
    expect(result.topics).toHaveLength(1); expect(result.barrier).toBeNull();
  });
  it("distingue trilhas cujo arquivo se chama apenas Apostila.pdf", () => {
    const doc = file("t1", `${root}/INSS Trilha Estratégica Regular/Trilha 07 - Sequência original/PDFs`, "Apostila.pdf", "application/pdf");
    expect(trailDocumentLabel(doc)).toBe("Trilha 07 - Sequência original");
    expect(trailDocumentLabel({ ...doc, folder_path: `${root}/INSS Trilha Estratégica Regular/Trilha 07 - Estratégica p/ INSS/PDFs` })).toBe("Trilha 07 - Estratégica p/ INSS");
  });
  it("uma confirmação pontual resolve tarefa sem matéria reconhecível", () => {
    const doc = { ...file("trail", `${root}/Trilha Estratégica Regular`, "Trilha 00.pdf", "application/pdf"), steps: parseTrail("TAREFA 1\nConteúdo complementar\nEstudo da aula 01.").steps, error: null };
    const result = organizeCatalog([file("a", `${regular}/Aula 01`, "Vídeo.mp4")], [doc], { mode: "trail", taskFiles: { "fixture_file_trail:1": ["fixture_file_a"] } });
    expect(result.topics).toHaveLength(1); expect(result.barrier).toBeNull();
  });
  it("extrai listas completas de aulas e não interpreta referências em prosa como cabeçalhos", () => {
    const result = parseTrail("TAREFA 1\nPortuguês\nEstudo das aulas 01, 02 e 03. Depois revise a Tarefa 01.\nTAREFA 2\nPortuguês\nRevisão das aulas 04 a 06.");
    expect(result.steps).toHaveLength(2);
    expect(result.steps[0]?.lessons).toEqual([1, 2, 3]);
    expect(result.steps[1]?.lessons).toEqual([4, 5, 6]);
    expect(parseTrail("TAREFA 1\nPortuguês\nEstudo das aulas 00, 01 e 02.").steps[0]?.lessons).toEqual([0, 1, 2]);
  });
  it("sinaliza números de tarefa repetidos para não fundir instruções diferentes silenciosamente", () => {
    expect(parseTrail("TAREFA 1\nPortuguês\nEstudo da aula 01.\nTAREFA 1\nInformática\nEstudo da aula 02.").warnings.length).toBeGreaterThan(0);
  });
  it("mantém identidade de tarefa quando outra trilha anterior recebe novas tarefas", () => {
    const one = { ...file("t1", `${root}/Trilha Regular`, "Trilha 00.pdf", "application/pdf"), steps: parseTrail("TAREFA 1\nPortuguês\nEstudo da aula 01.").steps, error: null };
    const two = { ...file("t2", `${root}/Trilha Regular`, "Trilha 01.pdf", "application/pdf"), steps: parseTrail("TAREFA 1\nPortuguês\nResolução de questões das aulas 01 e 02.").steps, error: null };
    const files = [file("a", `${regular}/Aula 01`, "Vídeo.mp4"), file("b", `${regular}/Aula 02`, "Vídeo.mp4")];
    const before = organizeCatalog(files, [one, two], { mode: "trail" });
    const after = organizeCatalog(files, [{ ...one, steps: [...one.steps, { ...one.steps[0]!, number: 2 }] }, two], { mode: "trail" });
    const practice = before.topics.find((t) => t.kind === "questions")!;
    expect(practice.files).toHaveLength(2);
    expect(after.topics.find((t) => t.kind === "questions")?.key).toBe(practice.key);
  });
  it("não descarta aula só em PDF quando outra aula da mesma tarefa tem vídeos", () => {
    const doc = { ...file("t1", `${root}/Trilha Regular`, "Trilha 00.pdf", "application/pdf"), steps: parseTrail("TAREFA 1\nPortuguês\nEstudo das aulas 01 e 02.").steps, error: null };
    const result = organizeCatalog([file("video", `${regular}/Aula 01`, "Vídeo.mp4"), file("pdf", `${regular}/Aula 02`, "Aula 02.pdf", "application/pdf")], [doc], { mode: "trail" });
    expect(result.topics.map((t) => t.files[0]?.file.drive_file_id)).toEqual(["fixture_file_video", "fixture_file_pdf"]);
  });
  it("uma tarefa longa mantém todas as partes antes da tarefa seguinte", () => {
    const doc = { ...file("t1", `${root}/Trilha Regular`, "Trilha 00.pdf", "application/pdf"), steps: parseTrail("TAREFA 1\nPortuguês\nEstudo da aula 01.\nTAREFA 2\nPortuguês\nEstudo da aula 02.").steps, error: null };
    const videos = Array.from({ length: 101 }, (_, i) => file(`p${i}`, `${regular}/Aula 01`, `Vídeo ${i}.mp4`));
    const result = organizeCatalog([...videos, file("next", `${regular}/Aula 02`, "Vídeo.mp4")], [doc], { mode: "trail" });
    expect(Math.max(...result.topics.filter((t) => t.trail?.task === 1).map((t) => t.trail!.order))).toBeLessThan(result.topics.find((t) => t.trail?.task === 2)!.trail!.order);
  });
});
