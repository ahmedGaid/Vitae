/**
 * Integration check for controlled vocabularies + settings against the real DB
 * (no HTTP/Clerk layer). Seeds a user, exercises seed/list/add, approves a
 * suggestion with one "add to settings" value and one "use-once" value, asserts
 * the project row + vocabulary rows, and confirms a cross-type value is rejected.
 *
 *   cd apps/web && npx tsx scripts/verify-settings.ts
 */
import { config } from "dotenv";
config({ path: [".env.local", ".env"] });

import assert from "node:assert/strict";
import { eq } from "drizzle-orm";
import { db } from "../db";
import {
  appUser, event, project, projectSkill, skill, suggestion,
  userSetting, userVocabulary,
} from "../db/schema";
import { approveSuggestion } from "../lib/approve";
import { getLists, seedUser } from "../lib/vocabulary-store";
import { VocabConflictError } from "../lib/vocabulary";

const U = "user_settings_test";

async function cleanup() {
  await db.delete(event).where(eq(event.userId, U));
  const projs = await db.select({ id: project.id }).from(project).where(eq(project.userId, U));
  for (const p of projs) await db.delete(projectSkill).where(eq(projectSkill.projectId, p.id));
  await db.delete(project).where(eq(project.userId, U));
  await db.delete(skill).where(eq(skill.userId, U));
  await db.delete(suggestion).where(eq(suggestion.userId, U));
  await db.delete(userVocabulary).where(eq(userVocabulary.userId, U));
  await db.delete(userSetting).where(eq(userSetting.userId, U));
  await db.delete(appUser).where(eq(appUser.id, U));
}

function pending(name: string, proposed: Record<string, unknown>) {
  return {
    userId: U, kind: "project",
    proposed: { name, ...proposed },
    evidence: { files: 1 }, confidence: 0.7, status: "pending",
  };
}

async function main() {
  await cleanup();
  await db.insert(appUser).values({ id: U, email: "settings@test.local" });

  // 1) Seed defaults + settings anchor, idempotently.
  await seedUser(db, U);
  await seedUser(db, U); // second call must not duplicate
  let lists = await getLists(db, U);
  assert.deepEqual(lists.category.sort(), ["Company", "Freelance", "Personal"], "default categories seeded");
  const settingRows = await db.select().from(userSetting).where(eq(userSetting.userId, U));
  assert.equal(settingRows.length, 1, "exactly one user_setting row");

  // A skill the user already has (drives the cross-type test).
  await db.insert(skill).values({ userId: U, name: "Python" });

  // 2) Approve with: new category (ADD), new role (ADD), two tags (one ADD,
  //    one USE-ONCE), and skills.
  const [s1] = await db.insert(suggestion).values(pending("P1", {
    category: "Government", role: "Architect",
    tags: ["saved-tag", "once-tag"], skills: ["SQL", "Python"],
    date_start: "2022-01-01",
  })).returning({ id: suggestion.id });

  await approveSuggestion(db, U, s1.id, {
    category: "Government", role: "Architect",
    tags: ["saved-tag", "once-tag"], skills: ["SQL", "Python"],
  }, { category: ["Government"], role: ["Architect"], tag: ["saved-tag"] });

  const [proj] = await db.select().from(project).where(eq(project.userId, U));
  assert.equal(proj.category, "Government", "category persisted on project");
  assert.equal(proj.role, "Architect", "role persisted on project");
  assert.deepEqual(proj.tags, ["saved-tag", "once-tag"], "both tags on project (incl. use-once)");

  lists = await getLists(db, U);
  assert.ok(lists.category.includes("Government"), "added category saved to settings");
  assert.ok(lists.role.includes("Architect"), "added role saved to settings");
  assert.ok(lists.tag.includes("saved-tag"), "flagged tag saved to settings");
  assert.ok(!lists.tag.includes("once-tag"), "use-once tag NOT saved to settings");

  // 3) Cross-type: a known skill ("Python") typed as a category must be rejected.
  const [s2] = await db.insert(suggestion).values(pending("P2", { category: "Python" }))
    .returning({ id: suggestion.id });
  await assert.rejects(
    () => approveSuggestion(db, U, s2.id, { category: "Python" }, {}),
    (e: unknown) => e instanceof VocabConflictError && e.status === 422,
    "skill-as-category rejected with 422",
  );
  const [s2row] = await db.select().from(suggestion).where(eq(suggestion.id, s2.id));
  assert.equal(s2row.status, "pending", "rejected approve left the suggestion pending");

  await cleanup();
  console.log("✓ settings integration: seed defaults, add-to-settings vs use-once, cross-type rejection");
  process.exit(0);
}

main().catch(async (e) => {
  console.error("✗ settings integration FAILED:", e.message);
  try { await cleanup(); } catch {}
  process.exit(1);
});
