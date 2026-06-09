import { test } from "node:test";
import assert from "node:assert/strict";
import { detectHiddenWork, type HiddenFacts } from "../lib/hidden-work";

const base: HiddenFacts = {
  orphanSignals: 0,
  achievements: 0,
  projects: [
    { id: "p1", name: "Big Migration", weight: 980, skillCount: 2, startYear: 2024 },
    { id: "p2", name: "Small Tool", weight: 5, skillCount: 4, startYear: 2020 },
  ],
};

test("flags a heavy-evidence, skill-thin project", () => {
  const f = detectHiddenWork(base);
  const thin = f.find((x) => x.kind === "skill-thin");
  assert.ok(thin, "skill-thin finding present");
  assert.ok(thin!.title.includes("Big Migration"));
  assert.equal(thin!.href, "/projects/p1/edit");
});

test("does NOT flag a low-evidence project as skill-thin", () => {
  const f = detectHiddenWork(base);
  assert.ok(!f.some((x) => x.id === "skill-thin:p2"), "small tool isn't flagged");
});

test("flags missing achievements when projects exist", () => {
  const f = detectHiddenWork(base);
  assert.ok(f.some((x) => x.kind === "no-achievements"));
});

test("no achievements finding once some exist", () => {
  const f = detectHiddenWork({ ...base, achievements: 3 });
  assert.ok(!f.some((x) => x.kind === "no-achievements"));
});

test("flags orphaned captured signals, scaled by count", () => {
  const f = detectHiddenWork({ ...base, orphanSignals: 12 });
  const o = f.find((x) => x.kind === "orphan-signals");
  assert.ok(o && o.title.includes("12"));
});

test("detects timeline gaps between first and last project", () => {
  const f = detectHiddenWork(base); // 2020 and 2024 → gaps 2021,2022,2023
  const gap = f.find((x) => x.kind === "timeline-gap");
  assert.ok(gap, "gap finding present");
  assert.ok(gap!.title.includes("2021") && gap!.title.includes("2023"));
});

test("clean career yields no findings", () => {
  const f = detectHiddenWork({
    orphanSignals: 0,
    achievements: 2,
    projects: [{ id: "p1", name: "Solid", weight: 100, skillCount: 6, startYear: 2024 }],
  });
  assert.equal(f.length, 0);
});

test("findings are ordered by score (most notable first)", () => {
  const f = detectHiddenWork({ ...base, orphanSignals: 30 });
  for (let i = 1; i < f.length; i++) assert.ok(f[i - 1].score >= f[i].score);
});
