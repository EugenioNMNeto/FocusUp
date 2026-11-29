import { describe, expect, it } from "vitest";
import { driveImportSchema } from "../src/server/validation/drive-import";
const subject = "11111111-1111-4111-8111-111111111111";
const topic = "22222222-2222-4222-8222-222222222222";
const item = { drive_file_id: "1234567890_file", title: "Título revisado", topic_id: topic, topic_title: null, sort_order: 0, duration_seconds: null, is_primary: true, course_kind: "regular", teacher: "" };
const batch = { subject_id: subject, subject_name: null, items: [item] };
describe("revisão de importação Drive", () => {
  it("exige título e metadados revisados e limita o lote", () => {
    expect(driveImportSchema.safeParse(batch).success).toBe(true);
    expect(driveImportSchema.safeParse({ ...batch, items: [{ ...item, title: " " }] }).success).toBe(false);
    expect(driveImportSchema.safeParse({ ...batch, items: [{ ...item, duration_seconds: -1 }] }).success).toBe(false);
    expect(driveImportSchema.safeParse({ ...batch, items: [] }).success).toBe(false);
    expect(driveImportSchema.safeParse({ ...batch, items: Array.from({ length: 21 }, (_, i) => ({ ...item, drive_file_id: `1234567890_${i}`, is_primary: false })) }).success).toBe(false);
  });
  it("rejeita arquivos duplicados e fontes principais concorrentes", () => {
    expect(driveImportSchema.safeParse({ ...batch, items: [item, { ...item, is_primary: false }] }).success).toBe(false);
    expect(driveImportSchema.safeParse({ ...batch, items: [item, { ...item, drive_file_id: "1234567890_other" }] }).success).toBe(false);
    expect(driveImportSchema.safeParse({ ...batch, items: [item, { ...item, drive_file_id: "1234567890_other", is_primary: false }] }).success).toBe(true);
  });
});
