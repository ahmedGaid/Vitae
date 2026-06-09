import { test } from "node:test";
import assert from "node:assert/strict";
import {
  computeEvidenceOverview,
  type ProjectEvidenceInput,
  type SkillLinkInput,
} from "../lib/evidence-engine";

const projects: ProjectEvidenceInput[] = [
  { id: "p1", name: "EAM Data Migration", evidence: { commits: 200, files: 12, signal_ids: ["a", "b"] } },
  { id: "p2", name: "OPM Training Guides", evidence: { files: 37, signal_ids: ["c"] } },
  { id: "p3", name: "Manual project", evidence: null },
];

const links: SkillLinkInput[] = [
  { projectId: "p1", skillId: "s1", skillName: "PL/SQL" },
  { projectId: "p2", skillId: "s1", skillName: "PL/SQL" },
  { projectId: "p2", skillId: "s2", skillName: "Training" },
  // duplicate link should not double-count weight
  { projectId: "p1", skillId: "s1", skillName: "PL/SQL" },
];

test("totals sum commits, documents, signals, projects, skills", () => {
  const o = computeEvidenceOverview(projects, links);
  assert.equal(o.totals.commits, 200);
  assert.equal(o.totals.documents, 49); // 12 + 37
  assert.equal(o.totals.signals, 3); // 2 + 1 + 0
  assert.equal(o.totals.projects, 3);
  assert.equal(o.totals.skills, 2);
});

test("projects are sorted by evidence weight desc", () => {
  const o = computeEvidenceOverview(projects, links);
  assert.deepEqual(o.projects.map((p) => p.id), ["p1", "p2", "p3"]);
  assert.equal(o.projects[0].weight, 212); // 200 commits + 12 files
  assert.equal(o.projects[2].weight, 0); // null evidence
});

test("a skill inherits the full weight of each linked project, no double count", () => {
  const o = computeEvidenceOverview(projects, links);
  const plsql = o.skills.find((s) => s.name === "PL/SQL")!;
  assert.equal(plsql.projects, 2); // p1 + p2, the duplicate link ignored
  assert.equal(plsql.weight, 212 + 37); // p1 weight + p2 weight
});

test("skills are sorted by confidence score desc", () => {
  const o = computeEvidenceOverview(projects, links);
  assert.equal(o.skills[0].name, "PL/SQL", "strongest-evidence skill first");
  assert.ok(o.skills[0].confidence.score >= o.skills[1].confidence.score);
});

test("empty input yields zeroed overview", () => {
  const o = computeEvidenceOverview([], []);
  assert.deepEqual(o.totals, { commits: 0, documents: 0, signals: 0, projects: 0, skills: 0 });
  assert.deepEqual(o.projects, []);
  assert.deepEqual(o.skills, []);
});

test("evidence weight falls back to signal count when commits/files absent", () => {
  const o = computeEvidenceOverview(
    [{ id: "x", name: "X", evidence: { signal_ids: ["a", "b", "c"] } }],
    [],
  );
  assert.equal(o.projects[0].weight, 3);
});
