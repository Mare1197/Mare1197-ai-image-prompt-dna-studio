import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  HUGGING_FACE_OAUTH_SCOPES,
  HUGGING_FACE_TOKEN_URL,
} from "@/infrastructure/auth/huggingface-oauth";
import {
  OAUTH_ATTEMPT_COOKIE,
  clearOAuthAttemptCookie,
  createProviderCookie,
  openOAuthAttempt,
  parseEncryptionKey,
  sealProviderSession,
} from "@/infrastructure/auth/encrypted-session";

const tokenResponseSchema = z.object({
  access_token: z.string().min(1),
  token_type: z.string().default("Bearer"),
  expires_in: z.number().positive().optional(),
  scope: z.string().optional(),
});

const MAX_ATTEMPT_AGE_MS = 10 * 60 * 1000;

export async function GET(request: Request): Promise<Response> {
  const finish = (response: NextResponse) => {
    response.headers.append("Set-Cookie", clearOAuthAttemptCookie());
    response.headers.set("Cache-Control", "no-store");
    return response;
  };

  try {
    const url = new URL(request.url);
    const code = url.searchParams.get("code");
    const returnedState = url.searchParams.get("state");
    if (!code || !returnedState || url.searchParams.has("error")) {
      throw new Error("OAuth callback is missing code or state");
    }
    const sealedAttempt = readCookie(request.headers.get("cookie") ?? "", OAUTH_ATTEMPT_COOKIE);
    if (!sealedAttempt) throw new Error("OAuth attempt cookie is missing");
    const key = parseEncryptionKey(requiredEnvironment("HF_SESSION_ENCRYPTION_KEY"));
    const attempt = await openOAuthAttempt(sealedAttempt, key);
    const age = Date.now() - Date.parse(attempt.createdAt);
    if (!Number.isFinite(age) || age < 0 || age > MAX_ATTEMPT_AGE_MS) {
      throw new Error("OAuth attempt expired");
    }
    if (!constantTimeEqual(attempt.state, returnedState)) {
      throw new Error("OAuth state mismatch");
    }

    const tokenResponse = await fetch(HUGGING_FACE_TOKEN_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: requiredEnvironment("HF_OAUTH_CLIENT_ID"),
        redirect_uri: requiredEnvironment("HF_OAUTH_REDIRECT_URI"),
        code,
        code_verifier: attempt.codeVerifier,
      }),
      cache: "no-store",
    });
    if (!tokenResponse.ok) throw new Error("Hugging Face token exchange failed");
    const token = tokenResponseSchema.parse(await tokenResponse.json());
    if (token.scope && !hasExactRequiredScopes(token.scope)) {
      throw new Error("Hugging Face token lacks required scopes");
    }
    const session = await sealProviderSession(
      {
        accessToken: token.access_token,
        tokenType: token.token_type,
        scope: HUGGING_FACE_OAUTH_SCOPES,
        expiresAt: token.expires_in
          ? new Date(Date.now() + token.expires_in * 1000).toISOString()
          : undefined,
      },
      key,
    );
    const destination = new URL(attempt.returnTo, url.origin);
    destination.searchParams.set("hf", "connected");
    const response = NextResponse.redirect(destination, 302);
    response.headers.append("Set-Cookie", createProviderCookie(session));
    return finish(response);
  } catch {
    const destination = new URL("/studio", request.url);
    destination.searchParams.set("hf", "connection-failed");
    return finish(NextResponse.redirect(destination, 302));
  }
}

function constantTimeEqual(expected: string, actual: string): boolean {
  const expectedBytes = Buffer.from(expected, "utf8");
  const actualBytes = Buffer.from(actual, "utf8");
  if (expectedBytes.length !== actualBytes.length) {
    const padding = Buffer.alloc(expectedBytes.length);
    timingSafeEqual(expectedBytes, padding);
    return false;
  }
  return timingSafeEqual(expectedBytes, actualBytes);
}

function hasExactRequiredScopes(value: string): boolean {
  const actual = new Set(value.split(/\s+/).filter(Boolean));
  return HUGGING_FACE_OAUTH_SCOPES.split(" ").every((scope) => actual.has(scope));
}

function readCookie(header: string, name: string): string | null {
  for (const part of header.split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return value.join("=");
  }
  return null;
}

function requiredEnvironment(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
}
