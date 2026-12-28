import test from "node:test";
import assert from "node:assert/strict";
import { UniversalStatusStore } from "../services/api/src/universal-status.ts";

function makeStore() {
  const values = new Map();
  let transactionTail = Promise.resolve();
  let transactionValues = null;
  const storage = {
    async get(key) { return (transactionValues || values).get(key); },
    async put(key, value) {
      const target = transactionValues || values;
      if (typeof key === "object" && key !== null) {
        for (const [name, item] of Object.entries(key)) target.set(name, item);
      } else target.set(key, value);
    },
    async transaction(callback) {
      let release;
      const previous = transactionTail;
      transactionTail = new Promise(resolve => { release = resolve; });
      await previous;
      const staged = new Map(values);
      transactionValues = staged;
      try {
        const result = await callback();
        values.clear();
        for (const [key, value] of staged) values.set(key, value);
        return result;
      } finally {
        transactionValues = null;
        release();
      }
    },
    async delete(key) { return (transactionValues || values).delete(key); },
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

test("meta reports complete live record, status, and tombstone counts", async () => {
  const { store } = makeStore();
  const first = "q_" + "a".repeat(64), second = "q_" + "b".repeat(64);
  for (const [id, mutationId, status] of [[first, "meta-draft", "draft"], [second, "meta-published", "published"]]) {
   const response = await store.fetch(new Request("https://do/record", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ id, mutationId, payload: { question: id }, status })
   }));
   assert.equal(response.status, 200);
  }
  const removed = await store.fetch(new Request("https://do/delete", {
   method: "POST", headers: { "content-type": "application/json" },
   body: JSON.stringify({ id: first, mutationId: "meta-delete", expectedVersion: 1 })
  }));
  assert.equal(removed.status, 200);
  const meta = await (await store.fetch(new Request("https://do/meta"))).json();
  assert.equal(meta.totalRecords, 2);
  assert.equal(meta.activeRecords, 1);
  assert.equal(meta.deletedRecords, 1);
  assert.equal(meta.counts.draft, 0);
  assert.equal(meta.counts.published, 1);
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
  assert.equal(staleAck.status, 200);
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
  assert.equal(validAck.status, 200);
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


test("concurrent mutations with the same expected version allow only one winner", async () => {
  const { store } = makeStore();
  const id = "q_" + "b".repeat(64);
  const create = await store.fetch(new Request("https://do/record", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id, mutationId: "race-create", payload: { question: "initial" }, status: "draft" })
  }));
  assert.equal(create.status, 200);

  const mutate = (mutationId, question) => store.fetch(new Request("https://do/record", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      id, mutationId, expectedVersion: 1,
      payload: { question }, status: "draft"
    })
  }));
  const responses = await Promise.all([
    mutate("race-edit-a", "first edit"),
    mutate("race-edit-b", "second edit")
  ]);
  assert.deepEqual(responses.map(response => response.status).sort(), [200, 409]);
  const current = await store.fetch(new Request("https://do/record?id=" + id));
  const record = (await current.json()).record;
  assert.equal(record.version, 2);
  assert.ok(["first edit", "second edit"].includes(record.payload.question));
  const events = await store.fetch(new Request("https://do/events?after=0&limit=10"));
  assert.equal((await events.json()).sequence, 2);
});


test("concurrent edit, status change, and delete mutations share one version guard", async () => {
  for (const [label, firstPath, firstBody, secondPath, secondBody] of [
    ["edit versus verify", "/record", { payload: { question: "edited" } }, "/record", { payload: { question: "verified" } }],
    ["edit versus status", "/record", { payload: { question: "edited" } }, "/status", { status: "review" }],
    ["edit versus delete", "/record", { payload: { question: "edited" } }, "/delete", {}]
  ]) {
    const { store } = makeStore();
    const id = "q_" + (label === "edit versus verify" ? "1" : label === "edit versus status" ? "2" : "3").repeat(64);
    const create = await store.fetch(new Request("https://do/record", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, mutationId: label + "-create", payload: { question: "initial" }, status: "draft" })
    }));
    assert.equal(create.status, 200);
    const mutate = (path, body, mutationId) => store.fetch(new Request("https://do" + path, {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, mutationId, expectedVersion: 1, ...body })
    }));
    const responses = await Promise.all([
      mutate(firstPath, firstBody, label + "-a"),
      mutate(secondPath, secondBody, label + "-b")
    ]);
    assert.deepEqual(responses.map(response => response.status).sort(), [200, 409], label);
    const record = (await (await store.fetch(new Request("https://do/record?id=" + id))).json()).record;
    assert.equal(record.version, 2, label);
    const events = await store.fetch(new Request("https://do/events?after=0&limit=10"));
    assert.equal((await events.json()).sequence, 2, label);
  }
});


