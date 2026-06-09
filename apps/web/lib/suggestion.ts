/**
 * Helpers for turning a suggestion's `proposed` JSON (optionally edited by the
 * user at approval time) into the concrete fields a project row needs.
 * Pure + dependency-free so it's unit-testable without a DB.
 */

export type Proposed = {
  name?: string;
  description?: string;
  category?: string;
  role?: string;
  company?: string;
  tags?: unknown;
  skills?: unknown;
  date_start?: string;
  date_end?: string;
};

export type Edits = {
  name?: string;
  description?: string;
  category?: string;
  role?: string;
  company?: string; // company name; resolved to a company row (find-or-create)
  tags?: unknown; // array or comma-separated string
  skills?: unknown; // array or comma-separated string
  date_start?: string;
  date_end?: string;
};

export type ResolvedProject = {
  name: string;
  description: string;
  category: string;
  role: string;
  company: string; // company name ("" = none)
  tags: string[];
  skills: string[];
  dateStart: string | null; // YYYY-MM-DD or null
  dateEnd: string | null;
};

// A person the user worked with on a project: who they are + the user's
// relationship to them (kind) + their role on this project.
export const PERSON_KINDS = ["colleague", "manager", "report", "client", "mentor", "other"] as const;
export type PersonKind = (typeof PERSON_KINDS)[number];
export type PersonInput = { name: string; kind: PersonKind | null; role: string };

function isPersonKind(v: unknown): v is PersonKind {
  return typeof v === "string" && (PERSON_KINDS as readonly string[]).includes(v);
}

/** Clean a list of people: trim names, validate kind, dedupe by name (case-insensitive). */
export function normalizePeople(raw: unknown): PersonInput[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: PersonInput[] = [];
  for (const r of raw) {
    if (typeof r !== "object" || r === null) continue;
    const o = r as Record<string, unknown>;
    const name = typeof o.name === "string" ? o.name.trim() : "";
    if (!name || seen.has(name.toLowerCase())) continue;
    seen.add(name.toLowerCase());
    out.push({
      name,
      kind: isPersonKind(o.kind) ? o.kind : null,
      role: typeof o.role === "string" ? o.role.trim() : "",
    });
  }
  return out;
}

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
  const role = pick(edits.role, proposed.role);
  const company = pick(edits.company, proposed.company);
  // Tags use the same array/comma-string normalization as skills.
  const tags = normalizeSkills(
    edits.tags !== undefined ? edits.tags : proposed.tags,
  );
  const skills = normalizeSkills(
    edits.skills !== undefined ? edits.skills : proposed.skills,
  );
  const dateStart = toDateOnly(
    edits.date_start !== undefined ? edits.date_start : proposed.date_start,
  );
  const dateEnd = toDateOnly(
    edits.date_end !== undefined ? edits.date_end : proposed.date_end,
  );
  return { name, description, category, role, company, tags, skills, dateStart, dateEnd };
}
