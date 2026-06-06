/**
 * Resolve (find-or-create) the app_user row for a signed-in Clerk user.
 * `db` is typed from the real Drizzle handle via `import type` (erased at
 * runtime) so importing this module never opens a DB connection — the unit test
 * passes a fake cast to Db.
 */
import { eq } from "drizzle-orm";
import { appUser } from "@/db/schema";
import type { db as realDb } from "@/db";

export type Db = typeof realDb;

export type AppUserInput = {
  id: string;
  email: string;
  displayName?: string | null;
};

export type AppUserRow = {
  id: string;
  email: string;
  displayName: string | null;
  createdAt: Date;
};

/**
 * Returns the existing app_user, or creates it on first sign-in.
 * Idempotent: a concurrent first-call won't duplicate (insert is a no-op on
 * conflict, then we re-read the row the other writer created).
 */
export async function resolveAppUser(
  db: Db,
  input: AppUserInput,
): Promise<AppUserRow> {
  const existing = await db.select().from(appUser).where(eq(appUser.id, input.id));
  if (existing.length > 0) return existing[0];

  const inserted = await db
    .insert(appUser)
    .values({
      id: input.id,
      email: input.email,
      displayName: input.displayName ?? null,
    })
    .onConflictDoNothing()
    .returning();
  if (inserted.length > 0) return inserted[0];

  const reread = await db.select().from(appUser).where(eq(appUser.id, input.id));
  return reread[0];
}
