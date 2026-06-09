/**
 * Integration check for C6 FTS retrieval against the real DB (no HTTP/LLM).
 * Seeds a user + projects (with skills) via the shared insertProject, then
 * checks that retrieveContexts finds the right projects by skill / description
 * and returns NOTHING for an unrelated question (the "I don't know" path).
 *
 *   cd apps/web && npx tsx --env-file=.env.local scripts/verify-c6.ts
 */
import assert from "node:assert/strict";
import { eq } from "drizzle-orm";
import { db } from "../db";
import { appUser, event, project, projectSkill, skill } from "../db/schema";
import { insertProject } from "../lib/project";
import { retrieveContexts } from "../lib/retrieval";

const U = "user_c6_test";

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
  await db.insert(appUser).values({ id: U, email: "c6@test.local" });

  await db.transaction((tx) =>
    insertProject(tx, U, {
      name: "Oracle Billing Migration", description: "Migrated the billing module to a new Oracle EBS instance.",
      category: "Company", role: "", company: "", tags: [], skills: ["PL/SQL", "Oracle EBS"], dateStart: "2021-01-01", dateEnd: "2021-12-31",
    }, { source: "ai_suggested", confidence: 0.8 }));
  await db.transaction((tx) =>
    insertProject(tx, U, {
      name: "Customer Portal", description: "Built a self-service customer portal.",
      category: "Company", role: "", company: "", tags: [], skills: ["React", "TypeScript"], dateStart: "2023-06-01", dateEnd: "2024-01-01",
    }, { source: "manual", confidence: null }));

  // 1) skill-driven retrieval: PL/SQL question finds ONLY the Oracle project
  const plsql = await retrieveContexts(db, U, "What projects used PL/SQL?");
  assert.equal(plsql.length, 1, "PL/SQL question retrieves exactly one project");
  assert.equal(plsql[0].name, "Oracle Billing Migration");
  assert.ok(plsql[0].skills.includes("PL/SQL"), "skills are aggregated for the prompt");

  // 2) description/name-driven retrieval works too
  const portal = await retrieveContexts(db, U, "Tell me about the customer portal");
  assert.equal(portal.length, 1, "portal question retrieves the portal project");
  assert.equal(portal[0].name, "Customer Portal");

  // 3) unrelated question retrieves nothing -> the API answers "I don't know"
  const none = await retrieveContexts(db, U, "What did I do in aerospace manufacturing?");
  assert.equal(none.length, 0, "irrelevant question retrieves no evidence (no hallucination)");

  await cleanup();
  console.log("✓ C6 integration: FTS retrieval by skill + description, empty on irrelevant query");
  process.exit(0);
}

main().catch(async (e) => {
  console.error("✗ C6 integration FAILED:", e.message);
  try { await cleanup(); } catch {}
  process.exit(1);
});
