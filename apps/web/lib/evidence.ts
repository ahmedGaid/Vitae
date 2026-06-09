/**
 * Pure helpers for project provenance ("the receipts"). A project's `evidence`
 * jsonb is carried over from the originating suggestion at approval time and has
 * the shape produced by the worker:
 *   { files, commits, signal_ids[], sample_paths[] }
 * These helpers normalize that loosely-typed jsonb into safe counts and a short
 * human string ("212 commits · 37 documents") used on the project page and as the
 * backing for evidence-based CV claims. No DB / no network → unit-testable.
 */

export type Evidence = {
  files: number;
  commits: number;
  signalIds: string[];
  samplePaths: string[];
};

const toInt = (v: unknown): number =>
  typeof v === "number" && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;

const toStrArray = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.length > 0) : [];

/** Coerce the loose jsonb into a normalized Evidence. Always safe; never throws. */
export function parseEvidence(raw: unknown): Evidence {
  const e = (raw ?? {}) as Record<string, unknown>;
  return {
    files: toInt(e.files),
    commits: toInt(e.commits),
    signalIds: toStrArray(e.signal_ids),
    samplePaths: toStrArray(e.sample_paths),
  };
}

/**
 * Total weight of an evidence bundle — used to decide whether a claim has any
 * backing at all and to rank claims. Counts files + commits, falling back to the
 * number of linked signals when the worker didn't break them out.
 */
export function evidenceWeight(raw: unknown): number {
  const e = parseEvidence(raw);
  const broken = e.files + e.commits;
  return broken > 0 ? broken : e.signalIds.length;
}

export function hasEvidence(raw: unknown): boolean {
  return evidenceWeight(raw) > 0;
}

/**
 * Short provenance string, e.g. "212 commits · 37 documents". Returns null when
 * there's nothing to show, so callers can omit the chip entirely (evidence-based
 * means: no receipts → no claim of receipts).
 */
export function formatEvidence(raw: unknown): string | null {
  const e = parseEvidence(raw);
  const parts: string[] = [];
  if (e.commits > 0) parts.push(`${e.commits} ${e.commits === 1 ? "commit" : "commits"}`);
  if (e.files > 0) parts.push(`${e.files} ${e.files === 1 ? "document" : "documents"}`);
  if (parts.length === 0 && e.signalIds.length > 0) {
    parts.push(`${e.signalIds.length} ${e.signalIds.length === 1 ? "signal" : "signals"}`);
  }
  return parts.length ? parts.join(" · ") : null;
}
