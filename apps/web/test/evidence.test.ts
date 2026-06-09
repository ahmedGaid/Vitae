import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseEvidence,
  evidenceWeight,
  hasEvidence,
  formatEvidence,
} from "../lib/evidence";

test("parseEvidence coerces loose jsonb safely", () => {
  const e = parseEvidence({ files: 37, commits: 212, signal_ids: ["a", "b"], sample_paths: ["x/y"] });
  assert.deepEqual(e, { files: 37, commits: 212, signalIds: ["a", "b"], samplePaths: ["x/y"] });
});

test("parseEvidence tolerates null / missing / wrong types", () => {
  assert.deepEqual(parseEvidence(null), { files: 0, commits: 0, signalIds: [], samplePaths: [] });
  assert.deepEqual(parseEvidence(undefined), { files: 0, commits: 0, signalIds: [], samplePaths: [] });
  // negative / non-number counts and non-string ids are dropped
  const e = parseEvidence({ files: -3, commits: "12", signal_ids: [1, "ok", null] });
  assert.equal(e.files, 0);
  assert.equal(e.commits, 0);
  assert.deepEqual(e.signalIds, ["ok"]);
});

test("evidenceWeight falls back to signal count when files/commits absent", () => {
  assert.equal(evidenceWeight({ files: 3, commits: 5 }), 8);
  assert.equal(evidenceWeight({ signal_ids: ["a", "b", "c"] }), 3);
  assert.equal(evidenceWeight({}), 0);
});

test("hasEvidence", () => {
  assert.equal(hasEvidence({ commits: 1 }), true);
  assert.equal(hasEvidence({ signal_ids: ["a"] }), true);
  assert.equal(hasEvidence(null), false);
  assert.equal(hasEvidence({ files: 0, commits: 0, signal_ids: [] }), false);
});

test("formatEvidence renders a short human string, pluralized", () => {
  assert.equal(formatEvidence({ files: 37, commits: 212 }), "212 commits · 37 documents");
  assert.equal(formatEvidence({ files: 1, commits: 1 }), "1 commit · 1 document");
  assert.equal(formatEvidence({ files: 5 }), "5 documents");
  assert.equal(formatEvidence({ signal_ids: ["a", "b"] }), "2 signals");
  assert.equal(formatEvidence(null), null);
  assert.equal(formatEvidence({ files: 0, commits: 0 }), null);
});
