/**
 * Shared-secret auth for the internal worker endpoints (/api/internal/*).
 * The Python understanding worker is not a user and not a device — it presents
 * WORKER_SECRET in the x-worker-secret header. Compared in constant time.
 */
import { timingSafeEqual } from "crypto";

export function workerAuthorized(req: Request): boolean {
  const expected = process.env.WORKER_SECRET;
  if (!expected) return false; // not configured -> deny
  const got = req.headers.get("x-worker-secret") ?? "";
  const a = Buffer.from(got);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
