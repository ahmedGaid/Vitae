import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { person } from "@/db/schema";

// The user's roster of people — used to autocomplete when adding someone you
// worked with, so the same person resolves to one row across projects.
export async function GET() {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const people = await db
    .select({ id: person.id, name: person.name, kind: person.kind })
    .from(person)
    .where(eq(person.userId, userId))
    .orderBy(asc(person.name));
  return NextResponse.json({ people });
}
