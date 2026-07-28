import { NextResponse } from "next/server";
import {
  clearOAuthAttemptCookie,
  clearProviderCookie,
} from "@/infrastructure/auth/encrypted-session";

export async function POST(request: Request): Promise<Response> {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: "Cross-origin disconnect rejected" }, { status: 403 });
  }
  const response = NextResponse.json({ connected: false });
  response.headers.append("Set-Cookie", clearProviderCookie());
  response.headers.append("Set-Cookie", clearOAuthAttemptCookie());
  response.headers.set("Cache-Control", "no-store");
  return response;
}
