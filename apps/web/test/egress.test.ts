import { test } from "node:test";
import assert from "node:assert/strict";
import { checkSignal, SNIPPET_CAP } from "../lib/egress";

function good(extraPayload: Record<string, unknown> = {}) {
  return {
    kind: "file_touch",
    source_path: "C:/work/a.sql",
    captured_at: "2024-01-01T00:00:00Z",
    dedupe_key: "abc123",
    payload: { name: "a.sql", snippet: "select 1", ...extraPayload },
  };
}

test("accepts a well-formed derived signal", () => {
  assert.equal(checkSignal(good()).ok, true);
});

test("rejects a snippet over the cap (no raw body)", () => {
  const r = checkSignal(good({ snippet: "x".repeat(SNIPPET_CAP + 1) }));
  assert.equal(r.ok, false);
  if (!r.ok) assert.match(r.reason, /exceeds cap/);
});

test("accepts a snippet exactly at the cap", () => {
  assert.equal(checkSignal(good({ snippet: "x".repeat(SNIPPET_CAP) })).ok, true);
});

test("rejects forbidden full-body fields", () => {
  for (const k of ["content", "body", "raw", "fileBytes"]) {
    const r = checkSignal(good({ [k]: "whole file..." }));
    assert.equal(r.ok, false, `should reject ${k}`);
  }
});

test("rejects missing required fields", () => {
  assert.equal(checkSignal({ kind: "file_touch" }).ok, false);
  assert.equal(checkSignal(null).ok, false);
  assert.equal(checkSignal({ ...good(), dedupe_key: "" }).ok, false);
});

test("non-string snippet is rejected", () => {
  assert.equal(checkSignal(good({ snippet: 123 })).ok, false);
});
