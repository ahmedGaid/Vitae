/**
 * Integration check for the evidence-based CV (Phase 1) against the real DB (no
 * HTTP/LLM). Seeds projects (one with evidence) via the shared insertProject,
 * then checks that:
 *   - assembleCv returns bundles most-recent-first, with evidence + skills,
 *   - skill usage is computed from project_skill links (not skill.usage_count),
 *   - extractiveCv backs EVERY claim with >=1 evidence ref (the grounding rule),
 *   - a user with no projects yields an empty CV (no hallucination).
 *
 *   cd apps/web && npx tsx --env-file=.env.local scripts/verify-cv.ts
 */
import assert from "node:assert/strict";
import { eq } from "drizzle-orm";
import { db } from "../db";
import { appUser, event, project, projectSkill, skill } from "../db/schema";
import { insertProject } from "../lib/project";
import { assembleCv } from "../lib/cv-build";
import { extractiveCv } from "../lib/cv";

const U = "user_cv_test";
const EMPTY = "user_cv_empty";

async function cleanup(u: string) {
  await db.delete(event).where(eq(event.userId, u));
  const projs = await db.select({ id: project.id }).from(project).where(eq(project.userId, u));
  for (const p of projs) await db.delete(projectSkill).where(eq(projectSkill.projectId, p.id));
  await db.delete(project).where(eq(project.userId, u));
  await db.delete(skill).where(eq(skill.userId, u));
  await db.delete(appUser).where(eq(appUser.id, u));
}

async function main() {
  await cleanup(U);
  await cleanup(EMPTY);
  await db.insert(appUser).values({ id: U, email: "cv@test.local" });
  await db.insert(appUser).values({ id: EMPTY, email: "cvempty@test.local" });

  // Recent project, WITH evidence.
  await db.transaction((tx) =>
    insertProject(
      tx,
      U,
      { name: "EAM Data Migration", description: "Migrated asset data into Oracle EAM.", category: "Company", role: "Lead", company: "", tags: [], skills: ["PL/SQL", "Oracle EAM"], dateStart: "2024-01-01", dateEnd: "2024-12-31" },
      { source: "ai_suggested", confidence: 0.8, evidence: { files: 37, commits: 212, signal_ids: ["a", "b"] } },
    ),
  );
  // Older project, shares PL/SQL.
  await db.transaction((tx) =>
    insertProject(
      tx,
      U,
      { name: "Billing Portal", description: "Self-service billing portal.", category: "Company", role: "", company: "", tags: [], skills: ["PL/SQL", "React"], dateStart: "2019-06-01", dateEnd: "2019-12-01" },
      { source: "manual", confidence: null },
    ),
  );

  const { bundles, skills: cvSkills } = await assembleCv(db, U);

  assert.equal(bundles.length, 2, "two projects assembled");
  assert.equal(bundles[0].name, "EAM Data Migration", "most-recent-first ordering");
  assert.ok(bundles[0].skills.includes("PL/SQL"), "skills aggregated onto the bundle");

  const plsql = cvSkills.find((s) => s.name === "PL/SQL");
  assert.ok(plsql, "PL/SQL present in skills section");
  assert.equal(plsql!.projectCount, 2, "usage computed from project_skill links (not usage_count)");
  assert.equal((plsql!.firstUse ?? "").slice(0, 4), "2019", "firstUse from earliest project");
  assert.equal((plsql!.lastUse ?? "").slice(0, 4), "2024", "lastUse from latest project");

  const cv = extractiveCv(bundles, cvSkills);
  assert.equal(cv.experience.length, 2);
  for (const c of cv.experience) assert.ok(c.refs.length >= 1, "every claim is backed by >=1 evidence ref");
  const eam = cv.experience.find((c) => c.text.startsWith("EAM Data Migration"));
  assert.ok(eam, "EAM claim present");
  assert.equal(eam!.refs[0].summary, "212 commits · 37 documents", "receipts surfaced on the claim");

  // Empty user → empty CV (the "no hallucination" floor).
  const empty = await assembleCv(db, EMPTY);
  assert.equal(empty.bundles.length, 0, "no projects → no bundles");
  assert.equal(extractiveCv(empty.bundles, empty.skills).summary, null, "no data → null summary");

  await cleanup(U);
  await cleanup(EMPTY);
  console.log("✓ CV integration: evidence-backed bundles, link-derived skill usage, every claim grounded, empty-safe");
  process.exit(0);
}

main().catch(async (e) => {
  console.error("✗ CV integration FAILED:", e.message);
  try { await cleanup(U); await cleanup(EMPTY); } catch {}
  process.exit(1);
});
