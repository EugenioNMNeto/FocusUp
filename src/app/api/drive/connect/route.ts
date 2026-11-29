import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/server/supabase/server";
import { getDriveConfig } from "@/server/drive/config";
import { createOAuthRequest, OAUTH_COOKIE } from "@/server/drive/crypto";
import { backendOperation } from "@/server/drive/store";
import { markPreparationConsent } from "@/server/drive/preparation";

export const runtime = "nodejs";
export async function POST(request: NextRequest) {
  const client = await createClient();
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) return new NextResponse(null, { status: 303, headers: { Location: "/login", "Cache-Control": "no-store" } });
  const user = data.user;
  const config = getDriveConfig(process.env);
  if (!config) return new NextResponse(null, { status: 303, headers: { Location: "/drive?oauth=configuration", "Cache-Control": "no-store" } });
  if (request.headers.get("origin") !== config.appUrl) return new NextResponse("Abra o aplicativo pelo endereço configurado em APP_URL antes de conectar o Google Drive.", { status: 403 });
  const oauth = createOAuthRequest(config, user.id);
  try { await backendOperation("oauth_begin", user.id, null, { attempt_id: oauth.attemptId }); }
  catch { return NextResponse.redirect(new URL("/drive?oauth=migration", config.appUrl), 303); }
  await markPreparationConsent(user.id);
  const response = NextResponse.redirect(oauth.url, 303);
  response.headers.set("Cache-Control", "no-store");
  response.cookies.set(OAUTH_COOKIE, oauth.cookie, { httpOnly: true, secure: config.appUrl.startsWith("https:"), sameSite: "lax", path: "/api/drive", maxAge: 600 });
  return response;
}
