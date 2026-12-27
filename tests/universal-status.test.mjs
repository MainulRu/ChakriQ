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
  return { store: new UniversalStatusStore({ storage }, {}), values };
}

test("backfill marks completion when the final page is empty", async () => {
  const { store } = makeStore();
  const before = await store.fetch(new Request("https://do/meta"));
  assert.equal((await before.json()).backfillComplete, false);
  const completed = await store.fetch(new Request("https://do/import", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ items: [], complete: true, advanceCursor: true })
  }));
  assert.equal(completed.status, 200);
  assert.equal((await completed.json()).backfillComplete, true);
  const after = await store.fetch(new Request("https://do/meta"));
  assert.equal((await after.json()).backfillComplete, true);
});

test("status mutations enqueue a D1 mirror and only matching versions can acknowledge it", async () => {
  const { store } = makeStore();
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

test("delete mutations enqueue a versioned D1 tombstone", async () => {
  const { store } = makeStore();
  const id = "q_" + "d".repeat(64);
  const created = await store.fetch(new Request("https://do/record", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id, mutationId: "delete-create", payload: { question: "remove me" }, status: "draft" })
  }));
  assert.equal(created.status, 200);
  const removed = await store.fetch(new Request("https://do/delete", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id, mutationId: "delete-1", expectedVersion: 1 })
  }));
  assert.equal(removed.status, 200);
  const result = await removed.json();
  assert.equal(result.record.deleted, true);
  assert.equal(result.record.version, 2);
  const queue = await store.fetch(new Request("https://do/outbox?limit=10"));
  const items = (await queue.json()).items;
  assert.equal(items.length, 1);
  assert.equal(items[0].deleted, true);
  assert.equal(items[0].version, 2);
});

test("internal ID replacement deletes only the old status record and suppresses GitHub deletion", async () => {
  const { store } = makeStore();
  const id = "q_" + "e".repeat(64);
  const created = await store.fetch(new Request("https://do/record", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id, mutationId: "migration-create", payload: { question: "edited" }, status: "draft" })
  }));
  assert.equal(created.status, 200);
  const removed = await store.fetch(new Request("https://do/delete", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id, mutationId: "migration-delete", expectedVersion: 1, syncGitHub: false })
  }));
  assert.equal(removed.status, 200);
  const queue = await store.fetch(new Request("https://do/outbox?limit=10"));
  const items = (await queue.json()).items;
  assert.equal(items.length, 1);
  assert.equal(items[0].deleted, true);
  assert.equal(items[0].syncGitHub, false);
});

test("record edits require the expected version and preserve version ordering", async () => {
  const { store } = makeStore();
  const id = "q_" + "f".repeat(64);
  const create = await store.fetch(new Request("https://do/record", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id, mutationId: "edit-create", payload: { question: "old" }, status: "review" })
  }));
  assert.equal(create.status, 200);
  const stale = await store.fetch(new Request("https://do/record", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id, mutationId: "edit-stale", payload: { question: "stale" }, expectedVersion: 0 })
  }));
  assert.equal(stale.status, 409);
  const edit = await store.fetch(new Request("https://do/record", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id, mutationId: "edit-current", payload: { question: "new" }, status: "review", expectedVersion: 1 })
  }));
  assert.equal(edit.status, 200);
  const result = await edit.json();
  assert.equal(result.record.payload.question, "new");
  assert.equal(result.record.status, "review");
  assert.equal(result.record.version, 2);
});

test("outbox scans past deferred entries instead of starving later due entries", async () => {
  const { store, values } = makeStore();
  const deferred = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  for (let i = 0; i < 1001; i++) {
    const id = "q_" + i.toString(16).padStart(64, "0");
    values.set("outbox:d1:" + id, {
      store: "d1", id, payload: {}, status: "draft", version: 1,
      updatedAt: new Date().toISOString(), attempts: 1, nextAttemptAt: deferred
    });
  }
  const dueId = "q_" + "f".repeat(64);
  values.set("outbox:d1:" + dueId, {
    store: "d1", id: dueId, payload: {}, status: "draft", version: 1,
    updatedAt: new Date().toISOString(), attempts: 0, nextAttemptAt: new Date().toISOString()
  });
  const response = await store.fetch(new Request("https://do/outbox?limit=10"));
  const items = (await response.json()).items;
  assert.equal(items.length, 1);
  assert.equal(items[0].id, dueId);
});
