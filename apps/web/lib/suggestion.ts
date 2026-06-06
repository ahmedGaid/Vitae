/**
 * Helpers for turning a suggestion's `proposed` JSON (optionally edited by the
 * user at approval time) into the concrete fields a project row needs.
 * Pure + dependency-free so it's unit-testable without a DB.
 */

export type Proposed = {
  name?: string;
  description?: string;
  category?: string;
  skills?: unknown;
  date_start?: string;
  date_end?: string;
};

export type Edits = {
  name?: string;
  description?: string;
  category?: string;
  skills?: unknown; // array or comma-separated string
  date_start?: string;
  date_end?: string;
};

export type ResolvedProject = {
  name: string;
  description: string;
  category: string;
  skills: string[];
  dateStart: string | null; // YYYY-MM-DD or null
  dateEnd: string | null;
};

/** Normalize skills given as an array or a comma/newline-separated string. */
export function normalizeSkills(raw: unknown): string[] {
  let parts: string[];
  if (Array.isArray(raw)) parts = raw.map((x) => String(x));
  else if (typeof raw === "string") parts = raw.split(/[,\n]/);
  else return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const p of parts) {
    const s = p.trim();
    if (s && !seen.has(s.toLowerCase())) {
      seen.add(s.toLowerCase());
      out.push(s);
    }
  }
  return out;
}

/** Accept YYYY-MM-DD (possibly longer ISO); return YYYY-MM-DD or null. */
export function toDateOnly(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(raw.trim());
  return m ? m[1] : null;
}

/** Edits win over the original proposal; falls back field-by-field. */
export function mergeProposed(proposed: Proposed, edits: Edits = {}): ResolvedProject {
  const pick = (a: unknown, b: unknown) =>
    typeof a === "string" && a.trim() ? a.trim() : typeof b === "string" ? b.trim() : "";
  const name = pick(edits.name, proposed.name) || "Untitled project";
  const description = pick(edits.description, proposed.description);
  const category = pick(edits.category, proposed.category) || "Company";
  const skills = normalizeSkills(
    edits.skills !== undefined ? edits.skills : proposed.skills,
  );
  const dateStart = toDateOnly(
    edits.date_start !== undefined ? edits.date_start : proposed.date_start,
  );
  const dateEnd = toDateOnly(
    edits.date_end !== undefined ? edits.date_end : proposed.date_end,
  );
  return { name, description, category, skills, dateStart, dateEnd };
}
