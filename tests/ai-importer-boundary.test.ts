import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({ connection: vi.fn(), rpc: vi.fn(), user: vi.fn(), snapshot: vi.fn(), document: vi.fn(), extract: vi.fn() }));
vi.mock("../src/server/drive/store", () => ({ readConnection: mocks.connection, createDriveBackendClient: () => ({ rpc: mocks.rpc }) }));
vi.mock("../src/server/drive/service", () => ({ withAccess: async (_user: string, _connection: unknown, operation: (token: string) => Promise<unknown>) => operation("fixture-token") }));
vi.mock("../src/server/drive/google", () => ({ assertDriveSnapshot: mocks.snapshot, fetchDriveDocument: mocks.document }));
vi.mock("../src/server/drive/documents", () => ({ extractDocumentText: mocks.extract }));
vi.mock("@supabase/supabase-js", () => ({ createClient: () => ({ auth: { getUser: mocks.user } }) }));
import { importerCommit, importerSource } from "../src/server/ai-importer";
import { POST } from "../src/app/api/ai-importer/route";
import type { SupabaseClient } from "@supabase/supabase-js";
const key = "ab".repeat(32), userId = "fixture-user-a";
const input = { fileId: "fixture_video_001", title: "Ortografia.mp4", path: "Curso/Português/Aula 00 - Ortografia", mimeType: "video/mp4", modifiedAt: null, text: "" };
function commit() {
  const ticket = { rootId: "fixture_root_001", connectionId: "10000000-0000-4000-8000-000000000001", runId: "20000000-0000-4000-8000-000000000001", expires: Date.now() + 10000 };
  const signature = createHmac("sha256", key).update("focusup-ai-source-v1\n" + JSON.stringify({ userId, ...ticket, input })).digest("hex");
  return { input, ticket: { ...ticket, signature }, hash: "a".repeat(64), model: "qwen3:8b", digest: "fixture-digest", version: "fixture-v1", origin: "ollama", result: null, error: "classification_failed" };
}
beforeEach(() => { vi.clearAllMocks(); vi.stubEnv("TOKEN_ENCRYPTION_KEY", key); vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://fixture.supabase.co"); vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "sb_publishable_fixture"); });
describe("fronteira autenticada do processador", () => {
  it("não emite ticket se a fonte mudar durante a leitura, mesmo com extração permitida", async () => {
    const data = commit();
    mocks.connection.mockResolvedValue({ root_folder_id: data.ticket.rootId, connection_id: data.ticket.connectionId, run_id: data.ticket.runId, sync_status: "ready", scopes: ["https://www.googleapis.com/auth/drive.readonly"] });
    const file = { drive_file_id: input.fileId, title: "Apostila.pdf", folder_path: input.path, mime_type: "application/pdf", modified_at: "2026-11-29T00:00:00Z", url: "https://drive.google.com/open?id=fixture_video_001" };
    const chain = { select: () => chain, eq: () => chain, maybeSingle: async () => ({ data: file, error: null }) };
    const client = { from: () => chain } as unknown as SupabaseClient;
    mocks.snapshot.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("source_changed"));
    mocks.document.mockResolvedValue({ mimeType: "application/pdf", bytes: new Uint8Array() });
    mocks.extract.mockResolvedValue("Trecho autorizado");
    await expect(importerSource(client, userId, input.fileId)).rejects.toThrow("source_changed");
  });
  it("nega acesso anônimo e Bearer inválido antes de consultar catálogo", async () => {
    expect((await POST(new Request("http://localhost/api/ai-importer", { method: "POST" }))).status).toBe(401);
    mocks.user.mockResolvedValue({ data: { user: null }, error: { code: "invalid" } });
    expect((await POST(new Request("http://localhost/api/ai-importer", { method: "POST", headers: { Authorization: "Bearer " + "x".repeat(30) }, body: '{"action":"sample","limit":5}' }))).status).toBe(401);
    expect(mocks.connection).not.toHaveBeenCalled();
  });
  it("distingue Auth indisponível de sessão rejeitada sem expor detalhes", async () => {
    mocks.user.mockResolvedValue({ data: { user: null }, error: { status: 0, message: "private transport detail" } });
    const response = await POST(new Request("http://localhost/api/ai-importer", { method: "POST", headers: { Authorization: "Bearer " + "x".repeat(30) }, body: '{"action":"sample","limit":5}' }));
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "authentication_unavailable" });
    expect(mocks.connection).not.toHaveBeenCalled();
  });
  it("recusa alteração do texto, do titular e ticket expirado antes de persistir", async () => {
    const client = { rpc: mocks.rpc } as unknown as SupabaseClient;
    const changed = commit(); changed.input = { ...input, text: "inventado" };
    await expect(importerCommit(client, userId, changed)).rejects.toThrow("source_ticket_invalid");
    await expect(importerCommit(client, "outra-conta", commit())).rejects.toThrow("source_ticket_invalid");
    const expired = commit(); expired.ticket.expires = 0;
    await expect(importerCommit(client, userId, expired)).rejects.toThrow();
    expect(mocks.rpc).not.toHaveBeenCalled(); expect(mocks.connection).not.toHaveBeenCalled();
  });
  it("reconfere geração/raiz antes de aceitar saída e grava com credencial comum", async () => {
    const data = commit(), client = { rpc: mocks.rpc } as unknown as SupabaseClient;
    mocks.connection.mockResolvedValue({ root_folder_id: data.ticket.rootId, connection_id: data.ticket.connectionId, run_id: data.ticket.runId, sync_status: "ready" });
    mocks.rpc.mockResolvedValue({ error: null });
    expect(await importerCommit(client, userId, data)).toEqual({ saved: true });
    expect(mocks.rpc.mock.calls[0]?.[1]).toMatchObject({ p_user_id: userId, p_connection_id: data.ticket.connectionId, p_run_id: data.ticket.runId });
    mocks.connection.mockResolvedValue({ root_folder_id: data.ticket.rootId, connection_id: data.ticket.connectionId, run_id: "changed", sync_status: "ready" });
    await expect(importerCommit(client, userId, data)).rejects.toThrow("source_changed");
    expect(mocks.rpc).toHaveBeenCalledOnce();
  });
});
