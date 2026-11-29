import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/server/supabase/server";
import { getDriveConfig } from "@/server/drive/config";
import { validateOAuthState, OAUTH_COOKIE } from "@/server/drive/crypto";
import { saveOAuthGrant } from "@/server/drive/service";
import { DriveError } from "@/server/drive/google";
import { bindPreparationAfterOAuth } from "@/server/drive/preparation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: NextRequest) {
  const config = getDriveConfig(process.env);
  const finish = (status: string) => {
    const response = config ? NextResponse.redirect(new URL(`/drive?oauth=${status}`, config.appUrl), 303) : new NextResponse("Configure o Google Drive no ambiente do servidor antes de autorizar.", { status: 503 });
    response.headers.set("Cache-Control", "no-store"); response.headers.set("Referrer-Policy", "no-referrer");
    response.cookies.set(OAUTH_COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/api/drive", maxAge: 0, secure: request.nextUrl.protocol === "https:" });
    return response;
  };
  if (!config) return finish("configuration");
  try {
    const client = await createClient();
    const { data, error } = await client.auth.getUser();
    if (error || !data.user) return finish("invalid");
    const state = request.nextUrl.searchParams.get("state") ?? "";
    const cookie = request.cookies.get(OAUTH_COOKIE)?.value ?? "";
    if (state.length > 200 || !cookie) return finish("invalid");
    const transaction = validateOAuthState(cookie, state, data.user.id, config.encryptionKey);
    if (request.nextUrl.searchParams.has("error")) return finish("cancelled");
    const code = request.nextUrl.searchParams.get("code");
    if (!code || code.length > 4096) return finish("invalid");
    await saveOAuthGrant(data.user.id, code, transaction.verifier, transaction.attemptId);
    await bindPreparationAfterOAuth(data.user.id);
    return finish("connected");
  } catch (error) {
    return finish(error instanceof DriveError && error.code === "configuration" ? "configuration" : error instanceof DriveError && error.code === "needs_reconnect" ? "needs_reconnect" : "failed");
  }
}
