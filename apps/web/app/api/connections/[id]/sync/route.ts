import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { connection, signal } from "@/db/schema";
import { checkSignal } from "@/lib/egress";
import { collectGitHubSignals } from "@/lib/github";
import type { NormalizedSignal } from "@/lib/connectors";
import { listDriveFiles, normalizeDriveSignal } from "@/lib/google-drive";
import { packTokens, unpackTokens, validAccessToken } from "@/lib/oauth";

export const runtime = "nodejs"; // network I/O to providers

// Pull fresh evidence from a connected source into the signal pipeline. The
// inserted signals (processed=false) are picked up by the worker, which
// reconstructs projects → review queue, exactly like the desktop agent's.
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const { id } = await params;

  const [conn] = await db
    .select()
    .from(connection)
    .where(and(eq(connection.id, id), eq(connection.userId, userId)));
  if (!conn) return NextResponse.json({ error: "not found" }, { status: 404 });

  if (!conn.accessToken) {
    return NextResponse.json({ error: "this connection has no token — reconnect it" }, { status: 400 });
  }

  let signals: NormalizedSignal[] = [];
  let summary: Record<string, number> = {};
  try {
    if (conn.provider === "github") {
      if (!conn.accountLabel) return NextResponse.json({ error: "reconnect this GitHub connection" }, { status: 400 });
      const c = await collectGitHubSignals(conn.accessToken, conn.accountLabel);
      signals = c.signals;
      summary = { repos: c.repos, commits: c.commits };
    } else if (conn.provider === "google_drive") {
      const tokens = unpackTokens(conn.accessToken);
      if (!tokens) return NextResponse.json({ error: "reconnect this Drive connection" }, { status: 400 });
      const { token, refreshed } = await validAccessToken("google_drive", tokens);
      if (refreshed) await db.update(connection).set({ accessToken: packTokens(refreshed) }).where(eq(connection.id, id));
      const files = await listDriveFiles(token);
      signals = files.map(normalizeDriveSignal);
      summary = { files: files.length };
    } else {
      return NextResponse.json({ error: `sync isn't available for ${conn.provider} yet` }, { status: 400 });
    }
  } catch (e) {
    await db.update(connection).set({ status: "error" }).where(eq(connection.id, id));
    const msg = e instanceof Error ? e.message : "sync failed";
    return NextResponse.json({ error: msg }, { status: 502 });
  }

  // Defense-in-depth: drop anything that wouldn't pass the egress guard.
  const safe = signals.filter((s) => checkSignal(s).ok);
  let inserted = 0;
  if (safe.length > 0) {
    const rows = safe.map((s) => ({
      userId,
      kind: s.kind,
      sourcePath: s.source_path,
      payload: s.payload as object,
      capturedAt: new Date(s.captured_at),
      dedupeKey: s.dedupe_key,
    }));
    const ins = await db
      .insert(signal)
      .values(rows)
      .onConflictDoNothing({ target: [signal.userId, signal.dedupeKey] })
      .returning({ id: signal.id });
    inserted = ins.length;
  }

  await db
    .update(connection)
    .set({ status: "connected", lastSyncedAt: sql`now()`, lastSyncCount: inserted })
    .where(eq(connection.id, id));

  return NextResponse.json({
    ok: true,
    ...summary,
    inserted,
    skipped: safe.length - inserted,
  });
}
