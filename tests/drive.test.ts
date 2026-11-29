import { describe, expect, it } from "vitest";
import { parseDriveFolder, advanceScan, initialScan, normalizeDriveFile, type DriveFile } from "../src/domain/drive";
import { encryptSecret, decryptSecret, createOAuthRequest, validateOAuthState } from "../src/server/drive/crypto";
import { getDriveConfig } from "../src/server/drive/config";

const root = "1234567890_root";
const key = "ab".repeat(32);
const config = { GOOGLE_CLIENT_ID: "client.apps.googleusercontent.com", GOOGLE_CLIENT_SECRET: "test-secret", TOKEN_ENCRYPTION_KEY: key, SUPABASE_SERVICE_ROLE_KEY: "sb_secret_test", APP_URL: "http://localhost:3000", GOOGLE_REDIRECT_URI: "http://localhost:3000/api/drive/callback" };
describe("configuração e pasta", () => {
  it("aceita somente callback fixo, chave privada e origem segura", () => {
    expect(getDriveConfig(config)).not.toBeNull();
    expect(getDriveConfig({ ...config, APP_URL: "http://example.com" })).toBeNull();
    expect(getDriveConfig({ ...config, SUPABASE_SERVICE_ROLE_KEY: "sb_publishable_public" })).toBeNull();
    expect(getDriveConfig({ ...config, GOOGLE_REDIRECT_URI: "https://evil.example/callback" })).toBeNull();
  });
  it("aceita ID e URL de pasta com resource key", () => {
    expect(parseDriveFolder(root)).toEqual({ id: root, resourceKey: null });
    expect(parseDriveFolder(`https://drive.google.com/drive/u/0/folders/${root}?resourcekey=key_123`)).toEqual({ id: root, resourceKey: "key_123" });
  });
  it.each(["https://evil.example/drive/folders/1234567890", "javascript:alert(1)", "abc' or true", "root"])("recusa pasta inválida %s", (value) => { expect(() => parseDriveFolder(value)).toThrow(); });
});
describe("segredos e OAuth", () => {
  it("cifra sem texto aberto e vincula o envelope ao usuário", () => {
    const encrypted = encryptSecret("token-privado", key, "refresh:user-a");
    expect(encrypted).not.toContain("token-privado");
    expect(decryptSecret(encrypted, key, "refresh:user-a")).toBe("token-privado");
    expect(() => decryptSecret(encrypted, key, "refresh:user-b")).toThrow();
    expect(() => decryptSecret(encrypted.slice(0, -3) + "xyz", key, "refresh:user-a")).toThrow();
  });
  it("pede somente leitura para metadados e documentos com state e PKCE", () => {
    const oauth = createOAuthRequest(getDriveConfig(config)!, "user-a", 1000);
    const url = new URL(oauth.url);
    expect(url.searchParams.get("scope")?.split(" ")).toEqual(["https://www.googleapis.com/auth/drive.metadata.readonly", "https://www.googleapis.com/auth/drive.readonly"]);
    expect(url.searchParams.get("access_type")).toBe("offline");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(validateOAuthState(oauth.cookie, url.searchParams.get("state")!, "user-a", key, 2000).verifier.length).toBeGreaterThan(40);
    expect(() => validateOAuthState(oauth.cookie, "wrong", "user-a", key, 2000)).toThrow();
    expect(() => validateOAuthState(oauth.cookie, oauth.state, "user-b", key, 2000)).toThrow();
    expect(() => validateOAuthState(oauth.cookie, oauth.state, "user-a", key, 1000 + 601000)).toThrow();
  });
});
describe("catálogo paginado", () => {
  it("chega a uma aula sem percorrer antes centenas de pastas irmãs", () => {
    const folder = (id: string): DriveFile => ({ id, name: id, mimeType: "application/vnd.google-apps.folder" });
    const first = advanceScan(initialScan(root, "Geral", null), { files: Array.from({ length: 100 }, (_, index) => folder(`fixture_branch_${index}`)) });
    const second = advanceScan(first.cursor, { files: [folder("fixture_lesson_folder")] });
    expect(second.cursor.queue[0]?.id).toBe("fixture_lesson_folder");
    const third = advanceScan(second.cursor, { files: [{ id: "fixture_real_video", name: "Aula.mp4", mimeType: "video/mp4" }] });
    expect(third.files).toHaveLength(1);
    expect(third.cursor.seen).toContain("fixture_real_video");
    expect(first.cursor.seen).toHaveLength(0);
  });
  it("prioriza a pasta mais profunda também ao retomar fila antiga sem perder paginação", () => {
    const cursor = initialScan(root, "Geral", null);
    cursor.queue.push({ id: "fixture_shallow", path: "Geral/A", depth: 1, resourceKey: null, pageToken: null }, { id: "fixture_deepest", path: "Geral/A/B", depth: 2, resourceKey: null, pageToken: null });
    cursor.visited.push("fixture_shallow", "fixture_deepest");
    const paginated = advanceScan(cursor, { files: [], nextPageToken: "next" });
    expect(paginated.cursor.queue[0]?.id).toBe(root);
    expect(paginated.cursor.queue[0]?.pageToken).toBe("next");
    const finished = advanceScan(paginated.cursor, { files: [] });
    expect(finished.cursor.queue[0]?.id).toBe("fixture_deepest");
    expect(finished.cursor.queue.some((f) => f.id === "fixture_shallow")).toBe(true);
  });
  it("mantém página vazia que ainda possui próximo token", () => {
    const step = advanceScan(initialScan(root, "Curso", null), { files: [], nextPageToken: "page-2" });
    expect(step.cursor.queue[0]?.pageToken).toBe("page-2");
    expect(step.status).toBe("syncing");
  });
  it("deduplica por ID e ignora atalhos sem atravessar para fora da raiz", () => {
    const file: DriveFile = { id: "1234567890_file", name: "Aula real.pdf", mimeType: "application/pdf", webViewLink: "https://drive.google.com/file/d/1234567890_file/view" };
    const step = advanceScan(initialScan(root, "Curso", null), { files: [file, file, { id: "1234567890_shortcut", name: "Atalho", mimeType: "application/vnd.google-apps.shortcut", shortcutDetails: { targetId: "outside_root", targetMimeType: "application/vnd.google-apps.folder" } }] });
    expect(step.files).toHaveLength(1);
    expect(step.cursor.skippedShortcuts).toBe(1);
    expect(step.status).toBe("ready");
  });
  it("não inventa duração ausente e preserva nomes reais", () => {
    expect(normalizeDriveFile({ id: "1234567890_file", name: "Documento", mimeType: "application/pdf" }, "Curso").duration_seconds).toBeNull();
    expect(normalizeDriveFile({ id: "1234567890_file", name: "Aula", mimeType: "video/mp4", videoMediaMetadata: { durationMillis: "90000" } }, "Curso").duration_seconds).toBe(90);
  });
  it("marca busca incompleta como parcial sem fingir conclusão", () => { expect(advanceScan(initialScan(root, "Curso", null), { files: [], incompleteSearch: true }).status).toBe("partial"); });
  it("mantém limites de profundidade e tamanho como resultado parcial", () => {
    const deep = initialScan(root, "Curso", null);
    deep.queue[0]!.depth = 12;
    expect(advanceScan(deep, { files: [{ id: "1234567890_folder", name: "Mais", mimeType: "application/vnd.google-apps.folder" }] }).status).toBe("partial");
    const full = initialScan(root, "Curso", null);
    full.seen = Array.from({ length: 49999 }, (_, index) => `1234567890_${index}`);
    const result = advanceScan(full, { files: [{ id: "1234567890_extra", name: "Extra", mimeType: "application/pdf" }] });
    expect(result.status).toBe("partial");
    expect(result.files).toHaveLength(0);
    expect(full.partial).toBe(false);
  });
  it("permite catalogar a pasta geral com mais de cinco mil nós", () => {
    const cursor = initialScan(root, "Geral", null);
    cursor.seen = Array.from({ length: 5000 }, (_, index) => `1234567890_${index}`);
    expect(advanceScan(cursor, { files: [{ id: "1234567890_extra", name: "Extra", mimeType: "application/pdf" }] }).status).toBe("ready");
  });
  it("substitui links muito longos ou com porta não padrão por abertura segura", () => {
    for (const webViewLink of [`https://drive.google.com/open?data=${"x".repeat(2200)}`, "https://drive.google.com:444/file/view"]) {
      const file = normalizeDriveFile({ id: "1234567890_file", name: "Real", mimeType: "application/pdf", webViewLink, resourceKey: "key_123" }, "Curso");
      expect(file.url).toBe("https://drive.google.com/open?id=1234567890_file&resourcekey=key_123");
    }
  });
});
