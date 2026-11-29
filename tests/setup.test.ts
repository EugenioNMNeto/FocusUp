import { describe, expect, it } from "vitest";
import { preferencesSchema, subjectSchema, topicSchema, materialSchema, batchSchema, materialUrlSchema } from "../src/server/validation/setup";
import { getLocalDay } from "../src/domain/availability";

const id = "00000000-0000-4000-8000-000000000001";
const preferences = { display_name: "  Pessoa  ", timezone: "America/Sao_Paulo", focus_min: "25", break_min: "5", weekly: [0, 90, 90, 90, 90, 90, 1440], today_date: "2026-11-28", today_mode: "weekly", today_minutes: "" };
const subject = { id, name: "  Disciplina  ", base_weight: "1", manual_multiplier: "1", active: true };
const topic = { id, subject_id: id, title: "Assunto", sort_order: "0" };
const material = { id, topic_id: id, title: "Material informado", url: "https://example.com/aula", duration_minutes: "", sort_order: "0", is_primary: true, available: true, course_kind: "outro", teacher: "" };

describe("preferências", () => {
  it("aceita descanso e 1440 minutos, normaliza nome", () => {
    const result = preferencesSchema.parse(preferences);
    expect(result.weekly).toEqual([0, 90, 90, 90, 90, 90, 1440]);
    expect(result.display_name).toBe("Pessoa");
    expect(result.today_minutes).toBeNull();
  });
  it.each(["", -1, 1441, 2.5, null, "abc"])("recusa minutos inválidos %s", (minutes) => {
    expect(preferencesSchema.safeParse({ ...preferences, weekly: [minutes, 0, 0, 0, 0, 0, 0] }).success).toBe(false);
  });
  it("exige os sete dias", () => { expect(preferencesSchema.safeParse({ ...preferences, weekly: [60] }).success).toBe(false); });
  it("valida exceção de descanso para hoje", () => {
    expect(preferencesSchema.parse({ ...preferences, today_mode: "custom", today_minutes: "0" }).today_minutes).toBe(0);
    expect(preferencesSchema.safeParse({ ...preferences, today_mode: "custom", today_minutes: "" }).success).toBe(false);
  });
  it.each(["Not/A_Timezone", "", "+03:00"])("recusa fuso inválido", (timezone) => { expect(preferencesSchema.safeParse({ ...preferences, timezone }).success).toBe(false); });
  it.each([4, 181, 25.5])("recusa foco fora dos limites", (focus_min) => { expect(preferencesSchema.safeParse({ ...preferences, focus_min }).success).toBe(false); });
  it("aceita pausa zero", () => { expect(preferencesSchema.parse({ ...preferences, break_min: 0 }).break_min).toBe(0); });
});

describe("disciplinas e assuntos", () => {
  it("usa peso informado sem inventar distribuição oficial", () => { expect(subjectSchema.parse(subject).name).toBe("Disciplina"); });
  it.each([0, -1, "", Infinity])("recusa peso inválido", (base_weight) => { expect(subjectSchema.safeParse({ ...subject, base_weight }).success).toBe(false); });
  it.each([0.49, 2.01])("limita prioridade manual", (manual_multiplier) => { expect(subjectSchema.safeParse({ ...subject, manual_multiplier }).success).toBe(false); });
  it("recusa nomes vazios e identificadores adulterados", () => {
    expect(subjectSchema.safeParse({ ...subject, name: " " }).success).toBe(false);
    expect(topicSchema.safeParse({ ...topic, subject_id: "outra-conta" }).success).toBe(false);
  });
  it("aceita ordem zero e recusa ordem fracionária", () => {
    expect(topicSchema.parse(topic).sort_order).toBe(0);
    expect(topicSchema.safeParse({ ...topic, sort_order: 1.5 }).success).toBe(false);
  });
});

describe("links manuais", () => {
  it.each(["javascript:alert(1)", "data:text/html,abc", "file:///tmp/a", "ftp://example.com/a", "https://user:password@example.com/a", "https://example.com/\nabc"])("recusa URL insegura %s", (url) => { expect(materialUrlSchema.safeParse(url).success).toBe(false); });
  it("aceita URL https e duração desconhecida sem inventá-la", () => {
    expect(materialSchema.parse(material).duration_minutes).toBeNull();
    expect(materialUrlSchema.parse(" https://example.com/a ")).toBe("https://example.com/a");
  });
  it("exige título e aceita duração inteira informada", () => {
    expect(materialSchema.safeParse({ ...material, title: " " }).success).toBe(false);
    expect(materialSchema.parse({ ...material, duration_minutes: "35" }).duration_minutes).toBe(35);
    expect(materialSchema.safeParse({ ...material, duration_minutes: -1 }).success).toBe(false);
  });
  it("exige revisão de cada título no lote e limita a 20", () => {
    expect(batchSchema.safeParse({ topic_id: id, items: [] }).success).toBe(false);
    expect(batchSchema.safeParse({ topic_id: id, items: [{ ...material, title: "" }] }).success).toBe(false);
    expect(batchSchema.safeParse({ topic_id: id, items: Array.from({ length: 21 }, (_, n) => ({ ...material, id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}` })) }).success).toBe(false);
  });
  it("recusa lote com mais de uma fonte principal", () => {
    expect(batchSchema.safeParse({ topic_id: id, items: [material, { ...material, id: "00000000-0000-4000-8000-000000000002" }] }).success).toBe(false);
  });
  it("recusa identificadores repetidos no lote", () => {
    expect(batchSchema.safeParse({ topic_id: id, items: [{ ...material, is_primary: false }, { ...material, is_primary: false }] }).success).toBe(false);
  });
});

describe("dia local", () => {
  it("mantém sábado no Brasil depois de meia-noite UTC", () => {
    expect(getLocalDay(new Date("2026-11-29T01:30:00Z"), "America/Sao_Paulo")).toEqual({ date: "2026-11-28", weekday: 6 });
  });
  it("resolve o mesmo instante no domingo em UTC", () => { expect(getLocalDay(new Date("2026-11-29T01:30:00Z"), "UTC")).toEqual({ date: "2026-11-29", weekday: 0 }); });
});
