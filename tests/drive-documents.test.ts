import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { fetchDriveDocument, assertDriveSnapshot } from "../src/server/drive/google";
import { extractDocumentText } from "../src/server/drive/documents";
describe("leitura autorizada de documentos", () => {
  it("recusa trecho de arquivo alterado ou movido para fora da raiz autorizada", async () => {
    const expected = { rootId: "fixture_root_001", modifiedAt: "2026-11-29T00:00:00Z" };
    await expect(assertDriveSnapshot("token", "fixture_doc_001", null, expected, async () => Response.json({ id: "fixture_doc_001", parents: [expected.rootId], modifiedTime: "2026-11-30T00:00:00Z" }))).rejects.toMatchObject({ code: "invalid_metadata" });
    let calls = 0;
    await expect(assertDriveSnapshot("token", "fixture_doc_001", null, expected, async () => { calls++; return Response.json(calls === 1 ? { id: "fixture_doc_001", parents: ["outside_folder"], modifiedTime: expected.modifiedAt } : { id: "outside_folder", parents: [] }); })).rejects.toMatchObject({ code: "inaccessible" });
    await expect(assertDriveSnapshot("token", "fixture_doc_001", null, expected, async () => Response.json({ id: "fixture_doc_001", parents: [expected.rootId], modifiedTime: expected.modifiedAt }))).resolves.toBeUndefined();
  });
  it("permite amostra de uma apostila longa sem extrair todas as páginas", async () => {
    const objects = ["<< /Type /Catalog /Pages 2 0 R >>", `<< /Type /Pages /Kids [${Array.from({ length: 101 }, (_, i) => `${5 + i} 0 R`).join(" ")}] /Count 101 >>`, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>"];
    const stream = "BT /F1 12 Tf 20 150 Td (Authorized excerpt) Tj ET";
    objects.push(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    for (let i = 0; i < 101; i++) objects.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Resources << /Font << /F1 3 0 R >> >> /Contents 4 0 R >>");
    let pdf = "%PDF-1.4\n"; const offsets = [0];
    objects.forEach((o, i) => { offsets.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const xref = pdf.length;
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.slice(1).map((n) => `${String(n).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
    const document = { mimeType: "application/pdf", bytes: new TextEncoder().encode(pdf) };
    await expect(extractDocumentText(document)).rejects.toMatchObject({ code: "invalid_metadata" });
    const text = await extractDocumentText(document, { excerpt: true });
    expect(text.match(/Authorized excerpt/g)).toHaveLength(6);
  });
  it("confere permissão e não baixa documentos bloqueados", async () => {
    let calls = 0;
    await expect(fetchDriveDocument("token", "fixture_document_01", null, async () => { calls++; return Response.json({ id: "fixture_document_01", mimeType: "application/pdf", capabilities: { canDownload: false } }); })).rejects.toMatchObject({ code: "inaccessible" });
    expect(calls).toBe(1);
  });
  it("exporta Google Docs somente como texto, sem seguir URLs do documento", async () => {
    const calls: URL[] = [];
    const result = await fetchDriveDocument("token", "fixture_document_01", "key_123", async (url, init) => {
      calls.push(new URL(String(url)));
      expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer token");
      return calls.length === 1 ? Response.json({ id: "fixture_document_01", mimeType: "application/vnd.google-apps.document", capabilities: { canDownload: true } }) : new Response("TAREFA 1\nPortuguês\nEstudo da aula 01.");
    });
    expect(calls[1]?.pathname).toMatch(/\/export$/);
    expect(calls[1]?.searchParams.get("mimeType")).toBe("text/plain");
    expect(await extractDocumentText(result)).toContain("TAREFA 1");
  });
  it("recusa arquivos grandes antes de baixar e não lê vídeos", async () => {
    for (const metadata of [{ mimeType: "video/mp4", capabilities: { canDownload: true } }, { mimeType: "application/pdf", size: "999999999", capabilities: { canDownload: true } }]) {
      await expect(fetchDriveDocument("token", "fixture_document_01", null, async () => Response.json({ id: "fixture_document_01", ...metadata }))).rejects.toMatchObject({ code: "invalid_metadata" });
    }
  });
  it("extrai texto de um PDF real mínimo sem executar ações do documento", async () => {
    const stream = "BT /F1 12 Tf 20 150 Td (TAREFA 1) Tj 0 -20 Td (Portugues) Tj 0 -20 Td (Estudo da aula 01.) Tj ET";
    const objects = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>", "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>", "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>", `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`];
    let pdf = "%PDF-1.4\n"; const offsets = [0];
    objects.forEach((o, i) => { offsets.push(pdf.length); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const xref = pdf.length;
    pdf += `xref\n0 6\n0000000000 65535 f \n${offsets.slice(1).map((n) => `${String(n).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
    const text = await extractDocumentText({ mimeType: "application/pdf", bytes: new TextEncoder().encode(pdf) });
    expect(text).toContain("TAREFA 1"); expect(text).toContain("Estudo da aula 01");
  });
});
