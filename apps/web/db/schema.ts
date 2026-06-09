/**
 * Vitae V1 schema (Drizzle) — mirrors the approved DDL in Vitae_V1_Spec.md.
 * All user-owned rows carry user_id (Clerk user id, text).
 */
import {
  pgTable,
  text,
  uuid,
  date,
  timestamp,
  real,
  integer,
  boolean,
  jsonb,
  primaryKey,
  index,
  unique,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const appUser = pgTable("app_user", {
  id: text("id").primaryKey(), // Clerk user id
  email: text("email").notNull(),
  displayName: text("display_name"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const company = pgTable("company", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: text("user_id").notNull().references(() => appUser.id),
  name: text("name").notNull(),
  industry: text("industry"),
  location: text("location"),
  startDate: date("start_date"),
  endDate: date("end_date"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const role = pgTable("role", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: text("user_id").notNull().references(() => appUser.id),
  companyId: uuid("company_id").references(() => company.id),
  title: text("title").notNull(),
  department: text("department"),
  managerName: text("manager_name"),
  startDate: date("start_date"),
  endDate: date("end_date"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const project = pgTable("project", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: text("user_id").notNull().references(() => appUser.id),
  companyId: uuid("company_id").references(() => company.id),
  name: text("name").notNull(),
  description: text("description"),
  category: text("category"), // controlled value from user_vocabulary (denormalized)
  role: text("role"), // the user's role on this project (controlled)
  tags: text("tags").array(), // controlled tag values (denormalized)
  startDate: date("start_date"),
  endDate: date("end_date"),
  confidence: real("confidence"), // if AI-suggested
  source: text("source").notNull().default("manual"), // manual | ai_suggested
  // Provenance carried over from the originating suggestion at approval time:
  // { files, commits, signal_ids[], sample_paths[] }. Powers evidence-based CV
  // claims ("212 commits, 37 documents"). Null for manually-created projects.
  evidence: jsonb("evidence"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const skill = pgTable(
  "skill",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    userId: text("user_id").notNull().references(() => appUser.id),
    name: text("name").notNull(),
    category: text("category"),
    firstUseDate: date("first_use_date"),
    lastUseDate: date("last_use_date"),
    usageCount: integer("usage_count").notNull().default(0),
  },
  (t) => [unique("skill_user_name_uq").on(t.userId, t.name)],
);

export const person = pgTable("person", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: text("user_id").notNull().references(() => appUser.id),
  name: text("name").notNull(),
  kind: text("kind"), // colleague|manager|client|mentor
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const achievement = pgTable("achievement", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: text("user_id").notNull().references(() => appUser.id),
  projectId: uuid("project_id").references(() => project.id),
  description: text("description").notNull(),
  impact: text("impact"),
  occurredOn: date("occurred_on"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const document = pgTable("document", {
  id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
  userId: text("user_id").notNull().references(() => appUser.id),
  projectId: uuid("project_id").references(() => project.id),
  path: text("path"), // local path (reference only)
  url: text("url"),
  notes: text("notes"),
  tags: text("tags").array(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const projectSkill = pgTable(
  "project_skill",
  {
    projectId: uuid("project_id").notNull().references(() => project.id),
    skillId: uuid("skill_id").notNull().references(() => skill.id),
  },
  (t) => [primaryKey({ columns: [t.projectId, t.skillId] })],
);

export const projectPerson = pgTable(
  "project_person",
  {
    projectId: uuid("project_id").notNull().references(() => project.id),
    personId: uuid("person_id").notNull().references(() => person.id),
    roleOnProject: text("role_on_project"),
  },
  (t) => [primaryKey({ columns: [t.projectId, t.personId] })],
);

export const event = pgTable(
  "event",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    userId: text("user_id").notNull().references(() => appUser.id),
    type: text("type").notNull(), // joined_company|started_project|learned_skill|promotion|achievement|certification
    title: text("title").notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    projectId: uuid("project_id").references(() => project.id),
    companyId: uuid("company_id").references(() => company.id),
    skillId: uuid("skill_id").references(() => skill.id),
    source: text("source").notNull().default("manual"), // manual | ai_suggested
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("event_user_time_idx").on(t.userId, t.occurredAt.desc())],
);

export const signal = pgTable(
  "signal",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    userId: text("user_id").notNull().references(() => appUser.id),
    kind: text("kind").notNull(), // file_touch | git_commit | git_repo
    sourcePath: text("source_path"), // path/repo (reference, not content)
    payload: jsonb("payload").notNull(), // derived metadata + short snippet
    capturedAt: timestamp("captured_at", { withTimezone: true }).notNull(),
    processed: boolean("processed").notNull().default(false),
    // Stable per-user key for idempotent re-uploads (agent dedupe).
    dedupeKey: text("dedupe_key").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("signal_user_unprocessed_idx").on(t.userId, t.processed),
    unique("signal_user_dedupe_uq").on(t.userId, t.dedupeKey),
  ],
);

// Long-lived, hashed API key the desktop agent uses to authenticate (Bearer).
// Clerk sessions don't fit a non-browser agent (eng-review).
export const deviceKey = pgTable(
  "device_key",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    userId: text("user_id").notNull().references(() => appUser.id),
    name: text("name").notNull(),
    keyHash: text("key_hash").notNull(), // sha-256 of the raw token; raw never stored
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    revoked: boolean("revoked").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("device_key_hash_idx").on(t.keyHash),
    index("device_key_user_idx").on(t.userId),
  ],
);

// Per-user controlled vocabularies for category / role / tag. Skills are NOT
// here — the `skill` table already is the per-user skills vocabulary (and the
// relational entity linked via project_skill).
export const userVocabulary = pgTable(
  "user_vocabulary",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    userId: text("user_id").notNull().references(() => appUser.id),
    type: text("type").notNull(), // category | role | tag
    value: text("value").notNull(),
    isDefault: boolean("is_default").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("user_vocab_user_type_value_uq").on(t.userId, t.type, t.value),
    index("user_vocab_user_type_idx").on(t.userId, t.type),
  ],
);

// Per-user settings anchor (scalar prefs). Created lazily on first settings read.
export const userSetting = pgTable("user_setting", {
  userId: text("user_id").primaryKey().references(() => appUser.id),
  prefs: jsonb("prefs").notNull().default(sql`'{}'::jsonb`),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// A connected external evidence source (GitHub, Google Drive, Gmail, …). For
// PAT-based providers (GitHub) the usable token lives in `accessToken` — this is
// a local-first app, so the secret stays on the user's own machine. OAuth
// providers are registered in lib/connectors.ts; rows are created on connect.
export const connection = pgTable(
  "connection",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    userId: text("user_id").notNull().references(() => appUser.id),
    provider: text("provider").notNull(), // github | google_drive | onedrive | dropbox | notion | gmail | outlook
    accountLabel: text("account_label"), // e.g. the GitHub login
    accessToken: text("access_token"), // PAT / OAuth token (local-only). Never returned to the client.
    scopes: text("scopes").array(),
    status: text("status").notNull().default("connected"), // connected | error
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
    lastSyncCount: integer("last_sync_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("connection_user_provider_account_uq").on(t.userId, t.provider, t.accountLabel),
    index("connection_user_idx").on(t.userId),
  ],
);

export const suggestion = pgTable(
  "suggestion",
  {
    id: uuid("id").primaryKey().default(sql`gen_random_uuid()`),
    userId: text("user_id").notNull().references(() => appUser.id),
    kind: text("kind").notNull(), // project | event | skill
    proposed: jsonb("proposed").notNull(),
    evidence: jsonb("evidence").notNull(),
    confidence: real("confidence").notNull(),
    status: text("status").notNull().default("pending"), // pending|approved|rejected
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("suggestion_user_status_idx").on(t.userId, t.status)],
);
