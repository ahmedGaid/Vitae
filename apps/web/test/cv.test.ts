import { test } from "node:test";
import assert from "node:assert/strict";
import {
  extractiveClaim,
  extractiveCv,
  buildCvPrompt,
  groundClaims,
  toMarkdown,
  type CvBundle,
  type CvSkill,
} from "../lib/cv";

const bundle = (over: Partial<CvBundle> = {}): CvBundle => ({
  projectId: "p1",
  name: "EAM Data Migration",
  description: "Migrated asset data into Oracle EAM.",
  role: "Lead",
  category: "Company",
  dateStart: "2024-01-01",
  dateEnd: "2024-12-31",
  skills: ["PL/SQL", "Oracle EAM"],
  evidence: { files: 37, commits: 212 },
  ...over,
});

test("extractiveClaim renders facts + an evidence ref", () => {
  const c = extractiveClaim(bundle());
  assert.match(c.text, /EAM Data Migration \(2024\)/);
  assert.match(c.text, /role: Lead/);
  assert.match(c.text, /PL\/SQL/);
  assert.equal(c.refs.length, 1);
  assert.equal(c.refs[0].projectId, "p1");
  assert.equal(c.refs[0].summary, "212 commits · 37 documents");
});

test("extractiveCv: every claim is backed, summary counts projects + skills", () => {
  const skills: CvSkill[] = [{ name: "PL/SQL", projectCount: 2, firstUse: "2019-01-01", lastUse: "2024-01-01" }];
  const cv = extractiveCv([bundle(), bundle({ projectId: "p2", name: "Portal", dateStart: "2019-06-01", dateEnd: "2019-12-01" })], skills);
  assert.equal(cv.experience.length, 2);
  for (const c of cv.experience) assert.ok(c.refs.length >= 1, "claim has backing");
  assert.match(cv.summary!, /2 projects spanning 2019–2024/);
  assert.match(cv.summary!, /1 skill/);
});

test("extractiveCv on no data → null summary, no claims", () => {
  const cv = extractiveCv([], []);
  assert.equal(cv.summary, null);
  assert.equal(cv.experience.length, 0);
});

test("buildCvPrompt numbers projects and folds in the target", () => {
  const p = buildCvPrompt([bundle()], "Senior Oracle Consultant");
  assert.match(p, /\[1\] EAM Data Migration/);
  assert.match(p, /Evidence: 212 commits · 37 documents/);
  assert.match(p, /target role.*Senior Oracle Consultant/);
});

test("groundClaims keeps only cited bullets and strips markers", () => {
  const bundles = [bundle(), bundle({ projectId: "p2", name: "Portal" })];
  const text = [
    "SUMMARY: Oracle consultant with migration depth.",
    "- Led the EAM data migration end to end [1]",
    "- Generic filler with no citation that must be dropped",
    "- Built a self-service portal [2]",
  ].join("\n");
  const cv = groundClaims(text, bundles);
  assert.equal(cv.summary, "Oracle consultant with migration depth.");
  assert.equal(cv.experience.length, 2, "unbacked bullet dropped");
  assert.equal(cv.experience[0].text, "Led the EAM data migration end to end");
  assert.equal(cv.experience[0].refs[0].projectId, "p1");
  assert.equal(cv.experience[1].refs[0].projectId, "p2");
});

test("groundClaims ignores out-of-range citations (no hallucinated refs)", () => {
  const cv = groundClaims("- Claims something [9]", [bundle()]);
  assert.equal(cv.experience.length, 0, "citation to a non-existent project is not backing");
});

test("toMarkdown renders summary, experience receipts, and skills", () => {
  const cv = extractiveCv([bundle()], [{ name: "PL/SQL", projectCount: 6, firstUse: "2019-03-01", lastUse: "2024-02-01" }]);
  const md = toMarkdown(cv, "Senior Oracle Consultant");
  assert.match(md, /# CV — Senior Oracle Consultant/);
  assert.match(md, /## Experience/);
  assert.match(md, /_\(212 commits · 37 documents\)_/);
  assert.match(md, /## Skills/);
  assert.match(md, /PL\/SQL — 6 projects, 2019–2024/);
});
