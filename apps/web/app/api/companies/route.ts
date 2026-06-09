import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { company } from "@/db/schema";

// The user's companies — used to autocomplete the company field when editing a
// project (so the same company resolves to one row across projects).
export async function GET() {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const companies = await db
    .select({ id: company.id, name: company.name })
    .from(company)
    .where(eq(company.userId, userId))
    .orderBy(asc(company.name));
  return NextResponse.json({ companies });
}
