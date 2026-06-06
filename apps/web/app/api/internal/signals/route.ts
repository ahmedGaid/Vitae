import { NextRequest, NextResponse } from "next/server";
import { eq, asc } from "drizzle-orm";
import { db } from "@/db";
import { signal } from "@/db/schema";
import { workerAuthorized } from "@/lib/workerauth";

// Worker pulls unprocessed signals off the queue. Authed by WORKER_SECRET.
export async function GET(req: NextRequest) {
  if (!workerAuthorized(req)) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  const limitParam = Number(req.nextUrl.searchParams.get("limit") ?? "1000");
  const limit = Math.min(Math.max(limitParam, 1), 5000);

  const rows = await db
    .select({
      id: signal.id,
      userId: signal.userId,
      kind: signal.kind,
      sourcePath: signal.sourcePath,
      payload: signal.payload,
      capturedAt: signal.capturedAt,
    })
    .from(signal)
    .where(eq(signal.processed, false))
    .orderBy(asc(signal.capturedAt))
    .limit(limit);

  return NextResponse.json({ signals: rows });
}
