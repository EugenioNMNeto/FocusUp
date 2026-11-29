import { describe, expect, it } from "vitest";
import { reconcileFields } from "../src/lib/form-fields";

describe("reconciliação após salvar", () => {
  it("atualiza fonte principal alterada por outro formulário", () => {
    expect(reconcileFields({ id: "a", is_primary: true, title: "A" }, { id: "a", is_primary: true, title: "A" }, { id: "a", is_primary: false, title: "A" }).is_primary).toBe(false);
  });
  it("preserva edição ainda não enviada e atualiza campos não editados", () => {
    expect(reconcileFields({ title: "Rascunho", is_primary: true }, { title: "Anterior", is_primary: true }, { title: "Anterior", is_primary: false })).toEqual({ title: "Rascunho", is_primary: false });
  });
  it("mantém o ID do cadastro para repetição segura do envio", () => {
    expect(reconcileFields({ id: "original", title: "Novo" }, { id: "original", title: "" }, { id: "novo-render", title: "" })).toEqual({ id: "original", title: "Novo" });
  });
});
