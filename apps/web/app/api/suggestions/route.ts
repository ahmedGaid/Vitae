import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { suggestion } from "@/db/schema";

// List the caller's suggestions (default: pending), newest/highest-confidence first.
export async function GET(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  const status = req.nextUrl.searchParams.get("status") ?? "pending";
  const rows = await db
    .select()
    .from(suggestion)
    .where(and(eq(suggestion.userId, userId), eq(suggestion.status, status)))
    .orderBy(desc(suggestion.confidence), desc(suggestion.createdAt));

  return NextResponse.json({ suggestions: rows });
}
