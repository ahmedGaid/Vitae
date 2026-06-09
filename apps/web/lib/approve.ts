/**
 * Approve a suggestion: create the real project (+ event + project_skill) rows
 * from the proposed JSON (optionally edited), all in ONE transaction, and mark
 * the suggestion approved. Extracted from the route so it can be integration-
 * tested directly against the DB (the route only adds Clerk auth on top).
 */
import { and, eq } from "drizzle-orm";
import { suggestion } from "@/db/schema";
import { mergeProposed, type Edits, type Proposed } from "@/lib/suggestion";
import { insertProject } from "@/lib/project";
import { collectVocabAdds, type VocabAdds } from "@/lib/vocabulary";
import { addVocab, getLists } from "@/lib/vocabulary-store";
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
  add: VocabAdds = {},
): Promise<{ projectId: string; skills: number }> {
  const [sugg] = await db
    .select()
    .from(suggestion)
    .where(and(eq(suggestion.id, suggestionId), eq(suggestion.userId, userId)));
  if (!sugg) throw new ApproveError(404, "not found");
  if (sugg.status !== "pending") throw new ApproveError(409, `already ${sugg.status}`);

  const resolved = mergeProposed(sugg.proposed as Proposed, edits);

  // Type-safe validation: rejects cross-type values (e.g. a skill typed into
  // category) and collects the new values the user chose to save to their lists.
  const lists = await getLists(db, userId);
  const toAdd = collectVocabAdds(resolved, lists, add); // throws VocabConflictError (422)

  return db.transaction(async (tx) => {
    const projectId = await insertProject(tx, userId, resolved, {
      source: "ai_suggested",
      confidence: sugg.confidence,
      evidence: sugg.evidence, // carry the provenance onto the project
    });
    for (const { type, value } of toAdd) {
      await addVocab(tx, userId, type, value);
    }
    await tx.update(suggestion).set({ status: "approved" }).where(eq(suggestion.id, suggestionId));
    return { projectId, skills: resolved.skills.length };
  });
}
