import { describe, expect, it, vi } from "vitest";
import { processItem } from "../scripts/ai-importer/processing";
describe("retomada e falhas individuais", () => {
  it("registra falha de leitura mesmo antes de receber metadados", async () => {
    const value = await processItem("fixture_source_01", { load: async () => { throw new Error("source_unavailable"); }, classify: async () => "result", save: async () => {} });
    expect(value).toMatchObject({ fileId: "fixture_source_01", stage: "source", error: "source_unavailable" });
  });
  it("não sobrescreve acerto com erro quando a resposta de commit se perde", async () => {
    const save = vi.fn(async () => { throw new Error("connection_lost"); });
    const value = await processItem("fixture_source_01", { load: async () => "source", classify: async () => "valid_result", save });
    expect(value).toMatchObject({ fileId: "fixture_source_01", result: "valid_result", stage: "commit", error: "commit_unconfirmed" });
    expect(save).toHaveBeenCalledOnce();
  });
});
