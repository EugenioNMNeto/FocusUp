import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig } from "./config";

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  response.headers.set("Cache-Control", "private, no-store");
  if (process.env.NODE_ENV !== "development" && (request.nextUrl.pathname === "/preview" || request.nextUrl.pathname.startsWith("/preview/"))) {
    return new NextResponse("Página não encontrada.", { status: 404, headers: { "Cache-Control": "private, no-store" } });
  }
  const privateRoute = ["/dashboard", "/configuracoes", "/ciclo", "/biblioteca", "/estudo", "/drive", "/roteiro"].some(
    (path) => request.nextUrl.pathname === path || request.nextUrl.pathname.startsWith(`${path}/`),
  );
  function loginRedirect(unavailable = false) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = unavailable ? "?status=unavailable" : "";
    const redirect = NextResponse.redirect(url);
    redirect.headers.set("Cache-Control", "private, no-store");
    response.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
    return redirect;
  }
  const config = getSupabaseConfig(process.env);
  if (!config) return privateRoute ? loginRedirect() : response;

  const supabase = createServerClient(config.url, config.key, {
    cookieOptions: { httpOnly: true },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        response.headers.set("Cache-Control", "private, no-store");
        cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // Redirect before streaming starts; authorization is repeated at the data boundary.
  try {
    const { data, error } = await supabase.auth.getUser();
    if (privateRoute && (error || !data.user)) return loginRedirect(!!error && (!error.status || error.status >= 500));
  } catch {
    if (privateRoute) return loginRedirect(true);
  }
  return response;
}