test("outbox ack and retry racing cannot resurrect an acknowledged item", async () => {
  const { store } = makeStore();
  const id = "q_" + "9".repeat(64);
  const created = await store.fetch(new Request("https://do/record", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ id, mutationId: "outbox-race-create", payload: { question: "x" }, status: "draft" })
  }));
  assert.equal(created.status, 200);
  const post = (path, body) => store.fetch(new Request("https://do" + path, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body)
  }));
  const results = await Promise.all([
    post("/outbox/ack", { id, version: 1 }),
    post("/outbox/fail", { id, version: 1, error: "late retry" })
  ]);
  assert.ok(results.every(response => response.status === 200));
  const queue = await store.fetch(new Request("https://do/outbox?limit=10"));
  assert.equal((await queue.json()).items.length, 0);
});

test("replica version updates are monotonic under concurrent writes", async () => {
  const { store } = makeStore();
  const id = "q_" + "8".repeat(64);
  const post = version => store.fetch(new Request("https://do/replica", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ store: "d1", id, version, status: "synced" })
  }));
  const responses = await Promise.all([post(8), post(7)]);
  assert.equal(responses.filter(response => response.status === 200).length, 1);
  assert.equal(responses.filter(response => response.status === 409).length, 1);
  const replicas = await store.fetch(new Request("https://do/replicas"));
  const item = (await replicas.json()).items.find(value => value.id === id);
  assert.equal(item.version, 8);
});

test("admin payload mutations enqueue an independent full-payload GitHub snapshot", async () => {
  const { store } = makeStore();
  const id = "q_" + "7".repeat(64);
  const payload = { question: "বাংলা প্রশ্ন", options: { A: "ক", B: "খ", C: "গ", D: "ঘ" }, answer: "B", examHistory: [{ examSlug: "test-exam", questionNumber: "1" }] };
  const created = await store.fetch(new Request("https://do/record", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ id, mutationId: "github-payload-create", payload, status: "draft", updatedBy: "admin-1" })
  }));
  assert.equal(created.status, 200);
  const first = await store.fetch(new Request("https://do/github-outbox?limit=10"));
  const firstItems = (await first.json()).items;
  assert.equal(firstItems.length, 1);
  assert.deepEqual(firstItems[0].payload, payload);
  assert.equal(firstItems[0].status, "draft");
  assert.equal(firstItems[0].version, 1);

  const changed = await store.fetch(new Request("https://do/status", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ id, mutationId: "github-payload-review", expectedVersion: 1, status: "review" })
  }));
  assert.equal(changed.status, 200);
  const latest = await store.fetch(new Request("https://do/github-outbox?limit=10"));
  const latestItems = (await latest.json()).items;
  assert.equal(latestItems.length, 1);
  assert.equal(latestItems[0].status, "review");
  assert.deepEqual(latestItems[0].payload, payload);

  const ack = await store.fetch(new Request("https://do/github-outbox/ack", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ id, version: 2 })
  }));
  assert.equal((await ack.json()).acknowledged, true);
  const empty = await store.fetch(new Request("https://do/github-outbox?limit=10"));
  assert.equal((await empty.json()).items.length, 0);
});

