-- C6: full-text search indexes for career Q&A retrieval (no embeddings in V1).
-- GIN expression indexes match the to_tsvector(...) expressions used by
-- /api/chat so Postgres can serve them from the index instead of seq-scanning.
CREATE INDEX IF NOT EXISTS "project_fts_idx" ON "project" USING gin (to_tsvector('english', coalesce("name", '') || ' ' || coalesce("description", '')));--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "event_fts_idx" ON "event" USING gin (to_tsvector('english', coalesce("title", '')));--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "skill_fts_idx" ON "skill" USING gin (to_tsvector('english', coalesce("name", '')));
