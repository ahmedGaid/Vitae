import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { document, person, project, projectPerson, projectSkill, skill } from "@/db/schema";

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
