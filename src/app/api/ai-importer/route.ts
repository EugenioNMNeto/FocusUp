import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { getSupabaseConfig } from "@/server/supabase/config";
import { importerSample, importerSource, importerCommit } from "@/server/ai-importer";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const requestSchema = z.discriminatedUnion("action", [z.object({ action: z.literal("sample"), limit: z.number().int().min(1).max(20) }).strict(), z.object({ action: z.literal("source"), fileId: z.string().min(5).max(200) }).strict(), z.object({ action: z.literal("commit"), data: z.unknown() }).strict()]);
export async function POST(request: Request) {
  const send = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" } });
  const config = getSupabaseConfig(process.env), bearer = request.headers.get("authorization")?.match(/^Bearer ([\w.-]{20,8192})$/)?.[1];
  if (!config || !bearer) return send({ error: "authentication_required" }, 401);
  try {
    const client = createClient(config.url, config.key, { global: { headers: { Authorization: `Bearer ${bearer}` } }, auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    const auth = await client.auth.getUser(bearer);
    if (auth.error && (auth.error.status === 0 || (auth.error.status ?? 0) >= 500)) return send({ error: "authentication_unavailable" }, 503);
    if (auth.error || !auth.data.user) return send({ error: "authentication_required" }, 401);
    const reader = request.body?.getReader(); if (!reader) return send({ error: "invalid_request" }, 400);
    let raw = "", size = 0; const decoder = new TextDecoder();
    try { while (true) { const chunk = await reader.read(); if (chunk.done) break; size += chunk.value.length; if (size > 64000) return send({ error: "request_too_large" }, 413); raw += decoder.decode(chunk.value, { stream: true }); } raw += decoder.decode(); }
    finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
    const parsed = requestSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return send({ error: "invalid_request" }, 400);
    const data = parsed.data;
    return send(data.action === "sample" ? await importerSample(client, auth.data.user.id, data.limit) : data.action === "source" ? await importerSource(client, auth.data.user.id, data.fileId) : await importerCommit(client, auth.data.user.id, data.data));
  } catch (error) {
    const code = error instanceof Error && /^(importer_|source_|classification_)[a-z_]+$/.test(error.message) ? error.message : "importer_failed";
    return send({ error: code }, 422);
  }
}
