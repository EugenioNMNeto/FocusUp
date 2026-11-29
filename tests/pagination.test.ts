import { expect, it } from "vitest";
import { readAllPages } from "../src/server/pagination";

it("lê todos os registros mesmo quando o servidor limita a página", async () => {
  const source = ["a", "b", "c"];
  const result = await readAllPages(async (from) => ({ data: source.slice(from, from + 1), count: 3, error: null }));
  expect(result.data).toEqual(["a", "b", "c"]);
  expect(result.error).toBeNull();
});
it("não apresenta resultado parcial como completo se uma página falhar", async () => {
  const result = await readAllPages(async (from) => from === 0 ? { data: ["a"], count: 2, error: null } : { data: null, count: null, error: { code: "network" } });
  expect(result.data).toBeNull();
  expect(result.error).toEqual({ code: "network" });
});
