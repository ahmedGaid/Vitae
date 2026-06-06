import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { suggestion } from "@/db/schema";

// Reject a suggestion: mark it rejected, create NO records.
export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const { id } = await params;

  const updated = await db
    .update(suggestion)
    .set({ status: "rejected" })
    .where(
      and(
        eq(suggestion.id, id),
        eq(suggestion.userId, userId),
        eq(suggestion.status, "pending"),
      ),
    )
    .returning({ id: suggestion.id });

  if (updated.length === 0) {
    return NextResponse.json({ error: "not found or not pending" }, { status: 404 });
  }
  return NextResponse.json({ status: "rejected" });
}
