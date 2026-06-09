import { NextRequest, NextResponse } from "next/server";
import { auth, currentUser } from "@clerk/nextjs/server";
import { db } from "@/db";
import { connection } from "@/db/schema";
import { resolveAppUser } from "@/lib/user";
import { exchangeCode, fetchAccountEmail, isOAuthProvider, packTokens } from "@/lib/oauth";

export const runtime = "nodejs";

// OAuth redirect target: verify state, exchange the code for tokens, store the
// connection, then send the user back to Settings.
export async function GET(req: NextRequest, { params }: { params: Promise<{ provider: string }> }) {
  const origin = req.nextUrl.origin;
  const back = (status: string) => NextResponse.redirect(new URL(`/settings?oauth=${status}`, origin));

  const { userId } = await auth();
  if (!userId) return NextResponse.redirect(new URL("/sign-in", origin));
  const { provider } = await params;
  if (!isOAuthProvider(provider)) return back("error");

  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const cookie = req.cookies.get("vitae_oauth_state")?.value;
  if (!code || !state || cookie !== `${provider}:${state}`) return back("error");

  const redirectUri = `${origin}/api/connections/oauth/${provider}/callback`;
  let tokens;
  try {
    tokens = await exchangeCode(provider, code, redirectUri);
  } catch {
    return back("error");
  }
  const email = (await fetchAccountEmail(provider, tokens.access)) ?? "account";

  const user = await currentUser();
  await resolveAppUser(db, {
    id: userId,
    email: user?.primaryEmailAddress?.emailAddress ?? user?.emailAddresses?.[0]?.emailAddress ?? "",
  });

  await db
    .insert(connection)
    .values({ userId, provider, accountLabel: email, accessToken: packTokens(tokens), status: "connected", scopes: [] })
    .onConflictDoUpdate({
      target: [connection.userId, connection.provider, connection.accountLabel],
      set: { accessToken: packTokens(tokens), status: "connected" },
    });

  const res = back("connected");
  res.cookies.delete("vitae_oauth_state");
  return res;
}
