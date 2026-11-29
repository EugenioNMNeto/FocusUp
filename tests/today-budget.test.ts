import { beforeEach, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
const mocks = vi.hoisted(() => ({ upsert: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("../src/server/auth", () => ({ requireUser: async () => ({ id: "owner-fixture" }) }));
vi.mock("../src/server/profiles", () => ({ getProfile: async () => ({ timezone: "America/Sao_Paulo" }) }));
vi.mock("../src/server/supabase/server", () => ({ createClient: async () => ({ from: () => ({ upsert: mocks.upsert }) }) }));
import { saveTodayBudget } from "../src/app/(app)/estudo/today-actions";
beforeEach(() => { vi.clearAllMocks(); mocks.upsert.mockResolvedValue({ error: null }); });
it("salva apenas a exceção de hoje na data local e no titular autenticado", async () => {
  vi.useFakeTimers(); vi.setSystemTime(new Date("2026-11-30T01:00:00Z"));
  try {
    const form = new FormData(); form.set("minutes", "60"); form.set("user_id", "other-user");
    expect(await saveTodayBudget({}, form)).toHaveProperty("success");
    expect(mocks.upsert.mock.calls[0]?.[0]).toEqual({ user_id: "owner-fixture", local_date: "2026-11-29", minutes: 60 });
  } finally { vi.useRealTimers(); }
});
it("não transforma um campo vazio em descanso e aceita zero explícito", async () => {
  const form = new FormData(); form.set("minutes", "");
  expect(await saveTodayBudget({}, form)).toHaveProperty("error"); expect(mocks.upsert).not.toHaveBeenCalled();
  form.set("minutes", "0"); expect(await saveTodayBudget({}, form)).toHaveProperty("success");
});
