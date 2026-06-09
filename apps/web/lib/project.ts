/**
 * Shared project creation: insert a project (+ upserted skills + project_skill
 * links + a started_project timeline event) inside a caller-provided transaction.
 * Used by both the approval flow (lib/approve.ts) and manual create
 * (POST /api/projects) so the timeline is populated consistently either way.
 */
import { and, eq, sql } from "drizzle-orm";
import { achievement, company, event, person, project, projectPerson, projectSkill, skill } from "@/db/schema";
import type { PersonInput, ResolvedProject } from "@/lib/suggestion";
import type { Db } from "@/lib/user";

export type AchievementInput = { description: string; impact: string; occurredOn: string };

/** Validate/trim achievement rows from a request body; drops empty descriptions. */
export function normalizeAchievements(raw: unknown): AchievementInput[] {
  if (!Array.isArray(raw)) return [];
  const out: AchievementInput[] = [];
  for (const r of raw) {
    if (!r || typeof r !== "object") continue;
    const o = r as Record<string, unknown>;
    const description = typeof o.description === "string" ? o.description.trim() : "";
    if (!description) continue;
    out.push({
      description: description.slice(0, 500),
      impact: typeof o.impact === "string" ? o.impact.trim().slice(0, 300) : "",
      occurredOn: typeof o.occurredOn === "string" && /^\d{4}-\d{2}-\d{2}$/.test(o.occurredOn) ? o.occurredOn : "",
    });
  }
  return out;
}

// The transaction object passed to db.transaction(async (tx) => ...).
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/** Skills to add / remove to move from `current` to `next` (case-insensitive). */
export function diffSkills(current: string[], next: string[]): { add: string[]; remove: string[] } {
  const cur = new Map(current.map((s) => [s.toLowerCase(), s]));
  const nxt = new Map(next.map((s) => [s.toLowerCase(), s]));
  const add = [...nxt].filter(([k]) => !cur.has(k)).map(([, v]) => v);
  const remove = [...cur].filter(([k]) => !nxt.has(k)).map(([, v]) => v);
  return { add, remove };
}

/**
 * Resolve a company by name (find-or-create, scoped to the user, case-insensitive).
 * Empty name → null (clears the link). Companies have no unique constraint, so we
 * look up first; a duplicate from a concurrent write is harmless for one user.
 */
export async function resolveCompany(tx: Tx, userId: string, name: string): Promise<string | null> {
  const n = name.trim();
  if (!n) return null;
  const [existing] = await tx
    .select({ id: company.id })
    .from(company)
    .where(and(eq(company.userId, userId), sql`lower(${company.name}) = lower(${n})`))
    .limit(1);
  if (existing) return existing.id;
  const [created] = await tx.insert(company).values({ userId, name: n }).returning({ id: company.id });
  return created.id;
}

/**
 * Reconcile the people linked to a project: find-or-create each person (updating
 * their relationship kind), set their role on this project, and drop links the
 * user removed. People themselves (the shared roster) are never deleted.
 */
export async function reconcilePeople(tx: Tx, userId: string, projectId: string, people: PersonInput[]): Promise<void> {
  const desired: { personId: string; role: string }[] = [];
  const seen = new Set<string>();
  for (const p of people) {
    const key = p.name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const [existing] = await tx
      .select({ id: person.id })
      .from(person)
      .where(and(eq(person.userId, userId), sql`lower(${person.name}) = lower(${p.name})`))
      .limit(1);
    let pid: string;
    if (existing) {
      pid = existing.id;
      if (p.kind) await tx.update(person).set({ kind: p.kind }).where(eq(person.id, pid));
    } else {
      const [created] = await tx.insert(person).values({ userId, name: p.name, kind: p.kind }).returning({ id: person.id });
      pid = created.id;
    }
    desired.push({ personId: pid, role: p.role });
  }

  const current = await tx.select({ personId: projectPerson.personId }).from(projectPerson).where(eq(projectPerson.projectId, projectId));
  const desiredIds = new Set(desired.map((d) => d.personId));
  for (const c of current) {
    if (!desiredIds.has(c.personId)) {
      await tx.delete(projectPerson).where(and(eq(projectPerson.projectId, projectId), eq(projectPerson.personId, c.personId)));
    }
  }
  for (const d of desired) {
    await tx
      .insert(projectPerson)
      .values({ projectId, personId: d.personId, roleOnProject: d.role || null })
      .onConflictDoUpdate({ target: [projectPerson.projectId, projectPerson.personId], set: { roleOnProject: d.role || null } });
  }
}

