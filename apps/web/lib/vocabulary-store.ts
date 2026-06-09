/**
 * DB-backed reads/writes for the per-user controlled vocabularies. Kept separate
 * from the pure logic in lib/vocabulary.ts so that module stays unit-testable.
 * Category/role/tag live in `user_vocabulary`; skills come from the `skill` table.
 */
import { and, eq } from "drizzle-orm";
import { projectSkill, skill, userSetting, userVocabulary } from "@/db/schema";
import type { Db } from "@/lib/user";
import type { Tx } from "@/lib/project";
import {
  DEFAULT_CATEGORIES,
  type FieldType,
  type Lists,
  type VocabType,
} from "@/lib/vocabulary";

// Reads run on the db handle; writes may run inside a transaction (Tx).
type Handle = Db | Tx;

/** Build the user's allowed-value lists for every controlled field. */
export async function getLists(db: Db, userId: string): Promise<Lists> {
  const vocab = await db
    .select({ type: userVocabulary.type, value: userVocabulary.value })
    .from(userVocabulary)
    .where(eq(userVocabulary.userId, userId));
  const skills = await db
    .select({ value: skill.name })
    .from(skill)
    .where(eq(skill.userId, userId));

  const lists: Lists = { category: [], role: [], tag: [], skill: [] };
  for (const v of vocab) {
    if (v.type in lists) lists[v.type as FieldType].push(v.value);
  }
  lists.skill = skills.map((s) => s.value);
  return lists;
}

/** Idempotently create the user's settings anchor + default categories. */
export async function seedUser(db: Db, userId: string): Promise<void> {
  await db.insert(userSetting).values({ userId }).onConflictDoNothing();
  for (const value of DEFAULT_CATEGORIES) {
    await db
      .insert(userVocabulary)
      .values({ userId, type: "category", value, isDefault: true })
      .onConflictDoNothing();
  }
}

/** Add a value to a user_vocabulary list (no-op if it already exists). */
export async function addVocab(
  db: Handle,
  userId: string,
  type: VocabType,
  value: string,
): Promise<void> {
  const v = value.trim();
  if (!v) return;
  await (db as Db)
    .insert(userVocabulary)
    .values({ userId, type, value: v })
    .onConflictDoNothing();
}

/** Remove a value from a user_vocabulary list. */
export async function deleteVocab(
  db: Db,
  userId: string,
  type: VocabType,
  value: string,
): Promise<void> {
  await db
    .delete(userVocabulary)
    .where(
      and(
        eq(userVocabulary.userId, userId),
        eq(userVocabulary.type, type),
        eq(userVocabulary.value, value),
      ),
    );
}

/** Add a skill to the user's skill table (no-op if it already exists). */
export async function addSkill(db: Db, userId: string, value: string): Promise<void> {
  const v = value.trim();
  if (!v) return;
  await db
    .insert(skill)
    .values({ userId, name: v })
    .onConflictDoNothing({ target: [skill.userId, skill.name] });
}

/**
 * Delete a skill by name, but only if it isn't linked to any project — skills
 * are a relational entity (project_skill FKs), so deleting one in use would
 * orphan links. Returns whether it was deleted / blocked as in-use.
 */
export async function deleteSkillByName(
  db: Db,
  userId: string,
  value: string,
): Promise<{ deleted: boolean; inUse: boolean }> {
  const [s] = await db
    .select({ id: skill.id })
    .from(skill)
    .where(and(eq(skill.userId, userId), eq(skill.name, value)));
  if (!s) return { deleted: false, inUse: false };
  const links = await db
    .select({ pid: projectSkill.projectId })
    .from(projectSkill)
    .where(eq(projectSkill.skillId, s.id))
    .limit(1);
  if (links.length) return { deleted: false, inUse: true };
  await db.delete(skill).where(eq(skill.id, s.id));
  return { deleted: true, inUse: false };
}
