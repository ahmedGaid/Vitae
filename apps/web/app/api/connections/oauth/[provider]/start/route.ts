import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { buildAuthUrl, isOAuthProvider, oauthConfigured } from "@/lib/oauth";

export const runtime = "nodejs";

// Kick off an OAuth connect: set a state cookie (CSRF) and redirect to the
// provider's consent screen. Only reachable when the provider's app creds are set.
export async function GET(req: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  const { userId } = await auth();
  if (!userId) return NextResponse.redirect(new URL("/sign-in", req.nextUrl.origin));
  const { provider } = await params;

  if (!isOAuthProvider(provider) || !oauthConfigured(provider)) {
    return NextResponse.redirect(new URL("/settings?oauth=unavailable", req.nextUrl.origin));
  }

  const redirectUri = `${req.nextUrl.origin}/api/connections/oauth/${provider}/callback`;
  const state = crypto.randomUUID();
  const url = buildAuthUrl(provider, redirectUri, state);
  if (!url) return NextResponse.redirect(new URL("/settings?oauth=unavailable", req.nextUrl.origin));

  const res = NextResponse.redirect(url);
  res.cookies.set("vitae_oauth_state", `${provider}:${state}`, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 600,
  });
  return res;
}
