import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

let db: PGlite;
const sql = (path: string) => readFile(new URL(`../supabase/${path}`, import.meta.url), "utf8");

beforeAll(async () => {
  db = await PGlite.create();
  // Minimal Auth boundary for local SQL tests. This does not emulate GoTrue/PostgREST.
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema auth;
    create table auth.users(id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;
    grant execute on function auth.uid() to anon, authenticated;
  `);
  await db.exec(await sql("migrations/202611280001_profiles.sql"));
  await db.exec(await sql("migrations/202611280002_study_setup.sql"));
  await db.exec(await sql("migrations/202611280003_daily_plan.sql"));
  await db.exec(await sql("migrations/202611280004_study_timer.sql"));
  await db.exec(await sql("migrations/202611280005_drive.sql"));
  await db.exec(await sql("migrations/202611280006_drive_organization.sql"));
  await db.exec(await sql("migrations/202611290007_automatic_preparation.sql"));
}, 30000);
afterAll(async () => { await db?.close(); });

describe("migrações PostgreSQL e RLS", () => {
  it("persiste posição parcial, volta e créditos sem duplicação", async () => {
    await db.exec(await sql("migrations/202611290009_study_circuit.sql"));
    const results = await db.exec(await sql("tests/study_circuit.sql"));
    expect(results.at(-1)?.rows).toEqual([{ result: "PASS: circuit partial, round, idempotency and ownership" }]);
  });
  it("simplifica gravação, conclusões por atividade e questões sem cruzar contas", async () => {
    await db.exec(await sql("migrations/202611290010_simple_study.sql"));
    const result = await db.exec(await sql("tests/simple_study.sql"));
    expect(result.at(-1)?.rows).toEqual([{ result: "PASS: simple study ownership, questions and activity persistence" }]);
  });
  it("isola classificações e preserva revisão humana em repetições", async () => {
    await db.exec(await sql("migrations/202611290008_material_classifications.sql"));
    const results = await db.exec(await sql("tests/material_classifications.sql"));
    expect(results.at(-1)?.rows).toEqual([{ result: "PASS: classification ownership, stale sources, review and retry" }]);
  });
  it("isola pedidos automáticos e invalida gerações antigas antes de aplicar", async () => {
    const results = await db.exec(await sql("tests/automatic_preparation.sql"));
    expect(results.at(-1)?.rows).toEqual([{ result: "PASS: automatic preparation ownership, leases, pause and generation" }]);
  });
  it("nega contexto de estudo sem usuário autenticado", async () => {
    await expect(db.query("select public.get_study_runtime()" )).rejects.toMatchObject({ code: "42501" });
  });
  it("executa o teste de perfil com duas contas e anônimo", async () => {
    const results = await db.exec(await sql("tests/profiles_rls.sql"));
    expect(results.at(-1)?.rows).toEqual([{ result: "PASS: profiles provisioning, constraints and RLS" }]);
  });
  it("executa cadastro, constraints, isolamento e rollback de lote", async () => {
    const results = await db.exec(await sql("tests/study_setup_rls.sql"));
    expect(results.at(-1)?.rows).toEqual([{ result: "PASS: study setup, ownership and atomic writes" }]);
  });
  it("executa timer, reenvio, versões, sessão única, tempo e isolamento", async () => {
    const results = await db.exec(await sql("tests/study_timer.sql"));
    expect(results.at(-1)?.rows).toEqual([{ result: "PASS: timer, idempotency, ownership and server clock" }]);
  });
  it("confirma créditos ponderados uma única vez e preserva snapshot da sessão", async () => {
    const results = await db.exec(await sql("tests/study_cycle.sql"));
    expect(results.at(-1)?.rows).toEqual([{ result: "PASS: persisted weighted cycle and snapshot invalidation" }]);
  });
  it("isola tokens Drive, catálogo e importação transacional com leases", async () => {
    const results = await db.exec(await sql("tests/drive.sql"));
    expect(results.at(-1)?.rows).toEqual([{ result: "PASS: private Drive tokens, catalog isolation, leases and atomic import" }]);
  });
  it("salva análises privadas, organiza em lote e preserva progresso na reaplicação", async () => {
    const results = await db.exec(await sql("tests/drive_organization.sql"));
    expect(results.at(-1)?.rows).toEqual([{ result: "PASS: Drive organization, analysis CAS, ownership and progress" }]);
  });
});
