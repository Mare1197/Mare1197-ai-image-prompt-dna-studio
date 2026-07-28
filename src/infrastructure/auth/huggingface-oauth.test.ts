import {
  HUGGING_FACE_AUTHORIZE_URL,
  HUGGING_FACE_OAUTH_SCOPES,
  createOAuthAttempt,
  validateLocalRedirect,
} from "./huggingface-oauth";
import {
  clearProviderCookie,
  createProviderCookie,
  openProviderSession,
  sealProviderSession,
  sealOAuthAttempt,
} from "./encrypted-session";
import { GET as handleCallback } from "@/app/api/auth/huggingface/callback/route";

const oauthConfig = {
  clientId: "test-client",
  redirectUri: "https://studio.example.test/api/auth/huggingface/callback",
};

describe("Hugging Face OAuth PKCE", () => {
  it("creates a 43-128 character verifier and its S256 challenge", async () => {
    const attempt = await createOAuthAttempt(oauthConfig);

    expect(attempt.codeVerifier.length).toBeGreaterThanOrEqual(43);
    expect(attempt.codeVerifier.length).toBeLessThanOrEqual(128);
    expect(attempt.codeVerifier).toMatch(/^[A-Za-z0-9._~-]+$/);

    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(attempt.codeVerifier),
    );
    const expectedChallenge = Buffer.from(digest).toString("base64url");
    expect(attempt.codeChallenge).toBe(expectedChallenge);
  });

  it("uses the official authorize endpoint, S256, and exact narrow scopes", async () => {
    const attempt = await createOAuthAttempt(oauthConfig);
    const url = new URL(attempt.authorizationUrl);

    expect(url.origin + url.pathname).toBe(HUGGING_FACE_AUTHORIZE_URL);
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("scope")).toBe(HUGGING_FACE_OAUTH_SCOPES);
    expect(HUGGING_FACE_OAUTH_SCOPES).toBe("openid profile inference-api");
  });

  it("rejects callback state mismatch, skips token exchange, and clears the one-time cookie", async () => {
    const key = Uint8Array.from({ length: 32 }, (_, index) => index + 1);
    const encodedKey = Buffer.from(key).toString("base64url");
    vi.stubEnv("HF_SESSION_ENCRYPTION_KEY", encodedKey);
    vi.stubEnv("HF_OAUTH_CLIENT_ID", "test-client");
    vi.stubEnv("HF_OAUTH_REDIRECT_URI", oauthConfig.redirectUri);
    const tokenFetch = vi.fn();
    vi.stubGlobal("fetch", tokenFetch);
    const sealedAttempt = await sealOAuthAttempt(
      {
        state: "matching-state-with-at-least-thirty-two-characters",
        codeVerifier: "v".repeat(64),
        returnTo: "/studio",
        createdAt: new Date().toISOString(),
      },
      key,
    );

    const response = await handleCallback(
      new Request(
        "https://studio.example.test/api/auth/huggingface/callback?code=code&state=mismatched-state-with-at-least-32-chars",
        { headers: { cookie: `__Host-hf_oauth_attempt=${sealedAttempt}` } },
      ),
    );

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toContain("hf=connection-failed");
    expect(response.headers.get("set-cookie")).toContain(
      "__Host-hf_oauth_attempt=; Path=/; Max-Age=0",
    );
    expect(response.headers.get("set-cookie")).not.toContain(
      "__Host-hf_provider_session=",
    );
    expect(tokenFetch).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("allows only local post-callback redirects", () => {
    expect(validateLocalRedirect("/studio?connected=1")).toBe(
      "/studio?connected=1",
    );
    expect(validateLocalRedirect("https://evil.example/steal")).toBe("/studio");
    expect(validateLocalRedirect("//evil.example/steal")).toBe("/studio");
  });
});

describe("encrypted provider sessions", () => {
  const key = Uint8Array.from({ length: 32 }, (_, index) => index + 1);
  const session = {
    accessToken: "hf_secret_access_token",
    tokenType: "Bearer",
    scope: HUGGING_FACE_OAUTH_SCOPES,
    subject: "user-123",
    expiresAt: "2026-07-22T12:00:00.000Z",
  } as const;

  it("uses AES-GCM and never serializes a plaintext token", async () => {
    const sealed = await sealProviderSession(session, key);

    expect(sealed).not.toContain(session.accessToken);
    await expect(openProviderSession(sealed, key)).resolves.toEqual(session);

    const tampered = `${sealed.slice(0, -1)}${sealed.endsWith("A") ? "B" : "A"}`;
    await expect(openProviderSession(tampered, key)).rejects.toThrow();
  });

  it("serializes only HttpOnly Secure SameSite=Lax host cookies", async () => {
    const sealed = await sealProviderSession(session, key);
    const cookie = createProviderCookie(sealed);

    expect(cookie).toContain("__Host-hf_provider_session=");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("SameSite=Lax");
    expect(cookie).toContain("Path=/");
    expect(cookie).not.toContain(session.accessToken);
    expect(clearProviderCookie()).toContain("Max-Age=0");
  });
});
