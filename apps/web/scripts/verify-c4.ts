/**
 * Integration check for C4 against the real DB (no HTTP/Clerk layer).
 * Seeds a test user + two pending suggestions, approves one (with edits),
 * rejects the other, asserts the resulting rows, then cleans up.
 *
 *   cd apps/web && npx tsx scripts/verify-c4.ts
 */
import { config } from "dotenv";
config({ path: [".env.local", ".env"] });

import assert from "node:assert/strict";
import { and, eq } from "drizzle-orm";
import { db } from "../db";
import {
  appUser, event, project, projectSkill, skill, suggestion,
} from "../db/schema";
import { approveSuggestion } from "../lib/approve";

const U = "user_c4_test";

function pendingSuggestion(name: string, skills: string[]) {
  return {
    userId: U,
    kind: "project",
    proposed: { name, description: "d", category: "Company", skills,
                date_start: "2022-01-01", date_end: "2023-01-01" },
    evidence: { files: 3, commits: 1, signal_ids: ["x"] },
    confidence: 0.8,
    status: "pending",
  };
}

async function cleanup() {
  // FK-safe order
  await db.delete(event).where(eq(event.userId, U));
  const projs = await db.select({ id: project.id }).from(project).where(eq(project.userId, U));
  for (const p of projs) await db.delete(projectSkill).where(eq(projectSkill.projectId, p.id));
  await db.delete(project).where(eq(project.userId, U));
  await db.delete(skill).where(eq(skill.userId, U));
  await db.delete(suggestion).where(eq(suggestion.userId, U));
  await db.delete(appUser).where(eq(appUser.id, U));
}

async function main() {
  await cleanup();
  await db.insert(appUser).values({ id: U, email: "c4@test.local" });
  const [s1] = await db.insert(suggestion).values(pendingSuggestion("Orig A", ["SQL"]))
    .returning({ id: suggestion.id });
  const [s2] = await db.insert(suggestion).values(pendingSuggestion("Orig B", ["Go"]))
    .returning({ id: suggestion.id });

  // 1) Approve s1 WITH edits (name + skills changed).
  const res = await approveSuggestion(db, U, s1.id, { name: "Edited A", skills: "SQL, React" });
  assert.ok(res.projectId, "approve returns a projectId");
  assert.equal(res.skills, 2, "two skills linked");

  // project row created with edited name + ai_suggested source
  const projs = await db.select().from(project).where(eq(project.userId, U));
  assert.equal(projs.length, 1, "exactly one project created (only the approved one)");
  assert.equal(projs[0].name, "Edited A", "edited name persisted, not original");
  assert.equal(projs[0].source, "ai_suggested");
  assert.equal(projs[0].startDate, "2022-01-01", "date carried from proposal");

  // event created
  const evs = await db.select().from(event).where(eq(event.projectId, projs[0].id));
  assert.equal(evs.length, 1, "one started_project event");
  assert.equal(evs[0].type, "started_project");

  // skills + join rows
  const sks = await db.select().from(skill).where(eq(skill.userId, U));
  assert.equal(sks.length, 2, "two skill rows (SQL, React)");
  const links = await db.select().from(projectSkill).where(eq(projectSkill.projectId, projs[0].id));
  assert.equal(links.length, 2, "two project_skill links");

  // suggestion now approved
  const [a1] = await db.select().from(suggestion).where(eq(suggestion.id, s1.id));
  assert.equal(a1.status, "approved");

  // 2) Reject s2 -> status rejected, NO new records
  await db.update(suggestion).set({ status: "rejected" })
    .where(and(eq(suggestion.id, s2.id), eq(suggestion.userId, U)));
  const [a2] = await db.select().from(suggestion).where(eq(suggestion.id, s2.id));
  assert.equal(a2.status, "rejected");
  const projsAfter = await db.select().from(project).where(eq(project.userId, U));
  assert.equal(projsAfter.length, 1, "reject created no project");

  await cleanup();
  console.log("✓ C4 integration: approve creates project+event+2 skills (edited), reject creates none");
  process.exit(0);
}

main().catch(async (e) => {
  console.error("✗ C4 integration FAILED:", e.message);
  try { await cleanup(); } catch {}
  process.exit(1);
});
