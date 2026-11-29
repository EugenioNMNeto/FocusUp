import { describe, expect, it } from "vitest";
import { questionResultsSchema } from "../src/server/validation/questions";
const input = { session_id: "70000000-0000-4000-8000-000000000041", request_id: "80000000-0000-4000-8000-000000000041", correct: "3", wrong: "2" };
describe("resultados externos simples", () => {
  it("valida inteiros e exige ao menos uma questão", () => {
    expect(questionResultsSchema.parse(input)).toMatchObject({ correct: 3, wrong: 2 });
    for (const correct of ["", "-1", "1.5", "10001"]) expect(questionResultsSchema.safeParse({ ...input, correct }).success).toBe(false);
    expect(questionResultsSchema.safeParse({ ...input, correct: "0", wrong: "0" }).success).toBe(false);
  });
});
