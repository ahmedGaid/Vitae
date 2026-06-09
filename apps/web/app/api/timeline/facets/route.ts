import { NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { company, project, skill } from "@/db/schema";

// Filter options for the Timeline Explorer: the user's projects, companies, and
// skills. Kept separate from /api/timeline so the dropdowns load once and don't
// re-fetch on every filter change.
export async function GET() {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  const [projects, companies, skills] = await Promise.all([
    db.select({ id: project.id, name: project.name }).from(project).where(eq(project.userId, userId)).orderBy(asc(project.name)),
    db.select({ id: company.id, name: company.name }).from(company).where(eq(company.userId, userId)).orderBy(asc(company.name)),
    db.select({ id: skill.id, name: skill.name }).from(skill).where(eq(skill.userId, userId)).orderBy(asc(skill.name)),
  ]);

  return NextResponse.json({ projects, companies, skills });
}
