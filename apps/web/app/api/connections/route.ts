import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { connection } from "@/db/schema";
import { PROVIDERS, isProviderId, getProvider } from "@/lib/connectors";
import { verifyGitHubToken } from "@/lib/github";
import { oauthConfigured } from "@/lib/oauth";

export const runtime = "nodejs"; // verifyGitHubToken does network I/O

// List the user's connections (never the token) + the provider registry.
export async function GET() {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  const connections = await db
    .select({
      id: connection.id,
      provider: connection.provider,
      accountLabel: connection.accountLabel,
      status: connection.status,
      lastSyncedAt: connection.lastSyncedAt,
      lastSyncCount: connection.lastSyncCount,
    })
    .from(connection)
    .where(eq(connection.userId, userId));

  // OAuth providers become "live" the moment their app credentials are in the env.
  const providers = PROVIDERS.map((p) => (p.auth === "oauth" ? { ...p, live: oauthConfigured(p.id) } : p));

  return NextResponse.json({ connections, providers });
}

// Connect a provider. GitHub: body { provider:"github", token }. OAuth providers
// are registered but not yet enabled.
export async function POST(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  let body: { provider?: unknown; token?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }
  if (!isProviderId(body.provider)) return NextResponse.json({ error: "unknown provider" }, { status: 400 });
  const provider = getProvider(body.provider)!;
  if (!provider.live) {
    return NextResponse.json({ error: `${provider.label} isn't available yet — it needs OAuth setup.` }, { status: 400 });
  }

  if (provider.id === "github") {
    const token = typeof body.token === "string" ? body.token.trim() : "";
    if (!token) return NextResponse.json({ error: "a personal access token is required" }, { status: 400 });
    const account = await verifyGitHubToken(token);
    if (!account) return NextResponse.json({ error: "GitHub rejected that token" }, { status: 401 });

    const [row] = await db
      .insert(connection)
      .values({ userId, provider: "github", accountLabel: account.login, accessToken: token, status: "connected", scopes: [] })
      .onConflictDoUpdate({
        target: [connection.userId, connection.provider, connection.accountLabel],
        set: { accessToken: token, status: "connected" },
      })
      .returning({ id: connection.id });

    return NextResponse.json({ ok: true, id: row.id, accountLabel: account.login });
  }

  return NextResponse.json({ error: "unsupported provider" }, { status: 400 });
}
