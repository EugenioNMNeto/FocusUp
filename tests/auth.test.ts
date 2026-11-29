import { describe, expect, it } from "vitest";
import { credentialsSchema } from "../src/server/validation/auth";
import { getSupabaseConfig } from "../src/server/supabase/config";

describe("credenciais", () => {
  it("normaliza o e-mail sem modificar a senha", () => {
    expect(credentialsSchema.parse({ email: "  Pessoa@Example.COM  ", password: " senha com espaços " }))
      .toEqual({ email: "pessoa@example.com", password: " senha com espaços " });
  });

  it.each(["", "sem-arroba", "pessoa@", "<script>@example.com"])("rejeita e-mail inválido %s", (email) => {
    expect(credentialsSchema.safeParse({ email, password: "senha" }).success).toBe(false);
  });

  it.each(["", "a".repeat(4097), null, 123])("rejeita senha inválida", (password) => {
    expect(credentialsSchema.safeParse({ email: "pessoa@example.com", password }).success).toBe(false);
  });
});

describe("configuração Supabase", () => {
  it("recusa configuração ausente ou incompleta", () => {
    expect(getSupabaseConfig({})).toBeNull();
    expect(getSupabaseConfig({ NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co" })).toBeNull();
  });

  it.each(["javascript:alert(1)", "http://example.supabase.co", "https://user:password@example.com"])("recusa endpoint inseguro %s", (url) => {
    expect(getSupabaseConfig({ NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: "public-key" })).toBeNull();
  });

  it("aceita endpoint HTTPS e chave pública", () => {
    expect(getSupabaseConfig({ NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: "public-key" }))
      .toEqual({ url: "https://example.supabase.co", key: "public-key" });
  });

  it("aceita HTTP somente para Supabase local", () => {
    expect(getSupabaseConfig({ NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321", NEXT_PUBLIC_SUPABASE_ANON_KEY: "local-public-key" }))
      .toEqual({ url: "http://127.0.0.1:54321", key: "local-public-key" });
  });

  it("recusa chave privilegiada configurada por engano", () => {
    expect(getSupabaseConfig({ NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: "sb_secret_nao-publicar" })).toBeNull();
    const payload = Buffer.from(JSON.stringify({ role: "service_role" })).toString("base64url");
    expect(getSupabaseConfig({ NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co", NEXT_PUBLIC_SUPABASE_ANON_KEY: `header.${payload}.signature` })).toBeNull();
  });
});
