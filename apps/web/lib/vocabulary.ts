/**
 * Per-user controlled vocabularies (category / role / tag) + the type-safety
 * core. Pure and dependency-free so it's unit-testable without a DB.
 *
 * The cross-type guard is the "you can't put a skill into the category field"
 * rule: a value is only valid for a field if it's in THAT field's list (or is a
 * brand-new value the caller chooses to add). A value that exists under a
 * *different* field is a conflict, not a silent accept.
 */

// Vocabulary types stored in user_vocabulary (skills live in the `skill` table).
export const VOCAB_TYPES = ["category", "role", "tag"] as const;
export type VocabType = (typeof VOCAB_TYPES)[number];

// Every controlled field, including skills (validated against the skill table).
export const FIELD_TYPES = ["category", "role", "tag", "skill"] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

// Seeded for every new user; skills are seeded from their extracted data.
export const DEFAULT_CATEGORIES = ["Company", "Freelance", "Personal"] as const;

export function isVocabType(t: string): t is VocabType {
  return (VOCAB_TYPES as readonly string[]).includes(t);
}

/** The user's current allowed values per field, lower-cased lookups built once. */
export type Lists = Record<FieldType, string[]>;

export type FieldCheck =
  | { ok: true; known: boolean } // known=false => brand-new (caller decides add vs use-once)
  | { ok: false; conflictType: FieldType }; // value belongs to a different field

const norm = (s: string) => s.trim().toLowerCase();

/**
 * Validate a single value for a field against the user's lists.
 * - in its own list            -> { ok, known:true }
 * - absent everywhere          -> { ok, known:false }  (unknown: add or use-once)
 * - present under another field -> { ok:false, conflictType }  (cross-type)
 */
export function validateField(
  field: FieldType,
  rawValue: string,
  lists: Lists,
): FieldCheck {
  const value = norm(rawValue);
  if (!value) return { ok: true, known: true }; // empty = no value, not an error

  if (lists[field]?.some((v) => norm(v) === value)) {
    return { ok: true, known: true };
  }
  for (const other of FIELD_TYPES) {
    if (other === field) continue;
    if (lists[other]?.some((v) => norm(v) === value)) {
      return { ok: false, conflictType: other };
    }
  }
  return { ok: true, known: false };
}

// Which new values the caller chose to persist to the user's lists, per type.
export type VocabAdds = Partial<Record<VocabType, string[]>>;

export class VocabConflictError extends Error {
  readonly status = 422;
  constructor(
    readonly field: FieldType,
    readonly value: string,
    readonly conflictType: FieldType,
  ) {
    super(`"${value}" is a ${conflictType}, not a ${field}`);
    this.name = "VocabConflictError";
  }
}

/**
 * Validate the controlled string fields of a resolved project against the user's
 * lists, and return the new (unknown) values the caller asked to persist.
 * - Cross-type value (e.g. a skill typed into category) -> throws VocabConflictError.
 * - Unknown value the caller flagged in `add` -> returned for upsert.
 * - Unknown value NOT flagged -> use-once (stored on the project only).
 * Skills are permissive (auto-added on use), so they are not checked here.
 */
export function collectVocabAdds(
  resolved: { category: string; role: string; tags: string[] },
  lists: Lists,
  add: VocabAdds = {},
): { type: VocabType; value: string }[] {
  const out: { type: VocabType; value: string }[] = [];
  const wantsAdd = (type: VocabType, value: string) =>
    (add[type] ?? []).some((v) => norm(v) === norm(value));
  const check = (type: VocabType, value: string) => {
    if (!value || !value.trim()) return;
    const r = validateField(type, value, lists);
    if (!r.ok) throw new VocabConflictError(type, value, r.conflictType);
    if (!r.known && wantsAdd(type, value)) out.push({ type, value: value.trim() });
  };
  check("category", resolved.category);
  check("role", resolved.role);
  for (const t of resolved.tags) check("tag", t);
  return out;
}

/** Normalize tags given as an array or a comma/newline-separated string. */
export function normalizeTags(raw: unknown): string[] {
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
