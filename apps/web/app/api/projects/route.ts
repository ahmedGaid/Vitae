import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { project } from "@/db/schema";
import { mergeProposed, type Edits } from "@/lib/suggestion";
import { insertProject } from "@/lib/project";

// List the caller's projects.
export async function GET() {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const rows = await db
    .select()
    .from(project)
    .where(eq(project.userId, userId))
    .orderBy(desc(project.startDate));
  return NextResponse.json({ projects: rows });
}

// Manually create a project (secondary path / correction). Also writes a
// started_project timeline event so it shows up immediately.
export async function POST(req: NextRequest) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  let edits: Edits = {};
  try {
    edits = (await req.json()) as Edits;
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }
  const resolved = mergeProposed({}, edits);
  if (!resolved.name || resolved.name === "Untitled project") {
    if (!edits.name || !String(edits.name).trim()) {
      return NextResponse.json({ error: "name is required" }, { status: 400 });
    }
  }

  const projectId = await db.transaction((tx) =>
    insertProject(tx, userId, resolved, { source: "manual", confidence: null }),
  );
  return NextResponse.json({ id: projectId, status: "created" }, { status: 201 });
}
