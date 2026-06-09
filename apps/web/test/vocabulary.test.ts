import { test } from "node:test";
import assert from "node:assert/strict";
import {
  collectVocabAdds,
  normalizeTags,
  validateField,
  VocabConflictError,
  type Lists,
} from "../lib/vocabulary";

const lists: Lists = {
  category: ["Company", "Freelance"],
  role: ["Engineer"],
  tag: ["internal"],
  skill: ["SQL", "Python"],
};

test("validateField: value in its own list is known", () => {
  assert.deepEqual(validateField("category", "Company", lists), { ok: true, known: true });
  assert.deepEqual(validateField("category", "company", lists), { ok: true, known: true }); // case-insensitive
  assert.deepEqual(validateField("skill", "Python", lists), { ok: true, known: true });
});

test("validateField: absent everywhere is unknown (not an error)", () => {
  assert.deepEqual(validateField("category", "Government", lists), { ok: true, known: false });
  assert.deepEqual(validateField("tag", "new-tag", lists), { ok: true, known: false });
});

test("validateField: cross-type value is a conflict (skill into category)", () => {
  assert.deepEqual(validateField("category", "Python", lists), {
    ok: false,
    conflictType: "skill",
  });
  assert.deepEqual(validateField("role", "internal", lists), {
    ok: false,
    conflictType: "tag",
  });
});

test("validateField: empty value is a no-op accept", () => {
  assert.deepEqual(validateField("category", "", lists), { ok: true, known: true });
});

test("normalizeTags handles arrays, strings, dedupe", () => {
  assert.deepEqual(normalizeTags(["a", "b", "a"]), ["a", "b"]);
  assert.deepEqual(normalizeTags("a, b ,A"), ["a", "b"]);
  assert.deepEqual(normalizeTags(123), []);
});

test("collectVocabAdds: only flagged unknowns are collected, conflicts throw", () => {
  const resolved = { category: "Government", role: "Engineer", tags: ["internal", "urgent"] };
  // add Government (category) + urgent (tag); Engineer/internal known; nothing else
  const out = collectVocabAdds(resolved, lists, {
    category: ["Government"],
    tag: ["urgent"],
  });
  assert.deepEqual(
    out.sort((a, b) => a.value.localeCompare(b.value)),
    [
      { type: "category", value: "Government" },
      { type: "tag", value: "urgent" },
    ],
  );
});

test("collectVocabAdds: unknown NOT flagged is use-once (not collected)", () => {
  const out = collectVocabAdds(
    { category: "Government", role: "", tags: [] },
    lists,
    {}, // no add flags
  );
  assert.deepEqual(out, []);
});

test("collectVocabAdds: cross-type value throws VocabConflictError (422)", () => {
  assert.throws(
    () => collectVocabAdds({ category: "Python", role: "", tags: [] }, lists, {}),
    (e: unknown) => e instanceof VocabConflictError && e.status === 422,
  );
});
