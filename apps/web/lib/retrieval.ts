/**
 * FTS retrieval for career Q&A (C6) — no embeddings (eng-review locked V1 to
 * Postgres full-text search). Finds the user's projects whose name/description
 * OR a linked skill matches the question's terms, ranked by ts_rank, with each
 * project's skills aggregated for the prompt + citations.
 */
import { sql } from "drizzle-orm";
import type { Db } from "@/lib/user";
import { buildSearchTerms, toTsQuery, type ChatContext } from "@/lib/chat";

export const RETRIEVAL_LIMIT = 6;

export async function retrieveContexts(
  db: Db,
  userId: string,
  question: string,
  limit = RETRIEVAL_LIMIT,
): Promise<ChatContext[]> {
  const tsq = toTsQuery(buildSearchTerms(question));
  if (!tsq) return []; // nothing searchable -> caller answers "I don't know"

  const rows = await db.execute<{
    projectId: string;
    name: string;
    description: string | null;
    dateStart: string | null;
    dateEnd: string | null;
    skills: string[];
  }>(sql`
    WITH q AS (SELECT to_tsquery('english', ${tsq}) AS query)
    SELECT
      p.id AS "projectId",
      p.name AS name,
      p.description AS description,
      p.start_date AS "dateStart",
      p.end_date AS "dateEnd",
      COALESCE(array_agg(DISTINCT s.name) FILTER (WHERE s.name IS NOT NULL), '{}') AS skills
    FROM project p
    LEFT JOIN project_skill ps ON ps.project_id = p.id
    LEFT JOIN skill s ON s.id = ps.skill_id
    WHERE p.user_id = ${userId}
      AND (
        to_tsvector('english', COALESCE(p.name, '') || ' ' || COALESCE(p.description, ''))
          @@ (SELECT query FROM q)
        OR EXISTS (
          SELECT 1 FROM project_skill ps2
          JOIN skill s2 ON s2.id = ps2.skill_id
          WHERE ps2.project_id = p.id
            AND to_tsvector('english', COALESCE(s2.name, '')) @@ (SELECT query FROM q)
        )
      )
    GROUP BY p.id
    ORDER BY
      ts_rank(
        to_tsvector('english', COALESCE(p.name, '') || ' ' || COALESCE(p.description, '')),
        (SELECT query FROM q)
      ) DESC,
      p.start_date DESC NULLS LAST
    LIMIT ${limit}
  `);

  // postgres-js returns a RowList (array-like); normalize to plain objects.
  return Array.from(rows as Iterable<{
    projectId: string;
    name: string;
    description: string | null;
    dateStart: string | null;
    dateEnd: string | null;
    skills: string[];
  }>).map((r) => ({
    projectId: r.projectId,
    name: r.name,
    description: r.description,
    skills: r.skills ?? [],
    dateStart: r.dateStart,
    dateEnd: r.dateEnd,
  }));
}
