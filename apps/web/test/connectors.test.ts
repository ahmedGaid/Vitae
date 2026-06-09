import { test } from "node:test";
import assert from "node:assert/strict";
import {
  PROVIDERS,
  isProviderId,
  getProvider,
  capSnippet,
  normalizeRepoSignal,
  normalizeCommitSignal,
} from "../lib/connectors";
import { SNIPPET_CAP, checkSignal } from "../lib/egress";

test("provider registry: github is live, oauth providers are not yet", () => {
  assert.equal(getProvider("github")!.live, true);
  assert.equal(getProvider("github")!.auth, "pat");
  assert.equal(getProvider("gmail")!.live, false);
  assert.ok(PROVIDERS.every((p) => p.id && p.label && p.kind && p.auth));
});

test("isProviderId validates", () => {
  assert.equal(isProviderId("github"), true);
  assert.equal(isProviderId("myspace"), false);
  assert.equal(isProviderId(42), false);
});

test("capSnippet trims to the egress cap, by code points", () => {
  const long = "x".repeat(SNIPPET_CAP + 50);
  assert.equal([...capSnippet(long)].length, SNIPPET_CAP);
  assert.equal(capSnippet("short"), "short");
});

test("normalizeRepoSignal produces a git_repo signal that passes the egress guard", () => {
  const s = normalizeRepoSignal({
    full_name: "ahmed/eam-migration",
    description: "Oracle EAM data migration",
    html_url: "https://github.com/ahmed/eam-migration",
    language: "PLSQL",
    pushed_at: "2024-03-01T10:00:00Z",
  });
  assert.equal(s.kind, "git_repo");
  assert.equal(s.dedupe_key, "github:repo:ahmed/eam-migration");
  assert.equal(s.payload.repo, "ahmed/eam-migration");
  assert.equal(new Date(s.captured_at).getUTCFullYear(), 2024);
  assert.deepEqual(checkSignal(s), { ok: true });
});

test("normalizeCommitSignal uses first line, stable sha dedupe, passes guard", () => {
  const s = normalizeCommitSignal("ahmed/eam-migration", {
    sha: "abc123",
    html_url: "https://github.com/ahmed/eam-migration/commit/abc123",
    commit: { message: "Fix asset rollup\n\nlong body here", author: { date: "2024-02-02T00:00:00Z" } },
  });
  assert.equal(s.kind, "git_commit");
  assert.equal(s.dedupe_key, "github:commit:abc123");
  assert.equal(s.payload.snippet, "Fix asset rollup");
  assert.deepEqual(checkSignal(s), { ok: true });
});

test("a huge commit message is capped so it can't leak a raw body", () => {
  const s = normalizeCommitSignal("r/x", {
    sha: "z",
    commit: { message: "y".repeat(SNIPPET_CAP + 200) },
  });
  assert.equal([...(s.payload.snippet as string)].length, SNIPPET_CAP);
  assert.deepEqual(checkSignal(s), { ok: true });
});

test("missing dates fall back without throwing", () => {
  const s = normalizeRepoSignal({ full_name: "a/b" });
  assert.ok(!isNaN(new Date(s.captured_at).getTime()));
});
