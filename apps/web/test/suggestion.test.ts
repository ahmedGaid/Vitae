import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeProposed, normalizeSkills, toDateOnly } from "../lib/suggestion";

test("normalizeSkills handles arrays, strings, dedupe", () => {
  assert.deepEqual(normalizeSkills(["SQL", "Python"]), ["SQL", "Python"]);
  assert.deepEqual(normalizeSkills("SQL, Python ,SQL"), ["SQL", "Python"]); // dedupe (case-insensitive)
  assert.deepEqual(normalizeSkills("a\nb"), ["a", "b"]);
  assert.deepEqual(normalizeSkills(123), []);
  assert.deepEqual(normalizeSkills(""), []);
});

test("toDateOnly extracts YYYY-MM-DD or null", () => {
  assert.equal(toDateOnly("2024-03-01"), "2024-03-01");
  assert.equal(toDateOnly("2024-03-01T12:00:00Z"), "2024-03-01");
  assert.equal(toDateOnly(""), null);
  assert.equal(toDateOnly("nope"), null);
  assert.equal(toDateOnly(undefined), null);
});

test("mergeProposed uses proposal when no edits", () => {
  const r = mergeProposed({
    name: "EAM Migration",
    description: "data migration",
    category: "Company",
    skills: ["SQL", "PL/SQL"],
    date_start: "2021-09-01",
    date_end: "2024-01-01",
  });
  assert.equal(r.name, "EAM Migration");
  assert.equal(r.category, "Company");
  assert.deepEqual(r.skills, ["SQL", "PL/SQL"]);
  assert.equal(r.dateStart, "2021-09-01");
  assert.equal(r.dateEnd, "2024-01-01");
});

test("mergeProposed: edits override the proposal", () => {
  const r = mergeProposed(
    { name: "Orig", skills: ["SQL"], category: "Company" },
    { name: "Edited", skills: "SQL, React", date_start: "2022-01-01" },
  );
  assert.equal(r.name, "Edited");
  assert.deepEqual(r.skills, ["SQL", "React"]);
  assert.equal(r.dateStart, "2022-01-01");
});

test("mergeProposed: empty edit falls back, never blank name", () => {
  const r = mergeProposed({ name: "Kept" }, { name: "   " });
  assert.equal(r.name, "Kept");
  const r2 = mergeProposed({}, {});
  assert.equal(r2.name, "Untitled project");
  assert.equal(r2.category, "Company");
});
