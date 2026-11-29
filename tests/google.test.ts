import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { exchangeCode, fetchDrivePage, getDriveFolder, refreshAccess } from "../src/server/drive/google";
import { getDriveConfig } from "../src/server/drive/config";
const config = getDriveConfig({ GOOGLE_CLIENT_ID: "client.apps.googleusercontent.com", GOOGLE_CLIENT_SECRET: "secret", TOKEN_ENCRYPTION_KEY: "ab".repeat(32), SUPABASE_SERVICE_ROLE_KEY: "sb_secret_test", APP_URL: "http://localhost:3000", GOOGLE_REDIRECT_URI: "http://localhost:3000/api/drive/callback" })!;
describe("fronteira HTTP Google", () => {
  it("troca código usando POST com PKCE e não põe segredos na URL", async () => {
    const calls: { url: string; method?: string; body: string }[] = [];
    const result = await exchangeCode(config, "code", "verifier", async (url, init) => {
      calls.push({ url: String(url), method: init?.method, body: String(init?.body) });
      return Response.json({ access_token: "access", refresh_token: "refresh", expires_in: 3600, token_type: "Bearer" });
    });
    expect(calls[0]?.url).toBe("https://oauth2.googleapis.com/token");
    expect(calls[0]?.method).toBe("POST");
    expect(new URLSearchParams(calls[0]?.body).get("code_verifier")).toBe("verifier");
    expect(result.refresh_token).toBe("refresh");
  });
  it("trata revogação como reconexão e não imprime resposta do Google", async () => {
    await expect(refreshAccess(config, "refresh", async () => Response.json({ error: "invalid_grant", error_description: "sensitive diagnostic" }, { status: 400 }))).rejects.toMatchObject({ code: "needs_reconnect", message: "needs_reconnect" });
  });
  it("lista só metadados da pasta com paginação e shared drives", async () => {
    const result = await fetchDrivePage("access", { id: "1234567890_folder", path: "Curso", depth: 0, resourceKey: "key", pageToken: "page-2" }, async (value, init) => {
      const url = new URL(String(value));
      expect(url.origin).toBe("https://www.googleapis.com");
      expect(url.searchParams.get("q")).toBe("'1234567890_folder' in parents and trashed = false");
      expect(url.searchParams.get("pageToken")).toBe("page-2");
      expect(url.searchParams.get("supportsAllDrives")).toBe("true");
      expect(new Headers(init?.headers).get("X-Goog-Drive-Resource-Keys")).toBe("1234567890_folder/key");
      expect(init?.method ?? "GET").toBe("GET");
      expect(url.searchParams.has("alt")).toBe(false);
      return Response.json({ files: [], nextPageToken: "page-3" });
    });
    expect(result.nextPageToken).toBe("page-3");
  });
  it("tenta novamente quota e erro temporário, com limite", async () => {
    let calls = 0;
    const result = await fetchDrivePage("access", { id: "1234567890_folder", path: "Curso", depth: 0, resourceKey: null, pageToken: null }, async () => {
      calls++; return calls === 1 ? Response.json({}, { status: 429 }) : Response.json({ files: [] });
    });
    expect(calls).toBe(2); expect(result.files).toEqual([]);
  });
  it("pasta sem acesso não vira catálogo vazio concluído", async () => {
    await expect(getDriveFolder("access", { id: "1234567890_folder", resourceKey: null }, async () => Response.json({}, { status: 404 }))).rejects.toMatchObject({ code: "inaccessible" });
  });
});
