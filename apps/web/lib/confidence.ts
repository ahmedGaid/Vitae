/**
 * Skill confidence scoring (pure — no DB, no network, unit-testable).
 *
 * The canonical vision: "each skill receives confidence scores based on
 * evidence." Vitae has no LLM-assigned skill scores; instead confidence is
 * DERIVED, transparently, from how much real evidence backs a skill:
 *   - `weight`  = total evidence (files + commits, or linked signals) across
 *                 every project that uses the skill
 *   - `projects` = how many distinct projects use the skill
 *
 * Both components saturate (diminishing returns) so a skill with overwhelming
 * evidence doesn't dwarf the scale. The score is deterministic and explainable —
 * the `reason` string is shown to the user, because a confidence number you
 * can't trace is exactly the kind of unbacked claim Vitae refuses to make.
 */

export type ConfidenceLevel = "high" | "medium" | "low";

export type SkillConfidence = {
  level: ConfidenceLevel;
  /** 0..1, rounded to 2 decimals. */
  score: number;
  /** Human-readable backing, e.g. "212 signals across 3 projects". */
  reason: string;
};

export type ConfidenceInput = {
  /** Total evidence weight across the skill's projects. */
  weight: number;
  /** Number of distinct projects using the skill. */
  projects: number;
};

/** Saturating curve: 0 at x=0, →1 as x→∞, hits 0.5 at x = half. */
function saturate(x: number, half: number): number {
  if (x <= 0) return 0;
  return 1 - 1 / (1 + x / half);
}

/**
 * Derive a skill's confidence from its evidence. Weighted 70% toward raw
 * evidence volume, 30% toward breadth (used across multiple projects). Thresholds:
 * high ≥ 0.7, medium ≥ 0.4, otherwise low. Zero evidence is always low.
 */
export function skillConfidence({ weight, projects }: ConfidenceInput): SkillConfidence {
  const w = Number.isFinite(weight) && weight > 0 ? weight : 0;
  const p = Number.isFinite(projects) && projects > 0 ? Math.floor(projects) : 0;

  const evidenceComponent = saturate(w, 20); // 20 signals → 0.5
  const breadthComponent = saturate(p, 1); //  1 project → 0.5, 3 → 0.75
  const raw = 0.7 * evidenceComponent + 0.3 * breadthComponent;
  const score = Math.round(raw * 100) / 100;

  const level: ConfidenceLevel = score >= 0.7 ? "high" : score >= 0.4 ? "medium" : "low";

  const sig = `${w} ${w === 1 ? "signal" : "signals"}`;
  const proj = `${p} ${p === 1 ? "project" : "projects"}`;
  const reason = p > 0 ? `${sig} across ${proj}` : "no linked projects yet";

  return { level, score, reason };
}

export const CONFIDENCE_LABEL: Record<ConfidenceLevel, string> = {
  high: "High",
  medium: "Medium",
  low: "Low",
};
