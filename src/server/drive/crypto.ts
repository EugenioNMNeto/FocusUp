import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { DriveConfig } from "./config";
export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.metadata.readonly";
export const DRIVE_CONTENT_SCOPE = "https://www.googleapis.com/auth/drive.readonly";
export const OAUTH_COOKIE = "focusup_drive_oauth";

export function encryptSecret(value: string, key: string, context: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", Buffer.from(key, "hex"), iv);
  cipher.setAAD(Buffer.from(context));
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), encrypted.toString("base64url"), cipher.getAuthTag().toString("base64url")].join(".");
}
export function decryptSecret(value: string, key: string, context: string): string {
  try {
    if (value.length > 50000) throw new Error();
    const parts = value.split(".");
    if (parts.length !== 4 || parts[0] !== "v1" || parts.slice(1).some((part) => !/^[A-Za-z\d_-]+$/.test(part))) throw new Error();
    const iv = Buffer.from(parts[1]!, "base64url"), tag = Buffer.from(parts[3]!, "base64url");
    if (iv.length !== 12 || tag.length !== 16) throw new Error();
    const cipher = createDecipheriv("aes-256-gcm", Buffer.from(key, "hex"), iv);
    cipher.setAAD(Buffer.from(context)); cipher.setAuthTag(tag);
    return Buffer.concat([cipher.update(Buffer.from(parts[2]!, "base64url")), cipher.final()]).toString("utf8");
  } catch { throw new Error("Conexão inválida ou expirada. Autorize o Drive novamente."); }
}
const transactionSchema = z.object({ userId: z.string(), attemptId: z.uuid(), state: z.string().regex(/^[A-Za-z\d_-]{43}$/), verifier: z.string().regex(/^[A-Za-z\d_-]{43,128}$/), createdAt: z.number().int() });
export function createOAuthRequest(config: DriveConfig, userId: string, now = Date.now(), attemptId = crypto.randomUUID()) {
  const state = randomBytes(32).toString("base64url"), verifier = randomBytes(48).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({ client_id: config.clientId, redirect_uri: config.redirectUri, response_type: "code", scope: `${DRIVE_SCOPE} ${DRIVE_CONTENT_SCOPE}`,
    access_type: "offline", prompt: "consent select_account", state, code_challenge: challenge, code_challenge_method: "S256" }).toString();
  return { url: url.toString(), state, attemptId, cookie: encryptSecret(JSON.stringify({ userId, attemptId, state, verifier, createdAt: now }), config.encryptionKey, `oauth:${userId}`) };
}
export function validateOAuthState(cookie: string, state: string, userId: string, key: string, now = Date.now()) {
  const transaction = transactionSchema.parse(JSON.parse(decryptSecret(cookie, key, `oauth:${userId}`)));
  const incoming = Buffer.from(state), expected = Buffer.from(transaction.state);
  if (transaction.userId !== userId || now - transaction.createdAt > 600000 || now < transaction.createdAt - 30000 || incoming.length !== expected.length || !timingSafeEqual(incoming, expected)) throw new Error("Autorização inválida ou expirada.");
  return transaction;
}
