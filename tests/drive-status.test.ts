import { describe, expect, it } from "vitest";
import { describeDriveSync } from "../src/domain/drive-status";
describe("estado visível da catalogação", () => {
  it("distingue pasta confirmada, trabalho ativo e conclusão persistida", () => {
    expect(describeDriveSync("syncing", false).title).toBe("Pasta confirmada · catalogação pendente");
    expect(describeDriveSync("syncing", true).title).toBe("Lendo arquivos e subpastas do Drive");
    expect(describeDriveSync("ready", false).title).toBe("Catalogação concluída");
    expect(describeDriveSync("ready", false).detail).toContain("Organização automática");
  });
  it("não apresenta erro, revogação ou limite como catálogo concluído", () => {
    for (const status of ["error", "partial", "needs_reconnect", "disconnecting"]) expect(describeDriveSync(status, false).title).not.toBe("Catalogação concluída");
    expect(describeDriveSync("error", false).detail).toContain("retomar");
    expect(describeDriveSync("needs_reconnect", false).detail).toContain("Reconecte");
  });
});
