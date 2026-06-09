import { test } from "node:test";
import assert from "node:assert/strict";
import { buildEvidenceGraph, type GraphInput } from "../lib/graph";

const base: GraphInput = {
  project: { id: "p1", name: "EAM Migration" },
  company: { id: "c1", name: "Catalyst" },
  skills: [
    { id: "s1", name: "PL/SQL", weight: 0.9, sub: "High" },
    { id: "s2", name: "Oracle EAM", weight: 0.5, sub: "Medium" },
  ],
  people: [{ id: "pe1", name: "Jane", kind: "manager" }],
  achievements: [{ id: "a1", label: "Migrated 169k records" }],
  fileCount: 37,
  commitCount: 212,
};

test("center project node plus one node per satellite", () => {
  const g = buildEvidenceGraph(base);
  const center = g.nodes.find((n) => n.kind === "project")!;
  assert.equal(center.id, "p1");
  // 1 company + 2 skills + 1 person + 1 achievement + files + commits = 7 satellites
  assert.equal(g.nodes.length, 1 + 7);
  assert.equal(g.edges.length, 7, "every satellite is linked to the center");
});

test("every edge originates at the project center", () => {
  const g = buildEvidenceGraph(base);
  assert.ok(g.edges.every((e) => e.from === "p1"));
  const ids = new Set(g.nodes.map((n) => n.id));
  assert.ok(g.edges.every((e) => ids.has(e.to)), "edge targets all exist");
});

test("center is at the canvas center; satellites within bounds", () => {
  const g = buildEvidenceGraph(base, { width: 680, height: 520 });
  const center = g.nodes.find((n) => n.kind === "project")!;
  assert.equal(center.x, 340);
  assert.equal(center.y, 260);
  for (const n of g.nodes) {
    assert.ok(n.x >= 0 && n.x <= 680, `${n.label} x in bounds`);
    assert.ok(n.y >= 0 && n.y <= 520, `${n.label} y in bounds`);
  }
});

test("files and commits nodes reflect counts; omitted when zero", () => {
  const g = buildEvidenceGraph({ ...base, fileCount: 1, commitCount: 0 });
  const files = g.nodes.find((n) => n.kind === "files")!;
  assert.equal(files.label, "1 file");
  assert.equal(g.nodes.find((n) => n.kind === "commits"), undefined);
});

test("no company → no company node", () => {
  const g = buildEvidenceGraph({ ...base, company: null });
  assert.equal(g.nodes.find((n) => n.kind === "company"), undefined);
});

test("deterministic: same input → same positions", () => {
  const a = buildEvidenceGraph(base);
  const b = buildEvidenceGraph(base);
  assert.deepEqual(a, b);
});

test("minimal project (no satellites) still renders the center", () => {
  const g = buildEvidenceGraph({
    project: { id: "p", name: "Solo" },
    company: null,
    skills: [],
    people: [],
    achievements: [],
    fileCount: 0,
    commitCount: 0,
  });
  assert.equal(g.nodes.length, 1);
  assert.equal(g.edges.length, 0);
});
