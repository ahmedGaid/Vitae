import { test } from "node:test";
import assert from "node:assert/strict";
import { diffSkills } from "../lib/project";

test("diffSkills computes adds and removes, case-insensitive", () => {
  const { add, remove } = diffSkills(["PL/SQL", "Oracle"], ["oracle", "Python"]);
  assert.deepEqual(add, ["Python"]);
  assert.deepEqual(remove, ["PL/SQL"]);
});

test("diffSkills: identical sets → no change", () => {
  const { add, remove } = diffSkills(["A", "B"], ["b", "a"]);
  assert.deepEqual(add, []);
  assert.deepEqual(remove, []);
});

test("diffSkills: from empty / to empty", () => {
  assert.deepEqual(diffSkills([], ["X"]), { add: ["X"], remove: [] });
  assert.deepEqual(diffSkills(["X"], []), { add: [], remove: ["X"] });
});
