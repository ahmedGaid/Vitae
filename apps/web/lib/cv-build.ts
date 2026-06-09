/**
 * Assemble the evidence bundles + skills section the CV generator needs, from the
 * user's approved projects. Most-recent-first; skills usage is computed from
 * project_skill links + project dates (NOT skill.usage_count, which the approval
 * flow never maintains). No LLM here — this is the grounded source of truth that
 * both the extractive and LLM paths render.
 */
import { sql } from "drizzle-orm";
import type { Db } from "@/lib/user";
import type { CvBundle, CvSkill } from "@/lib/cv";

export const CV_PROJECT_LIMIT = 24;
export const CV_SKILL_LIMIT = 40;

export async function assembleCv(
  db: Db,
  userId: string,
): Promise<{ bundles: CvBundle[]; skills: CvSkill[] }> {
  const projectRows = await db.execute<{
    projectId: string;
    name: string;
    description: string | null;
    role: string | null;
    category: string | null;
    dateStart: string | null;
    dateEnd: string | null;
    evidence: unknown;
    skills: string[];
  }>(sql`
    SELECT
      p.id AS "projectId",
      p.name AS name,
      p.description AS description,
      p.role AS role,
      p.category AS category,
      p.start_date AS "dateStart",
      p.end_date AS "dateEnd",
      p.evidence AS evidence,
      COALESCE(array_agg(DISTINCT s.name) FILTER (WHERE s.name IS NOT NULL), '{}') AS skills
    FROM project p
    LEFT JOIN project_skill ps ON ps.project_id = p.id
    LEFT JOIN skill s ON s.id = ps.skill_id
    WHERE p.user_id = ${userId}
    GROUP BY p.id
    ORDER BY p.start_date DESC NULLS LAST, p.created_at DESC
    LIMIT ${CV_PROJECT_LIMIT}
  `);

  const skillRows = await db.execute<{
    name: string;
    projectCount: number | string;
    firstUse: string | null;
    lastUse: string | null;
  }>(sql`
    SELECT
      s.name AS name,
      COUNT(DISTINCT ps.project_id) AS "projectCount",
      MIN(p.start_date) AS "firstUse",
      MAX(p.end_date) AS "lastUse"
    FROM skill s
    JOIN project_skill ps ON ps.skill_id = s.id
    JOIN project p ON p.id = ps.project_id
    WHERE s.user_id = ${userId}
    GROUP BY s.name
    ORDER BY COUNT(DISTINCT ps.project_id) DESC, s.name ASC
    LIMIT ${CV_SKILL_LIMIT}
  `);

  const bundles: CvBundle[] = Array.from(projectRows as Iterable<{
    projectId: string;
    name: string;
    description: string | null;
    role: string | null;
    category: string | null;
    dateStart: string | null;
    dateEnd: string | null;
    evidence: unknown;
    skills: string[];
  }>).map((r) => ({
    projectId: r.projectId,
    name: r.name,
    description: r.description,
    role: r.role,
    category: r.category,
    dateStart: r.dateStart,
    dateEnd: r.dateEnd,
    skills: r.skills ?? [],
    evidence: r.evidence ?? null,
  }));

  const skills: CvSkill[] = Array.from(skillRows as Iterable<{
    name: string;
    projectCount: number | string;
    firstUse: string | null;
    lastUse: string | null;
  }>).map((r) => ({
    name: r.name,
    projectCount: Number(r.projectCount), // bigint comes back as string
    firstUse: r.firstUse,
    lastUse: r.lastUse,
  }));

  return { bundles, skills };
}
