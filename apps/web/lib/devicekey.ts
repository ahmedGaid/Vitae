/**
 * Device API keys for the desktop agent (Bearer auth).
 * The raw token is shown to the user exactly once; only its SHA-256 hash is
 * stored. Verification hashes the incoming token and looks it up.
 */
import { createHash, randomBytes } from "crypto";
import { eq } from "drizzle-orm";
import { deviceKey } from "@/db/schema";
import type { Db } from "@/lib/user";

const PREFIX = "vitae_dk_";

export function hashKey(raw: string): string {
  return createHash("sha256").update(raw).digest("hex");
}

/** Mint a new raw token + its hash. Raw is returned to the user once. */
export function generateDeviceKey(): { raw: string; hash: string } {
  const raw = PREFIX + randomBytes(24).toString("base64url");
  return { raw, hash: hashKey(raw) };
}

/** Pull the Bearer token out of an Authorization header. */
export function bearerFrom(header: string | null): string | null {
  if (!header) return null;
  const m = /^Bearer\s+(.+)$/i.exec(header.trim());
  return m ? m[1].trim() : null;
}

/**
 * Verify a raw device token. Returns the owning user_id, or null if the token
 * is unknown/revoked. Touches last_used_at on success.
 */
export async function verifyDeviceKey(
  db: Db,
  raw: string | null,
): Promise<string | null> {
  if (!raw || !raw.startsWith(PREFIX)) return null;
  const hash = hashKey(raw);
  const rows = await db
    .select()
    .from(deviceKey)
    .where(eq(deviceKey.keyHash, hash));
  const row = rows[0];
  if (!row || row.revoked) return null;
  await db
    .update(deviceKey)
    .set({ lastUsedAt: new Date() })
    .where(eq(deviceKey.id, row.id));
  return row.userId;
}
