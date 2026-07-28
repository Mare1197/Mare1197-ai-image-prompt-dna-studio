import {
  PROVIDER_SESSION_COOKIE,
  openProviderSession,
  parseEncryptionKey,
} from "./encrypted-session";

export async function readProviderAccessToken(
  request: Request,
): Promise<string | null> {
  const developmentToken = process.env.HF_TOKEN?.trim();
  const sealed = readCookie(
    request.headers.get("cookie") ?? "",
    PROVIDER_SESSION_COOKIE,
  );
  const encodedKey = process.env.HF_SESSION_ENCRYPTION_KEY;

  if (!sealed || !encodedKey) return developmentToken || null;

  try {
    const session = await openProviderSession(
      sealed,
      parseEncryptionKey(encodedKey),
    );
    if (session.expiresAt && Date.parse(session.expiresAt) <= Date.now()) {
      return developmentToken || null;
    }
    return session.accessToken;
  } catch {
    return developmentToken || null;
  }
}

function readCookie(header: string, name: string): string | null {
  for (const part of header.split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return value.join("=");
  }
  return null;
}
