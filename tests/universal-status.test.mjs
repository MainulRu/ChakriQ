import test from "node:test";
import assert from "node:assert/strict";
import { UniversalStatusStore } from "../services/api/src/universal-status.ts";

function makeStore() {
  const values = new Map();
  const storage = {
    async get(key) { return values.get(key); },
    async put(key, value) {
      if (typeof key === "object" && key !== null) {
        for (const [name, item] of Object.entries(key)) values.set(name, item);
      } else values.set(key, value);
    },
    async delete(key) { return values.delete(key); },
    async list(options = {}) {
      const prefix = options.prefix || "";
      const startAfter = options.startAfter || "";
      const limit = options.limit || 1000;
      const entries = [...values.entries()]
        .filter(([key]) => key.startsWith(prefix) && (!startAfter || key > startAfter))
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(0, limit);
      return new Map(entries);
    }
  };
  return new UniversalStatusStore({ storage }, {});
}

test("status mutations enqueue a D1 mirror and only matching versions can acknowledge it", async () => {
  const store = makeStore();
  const id = "q_" + "a".repeat(64);
  const create = await store.fetch(new Request("https://do/record", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      id,
      mutationId: "create-1",
      payload: { question: "test" },
      status: "draft",
      updatedBy: "test"
    })
  }));
  assert.equal(create.status, 200);

  const change = await store.fetch(new Request("https://do/status", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      id,
      mutationId: "status-1",
      expectedVersion: 1,
      status: "review",
      updatedBy: "test"
    })
  }));
  assert.equal(change.status, 200);
  const changed = await change.json();
  assert.equal(changed.record.status, "review");
  assert.equal(changed.record.version, 2);

  const queued = await store.fetch(new Request("https://do/outbox?limit=10"));
  const items = (await queued.json()).items;
  assert.equal(items.length, 1);
  assert.equal(items[0].id, id);
  assert.equal(items[0].status, "review");
  assert.equal(items[0].version, 2);

  const staleAck = await store.fetch(new Request("https://do/outbox/ack", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id, version: 1 })
  }));
  assert.equal((await staleAck.json()).acknowledged, false);

  const failed = await store.fetch(new Request("https://do/outbox/fail", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id, version: 2, error: "temporary D1 quota" })
  }));
  assert.equal((await failed.json()).recorded, true);
  const deferred = await store.fetch(new Request("https://do/outbox?limit=10"));
  assert.equal((await deferred.json()).items.length, 0);

  const validAck = await store.fetch(new Request("https://do/outbox/ack", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id, version: 2 })
  }));
  assert.equal((await validAck.json()).acknowledged, true);

  const empty = await store.fetch(new Request("https://do/outbox?limit=10"));
  assert.equal((await empty.json()).items.length, 0);
});
