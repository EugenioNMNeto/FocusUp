import { describe, expect, it } from "vitest";
import { preparationSaveFailure } from "../src/domain/preparation-failure";

describe("erro seguro ao salvar roteiro", () => {
  it("identifica timeout sem culpar credenciais nem perder leitura", () => {
    const message = preparationSaveFailure("57014");
    expect(message).toContain("tempo limite");
    expect(message).toContain("57014");
    expect(message).toContain("leitura");
    expect(message).not.toContain("chave");
  });
  it("distingue integridade, autorização e migração ausente", () => {
    expect(preparationSaveFailure("23514")).toContain("validação");
    expect(preparationSaveFailure("23505")).toContain("conflito");
    expect(preparationSaveFailure("42501")).toContain("permissão");
    expect(preparationSaveFailure("PGRST202")).toContain("migrações");
  });
  it("não reflete mensagem, conteúdo ou código arbitrário do servidor", () => {
    expect(preparationSaveFailure("secret@example.invalid")).not.toContain("secret");
    expect(preparationSaveFailure(undefined)).toContain("indisponível");
  });
});