test("GitHub payload outbox retains deleted tombstones and retries failures", async () => {
  const { store } = makeStore();
  const id = "q_" + "6".repeat(64);
  await store.fetch(new Request("https://do/record", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ id, mutationId: "github-delete-create", payload: { question: "remove" }, status: "draft" })
  }));
  await store.fetch(new Request("https://do/delete", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ id, mutationId: "github-delete", expectedVersion: 1 })
  }));
  const queued = await store.fetch(new Request("https://do/github-outbox?limit=10"));
  const item = (await queued.json()).items[0];
  assert.equal(item.deleted, true);
  assert.equal(item.version, 2);
  const failed = await store.fetch(new Request("https://do/github-outbox/fail", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ id, version: 2, error: "temporary GitHub failure" })
  }));
  assert.equal((await failed.json()).recorded, true);
  const deferred = await store.fetch(new Request("https://do/github-outbox?limit=10"));
  assert.equal((await deferred.json()).items.length, 0);
});

test("Review queue can be imported, listed, decided, and creates a Draft in Durable Object", async () => {
  const { store } = makeStore();
  const id = "r_" + "5".repeat(64);
  const review = {
    id, batch_id: "batch-1", question_id: null,
    source: { examSlug: "exam-1", questionNumber: "7" },
    payload: { question: "উত্তরবিহীন প্রশ্ন" }, reasons: ["missing_answer"],
    status: "open", created_at: "2026-12-27T10:00:00.000Z", updated_at: "2026-12-27T10:00:00.000Z"
  };
  const imported = await store.fetch(new Request("https://do/reviews/import", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ items: [review], complete: true })
  }));
  assert.equal(imported.status, 200);
  assert.equal((await imported.json()).imported, 1);
  const listed = await store.fetch(new Request("https://do/reviews?status=open&limit=20"));
  const page = await listed.json();
  assert.equal(page.items.length, 1);
  assert.equal(page.items[0].source.examSlug, "exam-1");
  assert.equal(page.items[0].reasons[0], "missing_answer");

  const questionId = "q_" + "4".repeat(64);
  const decision = await store.fetch(new Request("https://do/reviews/decision", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({
      id, mutationId: "review-approve-1", decision: "approve", reviewerId: "admin-1",
      questionId, correctedQuestion: { question: "সংশোধিত প্রশ্ন", subjectId: "bn", options: { A: "ক", B: "খ", C: "গ", D: "ঘ" }, answer: "B" }
    })
  }));
  assert.equal(decision.status, 200);
  assert.equal((await decision.json()).status, "resolved");
  const closed = await store.fetch(new Request("https://do/reviews?status=open&limit=20"));
  assert.equal((await closed.json()).items.length, 0);
  const draft = await store.fetch(new Request("https://do/record?id=" + questionId));
  const record = (await draft.json()).record;
  assert.equal(record.status, "draft");
  assert.equal(record.payload.question, "সংশোধিত প্রশ্ন");
  const githubQueue = await store.fetch(new Request("https://do/github-review-outbox?limit=20"));
  assert.equal((await githubQueue.json()).items[0].record.status, "resolved");
  const questionQueue = await store.fetch(new Request("https://do/github-outbox?limit=20"));
  assert.equal((await questionQueue.json()).items[0].payload.question, "সংশোধিত প্রশ্ন");
});

test("Review decisions use the GitHub outbox without creating D1 reconciliation", async () => {
  const { store } = makeStore();
  const id = "r_" + "3".repeat(64);
  await store.fetch(new Request("https://do/reviews/import", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ items: [{ id, status: "open", payload: { question: "x" }, source: {}, reasons: [] }] })
  }));
  const decision = await store.fetch(new Request("https://do/reviews/decision", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ id, mutationId: "review-dismiss-1", decision: "dismiss", reviewerId: "admin-1" })
  }));
  assert.equal(decision.status, 200);
  const githubQueue = await store.fetch(new Request("https://do/github-review-outbox?limit=10"));
  const githubItems = (await githubQueue.json()).items;
  assert.equal(githubItems.length, 1);
  assert.equal(githubItems[0].record.status, "dismissed");
  const d1Queue = await store.fetch(new Request("https://do/d1-review-outbox?limit=10"));
  assert.equal((await d1Queue.json()).items.length, 0);
});


