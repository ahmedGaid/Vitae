/**
 * Integration check for C5 against the real DB (no HTTP/Clerk).
 * Seeds a user + projects via the shared insertProject (manual + ai), then
 * checks timeline ordering/filtering and project detail joins. Cleans up.
 *
 *   cd apps/web && npx tsx --env-file=.env.local scripts/verify-c5.ts
 */
import assert from "node:assert/strict";
import { and, desc, eq, gte } from "drizzle-orm";
import { db } from "../db";
import { appUser, event, project, projectSkill, skill } from "../db/schema";
import { insertProject } from "../lib/project";

const U = "user_c5_test";

async function cleanup() {
  await db.delete(event).where(eq(event.userId, U));
  const projs = await db.select({ id: project.id }).from(project).where(eq(project.userId, U));
  for (const p of projs) await db.delete(projectSkill).where(eq(projectSkill.projectId, p.id));
  await db.delete(project).where(eq(project.userId, U));
  await db.delete(skill).where(eq(skill.userId, U));
  await db.delete(appUser).where(eq(appUser.id, U));
}

async function main() {
  await cleanup();
  await db.insert(appUser).values({ id: U, email: "c5@test.local" });

  // older + newer project, each via the shared helper (so each writes an event)
  const olderId = await db.transaction((tx) =>
    insertProject(tx, U, {
      name: "Older Project", description: "", category: "Company", role: "", company: "", tags: [],
      skills: ["SQL", "PL/SQL"], dateStart: "2021-01-01", dateEnd: "2021-12-31",
    }, { source: "ai_suggested", confidence: 0.7 }));
  const newerId = await db.transaction((tx) =>
    insertProject(tx, U, {
      name: "Newer Project", description: "", category: "Company", role: "", company: "", tags: [],
      skills: ["React"], dateStart: "2023-06-01", dateEnd: "2024-01-01",
    }, { source: "manual", confidence: null }));

  // 1) timeline newest-first
  const evs = await db
    .select({ id: event.id, title: event.title, occurredAt: event.occurredAt, type: event.type })
    .from(event)
    .where(eq(event.userId, U))
    .orderBy(desc(event.occurredAt));
  assert.equal(evs.length, 2, "two events");
  assert.equal(evs[0].title, "Newer Project", "newest event first");
  assert.equal(evs[1].title, "Older Project");

  // 2) date filter (from 2023) returns only the newer one
  const filtered = await db
    .select({ title: event.title })
    .from(event)
    .where(and(eq(event.userId, U), gte(event.occurredAt, new Date("2023-01-01"))));
  assert.equal(filtered.length, 1, "date filter narrows results");
  assert.equal(filtered[0].title, "Newer Project");

  // 3) project detail joins: older has 2 skills, newer has 1
  const olderSkills = await db
    .select({ name: skill.name })
    .from(projectSkill)
    .innerJoin(skill, eq(projectSkill.skillId, skill.id))
    .where(eq(projectSkill.projectId, olderId));
  assert.equal(olderSkills.length, 2, "older project has 2 linked skills");
  const newerSkills = await db
    .select({ name: skill.name })
    .from(projectSkill)
    .innerJoin(skill, eq(projectSkill.skillId, skill.id))
    .where(eq(projectSkill.projectId, newerId));
  assert.equal(newerSkills.length, 1, "newer project has 1 linked skill");

  await cleanup();
  console.log("✓ C5 integration: timeline ordering + date filter + project skill joins");
  process.exit(0);
}

main().catch(async (e) => {
  console.error("✗ C5 integration FAILED:", e.message);
  try { await cleanup(); } catch {}
  process.exit(1);
});
