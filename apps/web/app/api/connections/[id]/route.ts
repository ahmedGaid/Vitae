import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { connection } from "@/db/schema";

// Disconnect a source. Non-destructive to already-imported signals — it only
// removes the stored token + link; the evidence it produced stays.
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const { id } = await params;

  const deleted = await db
    .delete(connection)
    .where(and(eq(connection.id, id), eq(connection.userId, userId)))
    .returning({ id: connection.id });

  if (deleted.length === 0) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
