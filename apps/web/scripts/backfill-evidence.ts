/**
 * One-off backfill: copy `evidence` from already-approved suggestions onto the
 * project rows that were created before project.evidence existed (migration 0004).
 * Idempotent — only fills projects whose evidence is still NULL, matched by
 * user + project name. Ambiguous matches (same name twice) are skipped + logged.
 *
 *   cd apps/web && npx tsx --env-file=.env.local scripts/backfill-evidence.ts
 */
import { and, eq, isNull } from "drizzle-orm";
import { db } from "../db";
import { project, suggestion } from "../db/schema";
import { hasEvidence } from "../lib/evidence";

async function main() {
  const approved = await db
    .select()
    .from(suggestion)
    .where(eq(suggestion.status, "approved"));

  let filled = 0;
  let skipped = 0;
  for (const s of approved) {
    if (s.kind !== "project" || !hasEvidence(s.evidence)) continue;
    const name = (s.proposed as { name?: unknown })?.name;
    if (typeof name !== "string" || !name.trim()) continue;

    const matches = await db
      .select({ id: project.id })
      .from(project)
      .where(
        and(
          eq(project.userId, s.userId),
          eq(project.name, name.trim()),
          isNull(project.evidence),
        ),
      );

    if (matches.length === 0) continue;
    if (matches.length > 1) {
      console.warn(`! ambiguous: ${matches.length} projects named "${name}" for ${s.userId} — skipped`);
      skipped++;
      continue;
    }
    await db.update(project).set({ evidence: s.evidence }).where(eq(project.id, matches[0].id));
    filled++;
    console.log(`✓ ${name}`);
  }

  console.log(`\nBackfill done: ${filled} filled, ${skipped} skipped (ambiguous).`);
  process.exit(0);
}

main().catch((e) => {
  console.error("✗ backfill FAILED:", e.message);
  process.exit(1);
});
