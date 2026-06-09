/**
 * Evidence Engine — makes evidence a first-class, aggregated object rather than a
 * passive jsonb blob hanging off each project. The canonical vision: "the primary
 * object is evidence." This module rolls every project's provenance up into:
 *   - totals  (commits / documents / signals / projects / skills)
 *   - per-project evidence weight (the "receipts" behind each project)
 *   - per-skill evidence + a derived confidence score (lib/confidence.ts)
 *
 * The aggregation is split into a PURE `computeEvidenceOverview` (unit-tested with
 * fixtures, no DB) and a thin `assembleEvidenceOverview` that queries Drizzle and
 * delegates. Importing this module opens no DB connection (schema tables + a
 * type-only Db handle, mirroring lib/files.ts), so the pure path is safe to test.
 */
import { eq } from "drizzle-orm";
import { project, projectSkill, skill } from "@/db/schema";
import type { Db } from "@/lib/user";
import { parseEvidence, evidenceWeight } from "@/lib/evidence";
import { skillConfidence, type SkillConfidence } from "@/lib/confidence";

export type EvidenceTotals = {
  commits: number;
  documents: number;
  signals: number;
  projects: number;
  skills: number;
};

export type ProjectEvidenceRow = {
  id: string;
  name: string;
  weight: number;
  commits: number;
  documents: number;
  signals: number;
};

export type SkillEvidenceRow = {
  id: string;
  name: string;
  projects: number;
  weight: number;
  confidence: SkillConfidence;
};

export type EvidenceOverview = {
  totals: EvidenceTotals;
  projects: ProjectEvidenceRow[];
  skills: SkillEvidenceRow[];
};

/** Minimal project shape the pure aggregator needs. */
export type ProjectEvidenceInput = { id: string; name: string; evidence: unknown };
/** A project_skill link, denormalized with the skill's id + name. */
export type SkillLinkInput = { projectId: string; skillId: string; skillName: string };

/**
 * Pure roll-up of evidence across a user's projects + skill links. Projects are
 * sorted by evidence weight desc (strongest receipts first); skills by confidence
 * score desc. A skill inherits the FULL weight of each project it's used in (the
 * project's evidence backs every skill exercised on it).
 */
export function computeEvidenceOverview(
  projects: ProjectEvidenceInput[],
  links: SkillLinkInput[],
): EvidenceOverview {
  const projRows: ProjectEvidenceRow[] = [];
  const weightById = new Map<string, number>();
  let commits = 0;
  let documents = 0;
  let signals = 0;

  for (const p of projects) {
    const e = parseEvidence(p.evidence);
    const weight = evidenceWeight(p.evidence);
    weightById.set(p.id, weight);
    commits += e.commits;
    documents += e.files;
    signals += e.signalIds.length;
    projRows.push({
      id: p.id,
      name: p.name,
      weight,
      commits: e.commits,
      documents: e.files,
      signals: e.signalIds.length,
    });
  }
  projRows.sort((a, b) => b.weight - a.weight || a.name.localeCompare(b.name));

  // Aggregate per skill across its linked projects.
  const bySkill = new Map<string, { name: string; projects: Set<string>; weight: number }>();
  for (const l of links) {
    let s = bySkill.get(l.skillId);
    if (!s) {
      s = { name: l.skillName, projects: new Set(), weight: 0 };
      bySkill.set(l.skillId, s);
    }
    if (!s.projects.has(l.projectId)) {
      s.projects.add(l.projectId);
      s.weight += weightById.get(l.projectId) ?? 0;
    }
  }

  const skillRows: SkillEvidenceRow[] = [...bySkill.entries()].map(([id, s]) => ({
    id,
    name: s.name,
    projects: s.projects.size,
    weight: s.weight,
    confidence: skillConfidence({ weight: s.weight, projects: s.projects.size }),
  }));
  skillRows.sort(
    (a, b) => b.confidence.score - a.confidence.score || b.weight - a.weight || a.name.localeCompare(b.name),
  );

  return {
    totals: {
      commits,
      documents,
      signals,
      projects: projRows.length,
      skills: skillRows.length,
    },
    projects: projRows,
    skills: skillRows,
  };
}

/** Query a user's projects + skill links and roll them up into an overview. */
export async function assembleEvidenceOverview(db: Db, userId: string): Promise<EvidenceOverview> {
  const projects = await db
    .select({ id: project.id, name: project.name, evidence: project.evidence })
    .from(project)
    .where(eq(project.userId, userId));

  const links = await db
    .select({ projectId: projectSkill.projectId, skillId: skill.id, skillName: skill.name })
    .from(projectSkill)
    .innerJoin(skill, eq(projectSkill.skillId, skill.id))
    .innerJoin(project, eq(projectSkill.projectId, project.id))
    .where(eq(project.userId, userId));

  return computeEvidenceOverview(projects, links);
}
