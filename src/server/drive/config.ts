type Environment = Record<string, string | undefined>;
export type DriveConfig = { clientId: string; clientSecret: string; encryptionKey: string; adminKey: string; appUrl: string; redirectUri: string };
function isBackendKey(key: string) {
  if (key.startsWith("sb_secret_")) return true;
  try { const payload = key.split(".")[1]; return !!payload && JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/"))).role === "service_role"; } catch { return false; }
}
export function getDriveConfig(env: Environment): DriveConfig | null {
  const clientId = env.GOOGLE_CLIENT_ID?.trim(), clientSecret = env.GOOGLE_CLIENT_SECRET?.trim();
  const encryptionKey = env.TOKEN_ENCRYPTION_KEY?.trim(), adminKey = env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const appUrl = env.APP_URL?.trim(), redirectUri = env.GOOGLE_REDIRECT_URI?.trim();
  if (!clientId || !clientSecret || !encryptionKey || !adminKey || !appUrl || !redirectUri) return null;
  if (!/^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(clientId) || !/^[a-f\d]{64}$/i.test(encryptionKey) || !isBackendKey(adminKey)) return null;
  try {
    const app = new URL(appUrl);
    if (app.username || app.password || app.search || app.hash || app.pathname !== "/") return null;
    if (app.protocol !== "https:" && !(app.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(app.hostname))) return null;
    const expected = `${app.origin}/api/drive/callback`;
    if (redirectUri !== expected) return null;
    return { clientId, clientSecret, encryptionKey, adminKey, appUrl: app.origin, redirectUri: expected };
  } catch { return null; }
}
