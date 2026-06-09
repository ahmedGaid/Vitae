import { test } from "node:test";
import assert from "node:assert/strict";
import { skillConfidence } from "../lib/confidence";

test("zero evidence is always low", () => {
  const c = skillConfidence({ weight: 0, projects: 0 });
  assert.equal(c.level, "low");
  assert.equal(c.score, 0);
  assert.equal(c.reason, "no linked projects yet");
});

test("score is monotonic in weight", () => {
  const a = skillConfidence({ weight: 5, projects: 1 });
  const b = skillConfidence({ weight: 50, projects: 1 });
  const c = skillConfidence({ weight: 200, projects: 1 });
  assert.ok(a.score < b.score, "more weight → higher score");
  assert.ok(b.score < c.score);
});

test("score is monotonic in project breadth", () => {
  const one = skillConfidence({ weight: 30, projects: 1 });
  const three = skillConfidence({ weight: 30, projects: 3 });
  assert.ok(three.score > one.score, "used in more projects → higher score");
});

test("heavy evidence across several projects is high confidence", () => {
  const c = skillConfidence({ weight: 212, projects: 3 });
  assert.equal(c.level, "high");
  assert.ok(c.score >= 0.7);
  assert.equal(c.reason, "212 signals across 3 projects");
});

test("moderate evidence is medium confidence", () => {
  const c = skillConfidence({ weight: 48, projects: 1 });
  assert.equal(c.level, "medium");
});

test("thin evidence is low confidence", () => {
  const c = skillConfidence({ weight: 6, projects: 1 });
  assert.equal(c.level, "low");
});

test("score is bounded in 0..1 and rounded to 2 decimals", () => {
  const c = skillConfidence({ weight: 100000, projects: 100 });
  assert.ok(c.score <= 1);
  assert.equal(Math.round(c.score * 100) / 100, c.score);
});

test("singular vs plural in reason", () => {
  assert.equal(skillConfidence({ weight: 1, projects: 1 }).reason, "1 signal across 1 project");
  assert.equal(skillConfidence({ weight: 2, projects: 2 }).reason, "2 signals across 2 projects");
});

test("negative / NaN inputs are treated as zero", () => {
  assert.equal(skillConfidence({ weight: -5, projects: -2 }).score, 0);
  assert.equal(skillConfidence({ weight: Number.NaN, projects: Number.NaN }).level, "low");
});
