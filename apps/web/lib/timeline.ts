/**
 * Parse + validate timeline query params. Pure (takes a plain getter) so it's
 * unit-testable without a request object.
 */
export type TimelineFilters = {
  type: string | null;
  from: Date | null; // inclusive lower bound on occurred_at
  to: Date | null; // inclusive upper bound
  limit: number;
  offset: number;
};

const KNOWN_TYPES = new Set([
  "joined_company", "started_project", "learned_skill",
  "promotion", "achievement", "certification",
]);

function parseDate(v: string | null): Date | null {
  if (!v) return null;
  const d = new Date(v);
  return isNaN(d.getTime()) ? null : d;
}

export function parseTimelineFilters(
  get: (key: string) => string | null,
): TimelineFilters {
  const typeRaw = get("type");
  const type = typeRaw && KNOWN_TYPES.has(typeRaw) ? typeRaw : null;
  const limit = Math.min(Math.max(Number(get("limit") ?? "50") || 50, 1), 200);
  const offset = Math.max(Number(get("offset") ?? "0") || 0, 0);
  return { type, from: parseDate(get("from")), to: parseDate(get("to")), limit, offset };
}
