import { test } from "node:test";
import assert from "node:assert/strict";
import { contentTypeFor, basename, isUuid } from "../lib/files";

test("basename handles Windows and POSIX separators", () => {
  assert.equal(basename("D:\\Catalyst-DCT\\plan.xlsx"), "plan.xlsx");
  assert.equal(basename("/home/u/work/report.pdf"), "report.pdf");
  assert.equal(basename("D:\\mixed/path\\to\\file.docx"), "file.docx");
  assert.equal(basename("nofolder.txt"), "nofolder.txt");
});

test("contentTypeFor maps common extensions, octet-stream otherwise", () => {
  assert.equal(contentTypeFor("a.pdf"), "application/pdf");
  assert.equal(contentTypeFor("a.DOCX"), "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
  assert.equal(contentTypeFor("a.xlsx"), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  assert.equal(contentTypeFor("notes.txt"), "text/plain; charset=utf-8");
  assert.equal(contentTypeFor("weird.zzz"), "application/octet-stream");
  assert.equal(contentTypeFor("noext"), "application/octet-stream");
});

test("isUuid accepts valid uuids, rejects junk (path-traversal guard)", () => {
  assert.equal(isUuid("3f2504e0-4f89-41d3-9a0c-0305e82c3301"), true);
  assert.equal(isUuid("../../etc/passwd"), false);
  assert.equal(isUuid("not-a-uuid"), false);
  assert.equal(isUuid(""), false);
  assert.equal(isUuid(undefined), false);
  assert.equal(isUuid(123), false);
});
