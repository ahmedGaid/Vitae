/**
 * Approve a suggestion: create the real project (+ event + project_skill) rows
 * from the proposed JSON (optionally edited), all in ONE transaction, and mark
 * the suggestion approved. Extracted from the route so it can be integration-
 * tested directly against the DB (the route only adds Clerk auth on top).
 */
import { and, eq } from "drizzle-orm";
import { event, project, projectSkill, skill, suggestion } from "@/db/schema";
import { mergeProposed, type Edits, type Proposed } from "@/lib/suggestion";
import type { Db } from "@/lib/user";

export class ApproveError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function approveSuggestion(
  db: Db,
  userId: string,
  suggestionId: string,
  edits: Edits = {},
): Promise<{ projectId: string; skills: number }> {
  const [sugg] = await db
    .select()
    .from(suggestion)
    .where(and(eq(suggestion.id, suggestionId), eq(suggestion.userId, userId)));
  if (!sugg) throw new ApproveError(404, "not found");
  if (sugg.status !== "pending") throw new ApproveError(409, `already ${sugg.status}`);

  const resolved = mergeProposed(sugg.proposed as Proposed, edits);
  const occurredAt = resolved.dateStart
    ? new Date(`${resolved.dateStart}T00:00:00Z`)
    : new Date();

  return db.transaction(async (tx) => {
    const [proj] = await tx
      .insert(project)
      .values({
        userId,
        name: resolved.name,
        description: resolved.description || null,
        startDate: resolved.dateStart,
        endDate: resolved.dateEnd,
        confidence: sugg.confidence,
        source: "ai_suggested",
      })
      .returning({ id: project.id });

    for (const name of resolved.skills) {
      const [sk] = await tx
        .insert(skill)
        .values({ userId, name })
        .onConflictDoUpdate({ target: [skill.userId, skill.name], set: { name } })
        .returning({ id: skill.id });
      await tx
        .insert(projectSkill)
        .values({ projectId: proj.id, skillId: sk.id })
        .onConflictDoNothing();
    }

    await tx.insert(event).values({
      userId,
      type: "started_project",
      title: resolved.name,
      occurredAt,
      projectId: proj.id,
      source: "ai_suggested",
    });

    await tx.update(suggestion).set({ status: "approved" }).where(eq(suggestion.id, suggestionId));

    return { projectId: proj.id, skills: resolved.skills.length };
  });
}
