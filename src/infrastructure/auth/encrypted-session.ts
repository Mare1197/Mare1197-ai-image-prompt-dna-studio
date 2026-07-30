import { z } from "zod";

export const PROVIDER_SESSION_COOKIE = "__Host-hf_provider_session";
export const OAUTH_ATTEMPT_COOKIE = "__Host-hf_oauth_attempt";

const providerSessionSchema = z.object({
  accessToken: z.string().min(1),
  tokenType: z.string().min(1),
  scope: z.literal("openid profile inference-api"),
  subject: z.string().min(1).optional(),
  expiresAt: z.string().datetime().optional(),
});

const oauthAttemptSchema = z.object({
  state: z.string().min(32),
  codeVerifier: z.string().min(43).max(128),
  returnTo: z.string().startsWith("/"),
  createdAt: z.string().datetime(),
});

export type ProviderSession = z.infer<typeof providerSessionSchema>;
export type EncryptedOAuthAttempt = z.infer<typeof oauthAttemptSchema>;

export function parseEncryptionKey(encoded: string): Uint8Array {
  const bytes = decodeCanonicalBase64Url(encoded);
  if (bytes.length !== 32) {
    throw new Error("HF_SESSION_ENCRYPTION_KEY must be 32 base64url-encoded bytes");
  }
  return new Uint8Array(bytes);
}

export async function sealProviderSession(
  session: ProviderSession,
  key: Uint8Array,
): Promise<string> {
  return sealJson(providerSessionSchema.parse(session), key);
}

export async function openProviderSession(
  sealed: string,
  key: Uint8Array,
): Promise<ProviderSession> {
  return providerSessionSchema.parse(await openJson(sealed, key));
}

export async function sealOAuthAttempt(
  attempt: EncryptedOAuthAttempt,
  key: Uint8Array,
): Promise<string> {
  return sealJson(oauthAttemptSchema.parse(attempt), key);
}

export async function openOAuthAttempt(
  sealed: string,
  key: Uint8Array,
): Promise<EncryptedOAuthAttempt> {
  return oauthAttemptSchema.parse(await openJson(sealed, key));
}

export function createProviderCookie(value: string): string {
  return serializeCookie(PROVIDER_SESSION_COOKIE, value, 60 * 60 * 8);
}

export function createOAuthAttemptCookie(value: string): string {
  return serializeCookie(OAUTH_ATTEMPT_COOKIE, value, 10 * 60);
}

export function clearProviderCookie(): string {
  return serializeCookie(PROVIDER_SESSION_COOKIE, "", 0);
}

export function clearOAuthAttemptCookie(): string {
  return serializeCookie(OAUTH_ATTEMPT_COOKIE, "", 0);
}

async function sealJson(value: unknown, rawKey: Uint8Array): Promise<string> {
  assertAesKey(rawKey);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await crypto.subtle.importKey("raw", rawKey, "AES-GCM", false, [
    "encrypt",
  ]);
  const plaintext = new TextEncoder().encode(JSON.stringify(value));
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plaintext);
  return `v1.${Buffer.from(iv).toString("base64url")}.${Buffer.from(ciphertext).toString("base64url")}`;
}

async function openJson(sealed: string, rawKey: Uint8Array): Promise<unknown> {
  assertAesKey(rawKey);
  const [version, ivPart, ciphertextPart, extra] = sealed.split(".");
  if (version !== "v1" || !ivPart || !ciphertextPart || extra) {
    throw new Error("Invalid encrypted provider session");
  }
  const iv = decodeCanonicalBase64Url(ivPart);
  if (iv.length !== 12) throw new Error("Invalid AES-GCM IV");
  const ciphertext = decodeCanonicalBase64Url(ciphertextPart);
  const key = await crypto.subtle.importKey("raw", rawKey, "AES-GCM", false, [
    "decrypt",
  ]);
  const plaintext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    key,
    ciphertext,
  );
  return JSON.parse(new TextDecoder().decode(plaintext));
}

function decodeCanonicalBase64Url(value: string): Buffer {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new Error("Invalid base64url encoding");
  }
  const bytes = Buffer.from(value, "base64url");
  if (bytes.toString("base64url") !== value) {
    throw new Error("Non-canonical base64url encoding");
  }
  return bytes;
}

function assertAesKey(key: Uint8Array): void {
  if (key.byteLength !== 32) throw new Error("AES-GCM requires a 256-bit key");
}

function serializeCookie(name: string, value: string, maxAge: number): string {
  return `${name}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
}
