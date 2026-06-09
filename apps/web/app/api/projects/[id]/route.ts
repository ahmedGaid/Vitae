import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { achievement, document, event, person, project, projectPerson, projectSkill, skill } from "@/db/schema";
import { mergeProposed, normalizePeople, type Edits } from "@/lib/suggestion";
import { normalizeAchievements, reconcileAchievements, reconcilePeople, updateProject } from "@/lib/project";

// A project with its linked skills, people, and documents.
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const { id } = await params;

  const [proj] = await db
    .select()
    .from(project)
    .where(and(eq(project.id, id), eq(project.userId, userId)));
  if (!proj) return NextResponse.json({ error: "not found" }, { status: 404 });

  const skills = await db
    .select({ id: skill.id, name: skill.name, category: skill.category })
    .from(projectSkill)
    .innerJoin(skill, eq(projectSkill.skillId, skill.id))
    .where(eq(projectSkill.projectId, id));

  const people = await db
    .select({ id: person.id, name: person.name, kind: person.kind, role: projectPerson.roleOnProject })
    .from(projectPerson)
    .innerJoin(person, eq(projectPerson.personId, person.id))
    .where(eq(projectPerson.projectId, id));

  const documents = await db
    .select({ id: document.id, path: document.path, url: document.url, notes: document.notes })
    .from(document)
    .where(eq(document.projectId, id));

  return NextResponse.json({ project: proj, skills, people, documents });
}

// Edit a project's fields + skills.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const { id } = await params;

  const [existing] = await db
    .select({ id: project.id })
    .from(project)
    .where(and(eq(project.id, id), eq(project.userId, userId)));
  if (!existing) return NextResponse.json({ error: "not found" }, { status: 404 });

  let edits: Edits = {};
  let people: ReturnType<typeof normalizePeople> = [];
  let achievements: ReturnType<typeof normalizeAchievements> | null = null;
  try {
    const body = (await req.json()) as Record<string, unknown>;
    edits = (body.edits ?? body) as Edits;
    if (body.people !== undefined) people = normalizePeople(body.people);
    if (body.achievements !== undefined) achievements = normalizeAchievements(body.achievements);
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }
  if (!edits.name || !String(edits.name).trim()) {
    return NextResponse.json({ error: "name is required" }, { status: 400 });
  }
  const resolved = mergeProposed({}, edits);

  await db.transaction(async (tx) => {
    await updateProject(tx, userId, id, resolved);
    await reconcilePeople(tx, userId, id, people);
    if (achievements !== null) await reconcileAchievements(tx, userId, id, achievements);
  });
  return NextResponse.json({ id, status: "updated" });
}

// Delete a project (and its links/events/docs). Non-destructive to captured
// signals and to the shared skills vocabulary — only this project's rows go.
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { userId } = await auth();
  if (!userId) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const { id } = await params;

  const [existing] = await db
    .select({ id: project.id })
    .from(project)
    .where(and(eq(project.id, id), eq(project.userId, userId)));
  if (!existing) return NextResponse.json({ error: "not found" }, { status: 404 });

  await db.transaction(async (tx) => {
    await tx.delete(projectSkill).where(eq(projectSkill.projectId, id));
    await tx.delete(projectPerson).where(eq(projectPerson.projectId, id));
    await tx.delete(event).where(eq(event.projectId, id));
    await tx.delete(document).where(eq(document.projectId, id));
    await tx.delete(achievement).where(eq(achievement.projectId, id));
    await tx.delete(project).where(and(eq(project.id, id), eq(project.userId, userId)));
  });
  return NextResponse.json({ status: "deleted" });
}
