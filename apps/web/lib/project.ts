/**
 * Shared project creation: insert a project (+ upserted skills + project_skill
 * links + a started_project timeline event) inside a caller-provided transaction.
 * Used by both the approval flow (lib/approve.ts) and manual create
 * (POST /api/projects) so the timeline is populated consistently either way.
 */
import { event, project, projectSkill, skill } from "@/db/schema";
import type { ResolvedProject } from "@/lib/suggestion";
import type { Db } from "@/lib/user";

// The transaction object passed to db.transaction(async (tx) => ...).
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

export async function insertProject(
  tx: Tx,
  userId: string,
  resolved: ResolvedProject,
  opts: { source: "manual" | "ai_suggested"; confidence: number | null },
): Promise<string> {
  const [proj] = await tx
    .insert(project)
    .values({
      userId,
      name: resolved.name,
      description: resolved.description || null,
      startDate: resolved.dateStart,
      endDate: resolved.dateEnd,
      confidence: opts.confidence,
      source: opts.source,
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
    occurredAt: resolved.dateStart ? new Date(`${resolved.dateStart}T00:00:00Z`) : new Date(),
    projectId: proj.id,
    source: opts.source,
  });

  return proj.id;
}