test("Published mutations enqueue a D1-independent Firebase mirror with protected answer separation", async () => {
  const { store } = makeStore();
  const id = "q_" + "c".repeat(64);
  const payload = { question: "প্রকাশিত প্রশ্ন", options: { A: "ক", B: "খ", C: "গ", D: "ঘ" }, answer: "B" };
  const created = await store.fetch(new Request("https://do/record", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ id, mutationId: "firebase-create-draft", payload, status: "draft", syncD1: false })
  }));
  assert.equal(created.status, 200);
  let queue = await store.fetch(new Request("https://do/firebase-outbox?limit=10"));
  assert.equal((await queue.json()).items.length, 0);

  const published = await store.fetch(new Request("https://do/status", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ id, mutationId: "firebase-publish", expectedVersion: 1, status: "published", syncD1: false })
  }));
  assert.equal(published.status, 200);
  queue = await store.fetch(new Request("https://do/firebase-outbox?limit=10"));
  const items = (await queue.json()).items;
  assert.equal(items.length, 1);
  assert.equal(items[0].id, id);
  assert.equal(items[0].status, "published");
  assert.equal(items[0].version, 2);
  assert.deepEqual(items[0].payload, payload);
  assert.equal(items[0].store, "firebase");
});

test("Firebase outbox retries transient failures, marks permanent failures, and retries manually", async () => {
  const { store } = makeStore();
  const id = "q_" + "a".repeat(64);
  await store.fetch(new Request("https://do/record", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ id, mutationId: "firebase-retry-create", payload: { answer: "A" }, status: "published" })
  }));
  const post = (path, body) => store.fetch(new Request("https://do" + path, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body)
  }));
  let fail = await post("/firebase-outbox/fail", { id, version: 1, error: "RESOURCE_EXHAUSTED", permanent: false });
  assert.equal((await fail.json()).recorded, true);
  let queue = await store.fetch(new Request("https://do/firebase-outbox?limit=10"));
  assert.equal((await queue.json()).items.length, 0);

  fail = await post("/firebase-outbox/fail", { id, version: 1, error: "invalid data", permanent: true });
  assert.equal((await fail.json()).recorded, true);
  const retry = await post("/firebase-outbox/retry", { id });
  assert.equal((await retry.json()).retried, 1);
  queue = await store.fetch(new Request("https://do/firebase-outbox?limit=10"));
  assert.equal((await queue.json()).items.length, 1);
});

test("Firebase outbox rebuild queues existing Published records without D1", async () => {
  const { store, values } = makeStore();
  const id = "q_" + "b".repeat(64);
  values.set("record:" + id, {
    id, payload: { question: "আগের Published", answer: "C" },
    status: "published", version: 7, updatedAt: "2026-12-28T00:00:00.000Z",
    updatedBy: "legacy-import", deleted: false
  });
  const rebuilt = await store.fetch(new Request("https://do/firebase-outbox/rebuild", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ limit: 250 })
  }));
  const result = await rebuilt.json();
  assert.equal(result.success, true);
  assert.equal(result.queued, 1);
  const queue = await store.fetch(new Request("https://do/firebase-outbox?limit=10"));
  const item = (await queue.json()).items[0];
  assert.equal(item.id, id);
  assert.equal(item.version, 7);
  assert.equal(item.payload.answer, "C");
});

test("read-only status index paginates IDs and versions without returning payloads", async () => {
  const { store } = makeStore();
  const ids = ["q_" + "1".repeat(64), "q_" + "2".repeat(64), "q_" + "3".repeat(64)];
  for (let i = 0; i < ids.length; i++) {
    const response = await store.fetch(new Request("https://do/record", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: ids[i], mutationId: "index-" + i, payload: {secret: "not-exported"}, status: i === 2 ? "published" : "draft" })
    }));
    assert.equal(response.status, 200);
  }
  const first = await (await store.fetch(new Request("https://do/status-index?limit=2"))).json();
  assert.equal(first.items.length, 2);
  assert.equal(first.hasMore, true);
  assert.equal(first.nextCursor, ids[1]);
  assert.equal("payload" in first.items[0], false);
  const second = await (await store.fetch(new Request("https://do/status-index?limit=2&after=" + ids[1]))).json();
  assert.equal(second.items.length, 1);
  assert.equal(second.hasMore, false);
  assert.equal(second.items[0].id, ids[2]);
  assert.equal(second.items[0].status, "published");
});
