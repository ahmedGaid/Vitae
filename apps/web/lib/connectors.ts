/**
 * Connector framework — external evidence sources (GitHub, Drive, Gmail, …).
 *
 * A connector's whole job is to turn a provider's items into the SAME derived
 * signals the desktop agent produces, so the existing worker → suggestions →
 * review pipeline reconstructs projects from them with no special-casing.
 *
 * This module is PURE (no network, no DB): a provider registry plus normalizers
 * that map provider API shapes → signal dicts. The API route does the I/O and
 * inserts the dicts; the mapping is unit-tested with fixtures. Snippets are
 * capped to the egress SNIPPET_CAP so connector data obeys the same contract.
 */
import { SNIPPET_CAP } from "@/lib/egress";

export type ProviderId =
  | "github"
  | "google_drive"
  | "onedrive"
  | "dropbox"
  | "notion"
  | "gmail"
  | "outlook";

export type ProviderKind = "code" | "cloud" | "email";
export type AuthMethod = "pat" | "oauth";

export type Provider = {
  id: ProviderId;
  label: string;
  kind: ProviderKind;
  auth: AuthMethod;
  /** true = usable today; false = registered but needs OAuth app setup. */
  live: boolean;
  help: string;
};

export const PROVIDERS: Provider[] = [
  {
    id: "github",
    label: "GitHub",
    kind: "code",
    auth: "pat",
    live: true,
    help: "Paste a personal access token (repo scope, read-only) to import your repositories and commits as evidence.",
  },
  { id: "google_drive", label: "Google Drive", kind: "cloud", auth: "oauth", live: false, help: "Connect Drive to import documents as evidence." },
  { id: "onedrive", label: "OneDrive", kind: "cloud", auth: "oauth", live: false, help: "Connect OneDrive to import documents as evidence." },
  { id: "dropbox", label: "Dropbox", kind: "cloud", auth: "oauth", live: false, help: "Connect Dropbox to import documents as evidence." },
  { id: "notion", label: "Notion", kind: "cloud", auth: "oauth", live: false, help: "Connect Notion to import pages as evidence." },
  { id: "gmail", label: "Gmail", kind: "email", auth: "oauth", live: false, help: "Connect Gmail to detect project-related conversations." },
  { id: "outlook", label: "Outlook", kind: "email", auth: "oauth", live: false, help: "Connect Outlook to detect project-related conversations." },
];

const PROVIDER_IDS = new Set(PROVIDERS.map((p) => p.id));
export function isProviderId(v: unknown): v is ProviderId {
  return typeof v === "string" && PROVIDER_IDS.has(v as ProviderId);
}
export function getProvider(id: string): Provider | undefined {
  return PROVIDERS.find((p) => p.id === id);
}

/** A signal ready to insert — matches the agent's upload shape + egress contract. */
export type NormalizedSignal = {
  kind: "git_repo" | "git_commit" | "file_touch";
  source_path: string | null;
  captured_at: string; // ISO
  dedupe_key: string; // stable per item, per provider
  payload: Record<string, unknown>;
};

/** Trim to the egress snippet cap, counting code points (matches egress.ts). */
export function capSnippet(s: string): string {
  const cp = [...s];
  return cp.length <= SNIPPET_CAP ? s : cp.slice(0, SNIPPET_CAP).join("");
}

// ---- GitHub ----

export type GitHubRepo = {
  full_name: string;
  description?: string | null;
  html_url?: string;
  language?: string | null;
  pushed_at?: string | null;
  updated_at?: string | null;
  fork?: boolean;
};

export type GitHubCommit = {
  sha: string;
  html_url?: string;
  commit: { message: string; author?: { date?: string | null; name?: string | null } | null };
};

const EPOCH = "1970-01-01T00:00:00.000Z";
function safeIso(v: string | null | undefined): string {
  if (!v) return EPOCH;
  const d = new Date(v);
  return isNaN(d.getTime()) ? EPOCH : d.toISOString();
}

/** Map a repo to a git_repo signal (derived metadata only — no file contents). */
export function normalizeRepoSignal(repo: GitHubRepo): NormalizedSignal {
  return {
    kind: "git_repo",
    source_path: repo.html_url ?? repo.full_name,
    captured_at: safeIso(repo.pushed_at ?? repo.updated_at),
    dedupe_key: `github:repo:${repo.full_name}`,
    payload: {
      source: "github",
      repo: repo.full_name,
      language: repo.language ?? null,
      snippet: repo.description ? capSnippet(repo.description) : "",
    },
  };
}

/** Map a commit to a git_commit signal (message snippet capped + scrubbed of length). */
export function normalizeCommitSignal(repoFullName: string, c: GitHubCommit): NormalizedSignal {
  const message = c.commit?.message ?? "";
  return {
    kind: "git_commit",
    source_path: c.html_url ?? `${repoFullName}@${c.sha}`,
    captured_at: safeIso(c.commit?.author?.date),
    dedupe_key: `github:commit:${c.sha}`,
    payload: {
      source: "github",
      repo: repoFullName,
      sha: c.sha,
      snippet: capSnippet(message.split("\n")[0] || message),
    },
  };
}
