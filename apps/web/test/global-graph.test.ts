import { test } from "node:test";
import assert from "node:assert/strict";
import { buildGlobalGraph, type GlobalGraphInput } from "../lib/global-graph";

const input: GlobalGraphInput = {
  companies: [
    { id: "c1", name: "Catalyst" },
    { id: "c2", name: "Wadi" },
  ],
  projects: [
    { id: "p1", name: "EAM Migration", companyId: "c1", weight: 1 },
    { id: "p2", name: "OPM Training", companyId: "c2", weight: 0.5 },
    { id: "p3", name: "Side Project", companyId: null, weight: 0.2 },
  ],
  skills: [
    { id: "s1", name: "PL/SQL", projectIds: ["p1", "p2"] }, // shared across two companies
    { id: "s2", name: "React", projectIds: ["p3"] },
    { id: "s3", name: "Orphan", projectIds: ["nope"] }, // links to no placed project
  ],
  people: [{ id: "pe1", name: "Jane", kind: "manager", projectIds: ["p1"] }],
};

test("global graph has self + every entity kind as nodes", () => {
  const g = buildGlobalGraph(input);
  const ids = new Set(g.nodes.map((n) => n.id));
  assert.ok(ids.has("self"));
  assert.ok(ids.has("company:c1") && ids.has("company:c2"));
  assert.ok(ids.has("project:p1") && ids.has("project:p3"));
  assert.ok(ids.has("skill:s1"));
  assert.ok(ids.has("person:pe1"));
  assert.deepEqual(g.stats, { projects: 3, companies: 2, skills: 3, people: 1 });
});

test("a skill linking to no placed project is dropped (no floating node)", () => {
  const g = buildGlobalGraph(input);
  assert.ok(!g.nodes.some((n) => n.id === "skill:s3"));
  assert.ok(!g.edges.some((e) => e.to === "skill:s3"));
});

test("companyless project hangs off You; company project hangs off its company", () => {
  const g = buildGlobalGraph(input);
  assert.ok(g.edges.some((e) => e.from === "self" && e.to === "project:p3"));
  assert.ok(g.edges.some((e) => e.from === "company:c1" && e.to === "project:p1"));
  assert.ok(g.edges.some((e) => e.from === "self" && e.to === "company:c1"));
});

test("shared skill bridges both its projects and notes the count", () => {
  const g = buildGlobalGraph(input);
  const froms = new Set(g.edges.filter((e) => e.to === "skill:s1").map((e) => e.from));
  assert.ok(froms.has("project:p1") && froms.has("project:p2"), "edges to both projects");
  const s1 = g.nodes.find((n) => n.id === "skill:s1")!;
  assert.equal(s1.sub, "2 projects");
});

test("layout is deterministic", () => {
  assert.deepEqual(buildGlobalGraph(input), buildGlobalGraph(input));
});

test("empty career → only the self node, zeroed stats", () => {
  const g = buildGlobalGraph({ companies: [], projects: [], skills: [], people: [] });
  assert.equal(g.nodes.length, 1);
  assert.equal(g.nodes[0].id, "self");
  assert.deepEqual(g.stats, { projects: 0, companies: 0, skills: 0, people: 0 });
});
