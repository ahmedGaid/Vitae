/**
 * Server-side file support (DB + path → openable files). Pure tree/skill helpers
 * live in lib/filetree.ts (client-safe); this module adds the DB query and
 * content-type mapping used by the file-serving endpoint.
 *
 * Local-first note: this only works while the server runs on the same machine as
 * the files. It reads ONLY paths the user themselves captured (looked up by signal
 * id, scoped to their user) — never an arbitrary client-supplied path.
 */
import { and, eq, inArray } from "drizzle-orm";
import { signal } from "@/db/schema";
import type { Db } from "@/lib/user";
import { parseEvidence } from "@/lib/evidence";
import { basename, isUuid, type ProjectFile } from "@/lib/filetree";

export { basename, isUuid, type ProjectFile };

export const FILE_LIST_LIMIT = 500;

const CONTENT_TYPES: Record<string, string> = {
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".csv": "text/csv",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".svg": "image/svg+xml",
};

/** Content-type for a filename's extension, or octet-stream (→ browser downloads). */
export function contentTypeFor(name: string): string {
  const dot = name.lastIndexOf(".");
  const ext = dot >= 0 ? name.slice(dot).toLowerCase() : "";
  return CONTENT_TYPES[ext] ?? "application/octet-stream";
}

/**
 * Openable files for a project: the file_touch signals referenced by the
 * project's evidence, de-duplicated by path. (git_commit / git_repo signals are
 * not files, so they're excluded.) Empty when the project has no file evidence.
 */
export async function listProjectFiles(
  db: Db,
  userId: string,
  evidence: unknown,
  limit = FILE_LIST_LIMIT,
): Promise<ProjectFile[]> {
  const ids = parseEvidence(evidence).signalIds.filter(isUuid);
  if (ids.length === 0) return [];

  const rows = await db
    .select({ id: signal.id, sourcePath: signal.sourcePath, kind: signal.kind, capturedAt: signal.capturedAt })
    .from(signal)
    .where(and(eq(signal.userId, userId), inArray(signal.id, ids)));

  const seen = new Set<string>();
  const out: ProjectFile[] = [];
  for (const r of rows) {
    if (r.kind !== "file_touch" || !r.sourcePath || seen.has(r.sourcePath)) continue;
    seen.add(r.sourcePath);
    out.push({
      signalId: r.id,
      path: r.sourcePath,
      name: basename(r.sourcePath),
      capturedAt: r.capturedAt ? new Date(r.capturedAt).toISOString() : null,
    });
    if (out.length >= limit) break;
  }
  return out;
}