/**
 * Reconcile a project's achievements. Achievements are wholly owned by the
 * project (no shared roster like people/skills), so replace-in-place is correct:
 * clear the project's achievements and re-insert the desired set.
 */
export async function reconcileAchievements(tx: Tx, userId: string, projectId: string, items: AchievementInput[]): Promise<void> {
  await tx.delete(achievement).where(eq(achievement.projectId, projectId));
  for (const a of items) {
    await tx.insert(achievement).values({
      userId,
      projectId,
      description: a.description,
      impact: a.impact || null,
      occurredOn: a.occurredOn || null,
    });
  }
}

export async function insertProject(
  tx: Tx,
  userId: string,
  resolved: ResolvedProject,
  opts: {
    source: "manual" | "ai_suggested";
    confidence: number | null;
    // Provenance from the originating suggestion (files/commits/signal_ids/
    // sample_paths). Persisted so CV claims can show their receipts. Null for
    // manual projects.
    evidence?: unknown;
    // People the user worked with on this project (optional).
    people?: PersonInput[];
  },
): Promise<string> {
  const companyId = await resolveCompany(tx, userId, resolved.company);
  const [proj] = await tx
    .insert(project)
    .values({
      userId,
      companyId,
      name: resolved.name,
      description: resolved.description || null,
      category: resolved.category || null,
      role: resolved.role || null,
      tags: resolved.tags.length ? resolved.tags : null,
      startDate: resolved.dateStart,
      endDate: resolved.dateEnd,
      confidence: opts.confidence,
      source: opts.source,
      evidence: opts.evidence ?? null,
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

  if (opts.people && opts.people.length) {
    await reconcilePeople(tx, userId, proj.id, opts.people);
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

/**
 * Update a project's editable fields and reconcile its skill links (add new,
 * remove dropped). Scoped to the owner. Skills themselves (the shared vocabulary)
 * are never deleted — only the project↔skill links change.
 */
export async function updateProject(
  tx: Tx,
  userId: string,
  id: string,
  resolved: ResolvedProject,
): Promise<void> {
  const companyId = await resolveCompany(tx, userId, resolved.company);
  await tx
    .update(project)
    .set({
      companyId,
      name: resolved.name,
      description: resolved.description || null,
      category: resolved.category || null,
      role: resolved.role || null,
      tags: resolved.tags.length ? resolved.tags : null,
      startDate: resolved.dateStart,
      endDate: resolved.dateEnd,
    })
    .where(and(eq(project.id, id), eq(project.userId, userId)));

  const currentLinks = await tx
    .select({ skillId: projectSkill.skillId, name: skill.name })
    .from(projectSkill)
    .innerJoin(skill, eq(projectSkill.skillId, skill.id))
    .where(eq(projectSkill.projectId, id));

  const { add, remove } = diffSkills(currentLinks.map((r) => r.name), resolved.skills);

  for (const name of add) {
    const [sk] = await tx
      .insert(skill)
      .values({ userId, name })
      .onConflictDoUpdate({ target: [skill.userId, skill.name], set: { name } })
      .returning({ id: skill.id });
    await tx.insert(projectSkill).values({ projectId: id, skillId: sk.id }).onConflictDoNothing();
  }
  const removeSet = new Set(remove.map((r) => r.toLowerCase()));
  for (const link of currentLinks) {
    if (removeSet.has(link.name.toLowerCase())) {
      await tx.delete(projectSkill).where(and(eq(projectSkill.projectId, id), eq(projectSkill.skillId, link.skillId)));
    }
  }
}
