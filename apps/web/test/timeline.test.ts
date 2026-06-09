import { test } from "node:test";
import assert from "node:assert/strict";
import { parseTimelineFilters } from "../lib/timeline";

function getter(map: Record<string, string>) {
  return (k: string) => (k in map ? map[k] : null);
}

test("defaults: no filters, limit 50, offset 0", () => {
  const f = parseTimelineFilters(getter({}));
  assert.equal(f.type, null);
  assert.equal(f.from, null);
  assert.equal(f.to, null);
  assert.equal(f.limit, 50);
  assert.equal(f.offset, 0);
});

test("known type passes, unknown type ignored", () => {
  assert.equal(parseTimelineFilters(getter({ type: "started_project" })).type, "started_project");
  assert.equal(parseTimelineFilters(getter({ type: "bogus" })).type, null);
});

test("limit clamped to [1,200], offset floored at 0", () => {
  assert.equal(parseTimelineFilters(getter({ limit: "9999" })).limit, 200);
  assert.equal(parseTimelineFilters(getter({ limit: "0" })).limit, 50); // 0 -> falsy -> default 50
  assert.equal(parseTimelineFilters(getter({ limit: "-5" })).limit, 1);
  assert.equal(parseTimelineFilters(getter({ offset: "-3" })).offset, 0);
});

test("from/to parse to dates; invalid -> null", () => {
  const f = parseTimelineFilters(getter({ from: "2024-01-01", to: "nope" }));
  assert.ok(f.from instanceof Date);
  assert.equal(f.from?.getUTCFullYear(), 2024);
  assert.equal(f.to, null);
});

test("project/company/skill: valid uuid passes, junk ignored", () => {
  const uuid = "11111111-2222-3333-4444-555555555555";
  const f = parseTimelineFilters(getter({ projectId: uuid, companyId: "not-a-uuid", skillId: uuid }));
  assert.equal(f.projectId, uuid);
  assert.equal(f.companyId, null, "non-uuid rejected (no injection surface)");
  assert.equal(f.skillId, uuid);
});

test("entity filters default to null", () => {
  const f = parseTimelineFilters(getter({}));
  assert.equal(f.projectId, null);
  assert.equal(f.companyId, null);
  assert.equal(f.skillId, null);
});
