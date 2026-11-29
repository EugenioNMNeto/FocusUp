import { describe, expect, it } from "vitest";
import { continueDriveScan, scanFolderProgress } from "../src/domain/drive-sync";
describe("catalogação contínua de pasta geral", () => {
  it("ultrapassa 100 páginas de pastas e chega aos arquivos sem outro clique", async () => {
    let requests = 0, files = 0;
    const result = await continueDriveScan({ connectionId: "connection", runId: "run", shouldStop: () => false,
      step: async () => { requests++; return { overview: { connection: { id: "connection", runId: "run", status: requests === 151 ? "ready" : "syncing", seen: requests > 100 ? requests - 100 : 0 } } }; },
      onProgress: (next) => { files = next.seen; },
    });
    expect(result.kind).toBe("finished"); expect(requests).toBe(151); expect(files).toBe(51);
  });
  it("para após a página confirmada quando solicitado", async () => {
    let requests = 0;
    const result = await continueDriveScan({ connectionId: "c", runId: "r", shouldStop: () => requests > 0, step: async () => { requests++; return { overview: { connection: { id: "c", runId: "r", status: "syncing" } } }; }, onProgress: () => {} });
    expect(result.kind).toBe("paused"); expect(requests).toBe(1);
  });
  it("não continua após erro ou mudança de conexão", async () => {
    for (const response of [{ error: "Quota" }, { overview: { connection: { id: "other", runId: "r", status: "syncing" } } }]) {
      let requests = 0;
      const result = await continueDriveScan({ connectionId: "c", runId: "r", shouldStop: () => false, step: async () => { requests++; return response; }, onProgress: () => {} });
      expect(["error", "changed"]).toContain(result.kind); expect(requests).toBe(1);
    }
  });
  it("mostra trabalho em pastas mesmo antes de encontrar arquivos", () => {
    expect(scanFolderProgress({ visited: ["root", "a", "b"], queue: [{ path: "Geral/A" }, { path: "Geral/B" }], partial: false })).toEqual({ completedFolders: 1, currentPath: "Geral/A" });
    expect(scanFolderProgress({ visited: ["root", "a", "b"], queue: [], partial: true }).completedFolders).toBeNull();
  });
});
