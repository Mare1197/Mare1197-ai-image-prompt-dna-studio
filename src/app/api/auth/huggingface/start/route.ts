import { NextResponse } from "next/server";
import { createOAuthAttempt, validateLocalRedirect } from "@/infrastructure/auth/huggingface-oauth";
import {
  createOAuthAttemptCookie,
  parseEncryptionKey,
  sealOAuthAttempt,
} from "@/infrastructure/auth/encrypted-session";

export async function GET(request: Request): Promise<Response> {
  try {
    const clientId = requiredEnvironment("HF_OAUTH_CLIENT_ID");
    const redirectUri = requiredEnvironment("HF_OAUTH_REDIRECT_URI");
    const key = parseEncryptionKey(requiredEnvironment("HF_SESSION_ENCRYPTION_KEY"));
    const oauth = await createOAuthAttempt({ clientId, redirectUri });
    const returnTo = validateLocalRedirect(new URL(request.url).searchParams.get("returnTo"));
    const sealed = await sealOAuthAttempt(
      {
        state: oauth.state,
        codeVerifier: oauth.codeVerifier,
        returnTo,
        createdAt: new Date().toISOString(),
      },
      key,
    );
    const response = NextResponse.redirect(oauth.authorizationUrl, 302);
    response.headers.append("Set-Cookie", createOAuthAttemptCookie(sealed));
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch {
    return NextResponse.json(
      { error: "Hugging Face OAuth is not safely configured" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}

function requiredEnvironment(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
}
