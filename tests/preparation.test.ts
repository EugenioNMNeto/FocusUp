import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({ job: null as Record<string, unknown> | null, user: { id: "user-a" }, rpc: vi.fn(), connection: vi.fn(), scan: vi.fn(), study: vi.fn(), organization: vi.fn(), analyze: vi.fn(), apply: vi.fn(), client: vi.fn() }));
vi.mock("../src/server/auth", () => ({ requireUser: async () => mocks.user }));
vi.mock("../src/server/drive/config", () => ({ getDriveConfig: () => ({ encryptionKey: "ab".repeat(32), appUrl: "http://localhost:3000" }) }));
vi.mock("../src/server/drive/store", () => ({ readConnection: mocks.connection, DriveStoreError: class extends Error { constructor(public code: string) { super(code); } } }));
vi.mock("../src/server/drive/service", () => ({ scanStep: mocks.scan, beginScan: vi.fn(), publicConnection: () => ({ seen: 2, pendingFolders: 3 }), driveMessage: (error: Error) => error.message }));
vi.mock("../src/server/study-data", () => ({ getStudyData: mocks.study }));
vi.mock("../src/server/drive/organization", () => ({ getOrganizationData: mocks.organization, analyzeTrailDocument: mocks.analyze, applyOrganization: mocks.apply }));
vi.mock("../src/server/supabase/server", () => ({ createClient: mocks.client }));
import { processPreparation, markPreparationConsent, getPreparationProgress } from "../src/server/drive/preparation";
const id = "11111111-1111-4111-8111-111111111111", connectionId = "22222222-2222-4222-8222-222222222222", runId = "33333333-3333-4333-8333-333333333333";
const root = "fixture_root_001";
function setJob(overrides: Record<string, unknown> = {}) { mocks.job = { id, root_id: root, resource_key: null, status: "active", created_at: new Date().toISOString(), consent_attempted: false, connection_id: connectionId, expected_run_id: runId, initial_root_id: root, initialized: true, ...overrides }; }
beforeEach(() => {
  vi.clearAllMocks(); mocks.user.id = "user-a";
  mocks.connection.mockResolvedValue({ connection_id: connectionId, root_folder_id: root, run_id: runId, sync_status: "ready", scopes: ["https://www.googleapis.com/auth/drive.readonly"] });
  mocks.study.mockResolvedValue({ ready: true, topics: [] });
  mocks.rpc.mockImplementation(async (_name, args) => {
    if (args.p_operation === "read") return { data: mocks.user.id === "user-a" ? mocks.job : null, error: null };
    if (args.p_id !== mocks.job?.id) return { data: null, error: { code: "40001" } };
    if (args.p_operation === "consent") mocks.job!.consent_attempted = true;
    if (args.p_operation === "apply") mocks.job!.status = "ready";
    return { data: mocks.job, error: null };
  });
  mocks.client.mockResolvedValue({ rpc: mocks.rpc, from: () => ({ select: () => ({ eq: async () => ({ data: [{ weekday: 1 }], error: null }) }) }) });
  mocks.apply.mockImplementation(async (_choices, options) => { await options.commit([]); return { topics: 1 }; });
  setJob();
});
describe("preparação automática autenticada", () => {
  it("recupera contadores e informa salvamento antes de começar a gravação", async () => {
    const doc = { drive_file_id: "fixture_trilha_01", title: "Trilha 00.pdf", folder_path: "Geral/Trilha Regular", mime_type: "application/pdf", url: "https://example.invalid/doc", duration_seconds: null, modified_at: null, steps: [{ number: 1, subject: "Português", kind: "theory", lessons: [0], instruction: "Estudo da aula 00" }], error: null };
    mocks.organization.mockResolvedValue({ ready: true, complete: true, files: [doc], documents: [doc], rootId: root });
    expect(await getPreparationProgress(id)).toMatchObject({ stage: "applying", documentsCompleted: 1, documentsTotal: 1, tasksFound: 1 });
    expect(mocks.apply).not.toHaveBeenCalled(); expect(mocks.analyze).not.toHaveBeenCalled();
    setJob({ status: "paused" });
    expect(await getPreparationProgress(id)).toMatchObject({ stage: "paused", documentsCompleted: 1, documentsTotal: 1 });
  });
  it("não lê conexão nem aplica dados de pedido ausente, antigo ou de outra conta", async () => {
    mocks.user.id = "user-b";
    expect((await processPreparation(id)).stage).toBe("error"); expect(mocks.connection).not.toHaveBeenCalled();
    mocks.user.id = "user-a";
    expect((await processPreparation("outro")).stage).toBe("error"); expect(mocks.connection).not.toHaveBeenCalled();
  });
  it("pede consentimento uma vez e não entra em loop se a leitura não for concedida", async () => {
    mocks.connection.mockResolvedValue({ connection_id: connectionId, scopes: [], sync_status: "ready" });
    expect(await processPreparation(id)).toMatchObject({ stage: "consent", autoConsent: true });
    await markPreparationConsent("user-a");
    expect(await processPreparation(id)).toMatchObject({ stage: "consent", autoConsent: false });
    expect(mocks.analyze).not.toHaveBeenCalled();
  });
  it("não executa geração antiga depois de trocar a conexão", async () => {
    mocks.connection.mockResolvedValue({ connection_id: runId, scopes: ["https://www.googleapis.com/auth/drive.readonly"] });
    expect((await processPreparation(id)).stage).toBe("error"); expect(mocks.scan).not.toHaveBeenCalled(); expect(mocks.apply).not.toHaveBeenCalled();
  });
  it("respeita pausa e conclusão sem reiniciar trabalho", async () => {
    for (const status of ["paused", "ready"] as const) { setJob({ status }); expect((await processPreparation(id)).stage).toBe(status); }
    expect(mocks.connection).not.toHaveBeenCalled();
  });
  it("encadeia leitura e aplicação automática sem escolha manual de curso", async () => {
    const file = { drive_file_id: "fixture_video_01", title: "Vídeo 01.mp4", folder_path: "Geral/Português/Aula 01", mime_type: "video/mp4", url: "https://drive.google.com/open?id=fixture_video_01", duration_seconds: null, modified_at: null };
    const doc = { ...file, drive_file_id: "fixture_trilha_01", title: "Trilha 00.pdf", folder_path: "Geral/Trilha Regular", mime_type: "application/pdf", url: "https://drive.google.com/open?id=fixture_trilha_01", steps: [{ number: 1, subject: "Português", kind: "theory", lessons: [1], instruction: "Estudo da aula 01." }], error: null };
    let analyzed = false;
    mocks.organization.mockImplementation(async () => ({ ready: true, complete: true, files: [file, doc], documents: analyzed ? [doc] : [], rootId: root }));
    mocks.analyze.mockImplementation(async () => { analyzed = true; return { tasks: 1, steps: doc.steps, error: null }; });
    expect(await processPreparation(id)).toMatchObject({ stage: "analysis", documentsCompleted: 1, documentsTotal: 1, tasksFound: 1, documentsWithWarnings: 0 });
    expect((await processPreparation(id)).stage).toBe("ready");
    expect(mocks.apply).toHaveBeenCalledOnce();
    expect(mocks.apply.mock.calls[0]?.[0]).toMatchObject({ mode: "trail", courses: expect.any(Object) });
    expect((await processPreparation(id)).stage).toBe("ready"); expect(mocks.apply).toHaveBeenCalledOnce();
  });
});
