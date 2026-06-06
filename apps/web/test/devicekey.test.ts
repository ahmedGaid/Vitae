import { test } from "node:test";
import assert from "node:assert/strict";
import {
  bearerFrom,
  generateDeviceKey,
  hashKey,
  verifyDeviceKey,
} from "../lib/devicekey";
import type { Db } from "../lib/user";

test("hashKey is deterministic and not the raw token", () => {
  const h1 = hashKey("vitae_dk_abc");
  const h2 = hashKey("vitae_dk_abc");
  assert.equal(h1, h2);
  assert.notEqual(h1, "vitae_dk_abc");
  assert.equal(h1.length, 64); // sha-256 hex
});

test("generateDeviceKey returns prefixed raw + matching hash", () => {
  const { raw, hash } = generateDeviceKey();
  assert.match(raw, /^vitae_dk_/);
  assert.equal(hash, hashKey(raw));
  assert.notEqual(generateDeviceKey().raw, generateDeviceKey().raw); // unique
});

test("bearerFrom parses Authorization header", () => {
  assert.equal(bearerFrom("Bearer vitae_dk_x"), "vitae_dk_x");
  assert.equal(bearerFrom("bearer  vitae_dk_y "), "vitae_dk_y");
  assert.equal(bearerFrom(null), null);
  assert.equal(bearerFrom("Basic abc"), null);
});

// Fake db that returns `rows` from select and records update calls.
function fakeDb(rows: Array<{ id: string; userId: string; revoked: boolean }>) {
  const updates: string[] = [];
  const db = {
    select: () => ({ from: () => ({ where: async () => rows }) }),
    update: () => ({ set: () => ({ where: async (c: unknown) => { updates.push(String(c)); } }) }),
  } as unknown as Db;
  return { db, updates };
}

test("verifyDeviceKey returns userId for a known active key", async () => {
  const { db } = fakeDb([{ id: "k1", userId: "user_1", revoked: false }]);
  const uid = await verifyDeviceKey(db, "vitae_dk_known");
  assert.equal(uid, "user_1");
});

test("verifyDeviceKey rejects revoked, unknown, and malformed keys", async () => {
  const revoked = fakeDb([{ id: "k1", userId: "user_1", revoked: true }]);
  assert.equal(await verifyDeviceKey(revoked.db, "vitae_dk_x"), null);

  const unknown = fakeDb([]);
  assert.equal(await verifyDeviceKey(unknown.db, "vitae_dk_x"), null);

  assert.equal(await verifyDeviceKey(unknown.db, "not_a_vitae_key"), null);
  assert.equal(await verifyDeviceKey(unknown.db, null), null);
});
