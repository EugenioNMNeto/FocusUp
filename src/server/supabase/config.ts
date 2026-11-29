type SupabaseEnvironment = {
  [key: string]: string | undefined;
  NEXT_PUBLIC_SUPABASE_URL?: string;
  NEXT_PUBLIC_SUPABASE_ANON_KEY?: string;
};

// Pure validation: never return a privileged key to a Supabase client.
export function getSupabaseConfig(env: SupabaseEnvironment) {
  const url = env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !key || key.startsWith("sb_secret_")) return null;

  try {
    const endpoint = new URL(url);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(endpoint.hostname);
    if (endpoint.username || endpoint.password) return null;
    if (endpoint.protocol !== "https:" && !(local && endpoint.protocol === "http:")) return null;

    // Legacy anon keys are JWTs. New publishable keys are opaque strings.
    const payload = key.split(".")[1];
    if (payload) {
      const claims: unknown = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
      if (typeof claims !== "object" || claims === null || !("role" in claims) || claims.role !== "anon") return null;
    }
    return { url, key };
  } catch {
    return null;
  }
}
