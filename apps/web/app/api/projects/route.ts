import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { project } from "@/db/schema";
import { mergeProposed, normalizePeople, type Edits } from "@/lib/suggestion";
import { insertProject } from "@/lib/project";
import { collectVocabAdds, type VocabAdds } from "@/lib/vocabulary";
import { addVocab, getLists } from "@/lib/vocabulary-store";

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
  let add: VocabAdds = {};
  let people: ReturnType<typeof normalizePeople> = [];
  try {
    const body = (await req.json()) as Record<string, unknown>;
    edits = (body.edits ?? body) as Edits; // tolerate a bare edits object
    if (body.add && typeof body.add === "object") add = body.add as VocabAdds;
    if (body.people !== undefined) people = normalizePeople(body.people);
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }
  const resolved = mergeProposed({}, edits);
  if (!resolved.name || resolved.name === "Untitled project") {
    if (!edits.name || !String(edits.name).trim()) {
      return NextResponse.json({ error: "name is required" }, { status: 400 });
    }
  }

  // Same type-safe validation + opt-in vocabulary save as the approve flow.
  const lists = await getLists(db, userId);
  let toAdd;
  try {
    toAdd = collectVocabAdds(resolved, lists, add); // throws VocabConflictError (422)
  } catch (e) {
    const status = (e as { status?: unknown })?.status;
    if (typeof status === "number") {
      return NextResponse.json({ error: (e as Error).message }, { status });
    }
    throw e;
  }

  const projectId = await db.transaction(async (tx) => {
    const id = await insertProject(tx, userId, resolved, { source: "manual", confidence: null, people });
    for (const { type, value } of toAdd) await addVocab(tx, userId, type, value);
    return id;
  });
  return NextResponse.json({ id: projectId, status: "created" }, { status: 201 });
}
