/**
 * GitHub I/O for the connector (server-only — performs network calls). The pure
 * mapping lives in lib/connectors.ts; this just fetches and delegates. Works
 * with a read-only personal access token, which (unlike full OAuth) needs no
 * registered app — a good fit for a local-first single-user tool.
 */
import {
  normalizeRepoSignal,
  normalizeCommitSignal,
  type GitHubRepo,
  type GitHubCommit,
  type NormalizedSignal,
} from "@/lib/connectors";

const GH = "https://api.github.com";

function headers(token: string): HeadersInit {
  return {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "User-Agent": "Vitae",
    "X-GitHub-Api-Version": "2022-11-28",
  };
}

/** Verify a token and return the account login, or null if it's invalid. */
export async function verifyGitHubToken(token: string): Promise<{ login: string } | null> {
  try {
    const res = await fetch(`${GH}/user`, { headers: headers(token), cache: "no-store" });
    if (!res.ok) return null;
    const j = (await res.json()) as { login?: unknown };
    return typeof j.login === "string" ? { login: j.login } : null;
  } catch {
    return null;
  }
}

export type GitHubSync = { signals: NormalizedSignal[]; repos: number; commits: number };

/**
 * Pull the user's most-recently-pushed repos and their recent commits, mapped to
 * signals. Bounded (maxRepos × commitsPerRepo) so a large account doesn't hammer
 * the API. Per-repo commit failures (empty repos, 409s) are skipped, not fatal.
 */
export async function collectGitHubSignals(
  token: string,
  login: string,
  opts: { maxRepos?: number; commitsPerRepo?: number } = {},
): Promise<GitHubSync> {
  const maxRepos = opts.maxRepos ?? 20;
  const commitsPerRepo = opts.commitsPerRepo ?? 30;

  const reposRes = await fetch(`${GH}/user/repos?per_page=100&sort=pushed`, { headers: headers(token), cache: "no-store" });
  if (!reposRes.ok) throw new Error(`GitHub repos request failed (${reposRes.status})`);
  const allRepos = (await reposRes.json()) as GitHubRepo[];
  const repos = allRepos.slice(0, maxRepos);

  const signals: NormalizedSignal[] = [];
  let commits = 0;
  for (const r of repos) {
    signals.push(normalizeRepoSignal(r));
    try {
      const url = `${GH}/repos/${r.full_name}/commits?per_page=${commitsPerRepo}&author=${encodeURIComponent(login)}`;
      const cRes = await fetch(url, { headers: headers(token), cache: "no-store" });
      if (cRes.ok) {
        const list = (await cRes.json()) as GitHubCommit[];
        for (const c of list) {
          signals.push(normalizeCommitSignal(r.full_name, c));
          commits++;
        }
      }
    } catch {
      // skip this repo's commits, keep the repo signal
    }
  }
  return { signals, repos: repos.length, commits };
}
