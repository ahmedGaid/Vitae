import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveAppUser, type Db, type AppUserRow } from "../lib/user";

function row(id: string, email = "a@b.com"): AppUserRow {
  return { id, email, displayName: null, createdAt: new Date(0) };
}

// Build a fake db whose select returns `selectResults` (a queue, one per select
// call) and whose insert returns `insertResult`. Cast to the real Db type since
// we only exercise the handful of methods resolveAppUser actually calls.
function fakeDb(opts: {
  selectResults: AppUserRow[][];
  insertResult: AppUserRow[];
}): { db: Db; calls: { selects: number; inserts: number } } {
  const calls = { selects: 0, inserts: 0 };
  const db = {
    select: () => ({
      from: () => ({
        where: async () => opts.selectResults[calls.selects++] ?? [],
      }),
    }),
    insert: () => ({
      values: () => ({
        onConflictDoNothing: () => ({
          returning: async () => {
            calls.inserts++;
            return opts.insertResult;
          },
        }),
      }),
    }),
  } as unknown as Db;
  return { db, calls };
}

test("returns existing user without inserting", async () => {
  const { db, calls } = fakeDb({
    selectResults: [[row("u1")]],
    insertResult: [],
  });
  const r = await resolveAppUser(db, { id: "u1", email: "a@b.com" });
  assert.equal(r.id, "u1");
  assert.equal(calls.inserts, 0);
});

test("creates user on first sign-in", async () => {
  const { db, calls } = fakeDb({
    selectResults: [[]], // not found
    insertResult: [row("u2", "new@x.com")],
  });
  const r = await resolveAppUser(db, { id: "u2", email: "new@x.com" });
  assert.equal(r.id, "u2");
  assert.equal(r.email, "new@x.com");
  assert.equal(calls.inserts, 1);
});

test("re-reads on insert race (conflict no-op)", async () => {
  const { db } = fakeDb({
    selectResults: [[], [row("u3")]], // miss, then the racer's row
    insertResult: [], // onConflictDoNothing returned nothing
  });
  const r = await resolveAppUser(db, { id: "u3", email: "a@b.com" });
  assert.equal(r.id, "u3");
});
