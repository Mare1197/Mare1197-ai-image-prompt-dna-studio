import { z } from "zod";

export const HUGGING_FACE_AUTHORIZE_URL =
  "https://huggingface.co/oauth/authorize";
export const HUGGING_FACE_TOKEN_URL = "https://huggingface.co/oauth/token";
export const HUGGING_FACE_OAUTH_SCOPES = "openid profile inference-api";

const oauthConfigSchema = z.object({
  clientId: z.string().min(1),
  redirectUri: z.string().url().refine(isSafeRedirectUri, {
    message: "OAuth redirect URI must use HTTPS or localhost HTTP",
  }),
});

export interface HuggingFaceOAuthConfig {
  clientId: string;
  redirectUri: string;
}

export interface OAuthAttempt {
  state: string;
  codeVerifier: string;
  codeChallenge: string;
  authorizationUrl: string;
}

export async function createOAuthAttempt(
  input: HuggingFaceOAuthConfig,
): Promise<OAuthAttempt> {
  const config = oauthConfigSchema.parse(input);
  const state = randomBase64Url(32);
  const codeVerifier = randomBase64Url(64);
  const codeChallenge = await sha256Base64Url(codeVerifier);
  const authorizationUrl = new URL(HUGGING_FACE_AUTHORIZE_URL);
  authorizationUrl.searchParams.set("client_id", config.clientId);
  authorizationUrl.searchParams.set("redirect_uri", config.redirectUri);
  authorizationUrl.searchParams.set("response_type", "code");
  authorizationUrl.searchParams.set("scope", HUGGING_FACE_OAUTH_SCOPES);
  authorizationUrl.searchParams.set("state", state);
  authorizationUrl.searchParams.set("code_challenge", codeChallenge);
  authorizationUrl.searchParams.set("code_challenge_method", "S256");

  return {
    state,
    codeVerifier,
    codeChallenge,
    authorizationUrl: authorizationUrl.toString(),
  };
}

export function validateLocalRedirect(value: string | null | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) {
    return "/studio";
  }
  try {
    const parsed = new URL(value, "https://local.invalid");
    return parsed.origin === "https://local.invalid"
      ? `${parsed.pathname}${parsed.search}${parsed.hash}`
      : "/studio";
  } catch {
    return "/studio";
  }
}

function isSafeRedirectUri(value: string): boolean {
  const url = new URL(value);
  return (
    url.protocol === "https:" ||
    (url.protocol === "http:" &&
      (url.hostname === "localhost" || url.hostname === "127.0.0.1"))
  );
}

function randomBase64Url(byteLength: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(byteLength));
  return Buffer.from(bytes).toString("base64url");
}

async function sha256Base64Url(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return Buffer.from(digest).toString("base64url");
}
