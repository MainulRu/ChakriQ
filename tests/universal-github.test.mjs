import test from "node:test";
import assert from "node:assert/strict";
import { applyUniversalGitHubStatus, canonicalBcsQuestionId } from "../services/api/src/universal-github.ts";

const item = (id, status, updatedAt, version = 1, refs = [{ examSlug: "10th_bcs", questionNumber: "5" }]) => ({
  id, question_status: status, source_updated_at: updatedAt, version, source_refs_json: JSON.stringify(refs)
});

test("publishing updates canonical question status", () => {
  const dataset = { questions: [{ exam_slug: "10th_bcs", question_number: 5, question: "Q" }] };
  const result = applyUniversalGitHubStatus(dataset, [item("q_a", "published", "2026-12-27T00:00:00.000Z")]);
  assert.equal(dataset.questions[0].status, "published");
  assert.equal(result.appliedIds.has("q_a"), true);
  assert.equal(result.conflictIds.size, 0);
});

test("deleting removes the canonical question instead of leaving a deleted row", () => {
  const dataset = { metadata: { total_questions: 2 }, exams: [{ slug: "10th_bcs", actual_questions: 2 }], questions: [{ exam_slug: "10th_bcs", question_number: 5, question: "Q" }, { exam_slug: "10th_bcs", question_number: 6, question: "Keep" }] };
  const result = applyUniversalGitHubStatus(dataset, [item("q_b", "deleted", "2026-12-27T00:00:00.000Z")]);
  assert.deepEqual(dataset.questions.map(q => q.question), ["Keep"]);
  assert.equal(result.appliedIds.has("q_b"), true);
  assert.equal(dataset.metadata.total_questions, 1);
  assert.equal(dataset.exams[0].actual_questions, 1);
});

test("retries for an already-removed question are idempotent", () => {
  const dataset = { questions: [{ exam_slug: "10th_bcs", question_number: 6, question: "Keep" }] };
  const result = applyUniversalGitHubStatus(dataset, [item("q_c", "deleted", "2026-12-27T00:00:00.000Z")]);
  assert.equal(result.appliedIds.has("q_c"), true);
  assert.equal(result.conflictIds.size, 0);
  assert.equal(result.changed, false);
});

test("latest source version wins when edited IDs share a reference", () => {
  const dataset = { questions: [{ exam_slug: "10th_bcs", question_number: 5, question: "Q" }] };
  const result = applyUniversalGitHubStatus(dataset, [
    item("q_old", "deleted", "2026-12-27T00:00:00.000Z", 2),
    item("q_new", "published", "2026-12-27T00:00:01.000Z", 1)
  ]);
  assert.equal(dataset.questions.length, 1);
  assert.equal(dataset.questions[0].status, "published");
  assert.equal(result.appliedIds.has("q_old"), true);
  assert.equal(result.appliedIds.has("q_new"), true);
});

test("unmatched non-delete source references are conflicts", () => {
  const dataset = { questions: [] };
  const result = applyUniversalGitHubStatus(dataset, [item("q_missing", "published", "2026-12-27T00:00:00.000Z")]);
  assert.equal(result.conflictIds.has("q_missing"), true);
});

test("duplicate GitHub delivery is idempotent and preserves canonical counts", () => {
  const dataset = {
    metadata: { total_questions: 1 },
    exams: [{ slug: "10th_bcs", actual_questions: 1 }],
    questions: [{ exam_slug: "10th_bcs", question_number: 5, question: "Q", status: "draft" }]
  };
  const delivery = [item("q_repeat", "published", "2026-12-27T00:00:00.000Z", 3)];
  const first = applyUniversalGitHubStatus(dataset, delivery);
  const snapshot = JSON.stringify(dataset);
  const second = applyUniversalGitHubStatus(dataset, delivery);
  assert.equal(first.appliedIds.has("q_repeat"), true);
  assert.equal(second.appliedIds.has("q_repeat"), true);
  assert.equal(second.changed, false);
  assert.equal(JSON.stringify(dataset), snapshot);
  assert.equal(dataset.metadata.total_questions, 1);
  assert.equal(dataset.exams[0].actual_questions, 1);
});

test("same timestamp deliveries use the highest version deterministically", () => {
  const dataset = { questions: [{ exam_slug: "10th_bcs", question_number: 5, question: "Q" }] };
  const result = applyUniversalGitHubStatus(dataset, [
    item("q_version_2", "published", "2026-12-27T00:00:00.000Z", 2),
    item("q_version_3", "review", "2026-12-27T00:00:00.000Z", 3)
  ]);
  assert.equal(dataset.questions[0].status, "review");
  assert.equal(result.appliedIds.has("q_version_2"), true);
  assert.equal(result.appliedIds.has("q_version_3"), true);
});

test("GitHub fallback derives the same stable canonical ID from source question content", async () => {
  const row = {
    question: "  বাংলাদেশের   রাজধানী কী? ",
    option_a: "ঢাকা", option_b: "চট্টগ্রাম", option_c: "খুলনা", option_d: "রাজশাহী",
    question_image_paths: []
  };
  const reordered = {
    ...row,
    question: "বাংলাদেশের রাজধানী কী?",
    option_a: "রাজশাহী", option_b: "খুলনা", option_c: "চট্টগ্রাম", option_d: "ঢাকা"
  };
  assert.equal(await canonicalBcsQuestionId(row), await canonicalBcsQuestionId(reordered));
  assert.match(await canonicalBcsQuestionId(row), /^q_[a-f0-9]{64}$/);
});

test("GitHub fallback rejects rows without a question or required options", async () => {
  await assert.rejects(() => canonicalBcsQuestionId({ question: "", option_a: "", option_b: "", option_c: "", option_d: "" }), /INVALID_CANONICAL_BCS_QUESTION/);
});

test("universal snapshot publication updates wrapper and canonical payload status", () => {
  const id = "q_" + "d".repeat(64);
  const dataset = { schemaVersion: 1, uniqueQuestions: 1, questions: [{
    id, status: "draft", deleted: false,
    payload: { id, status: "draft", question: "Q", sourceRefs: [{ examSlug: "10th_bcs", sourceId: "5" }] }
  }] };
  const result = applyUniversalGitHubStatus(dataset, [item("q_publish", "published", "2026-12-28T00:00:00.000Z", 1, [{ examSlug: "10th_bcs", questionNumber: "5" }])]);
  assert.equal(dataset.questions[0].status, "published");
  assert.equal(dataset.questions[0].payload.status, "published");
  assert.equal(result.appliedIds.has("q_publish"), true);
  assert.equal(result.conflictIds.size, 0);
});

test("universal snapshot deletion removes only the matching canonical record", () => {
  const id = "q_" + "e".repeat(64);
  const keepId = "q_" + "f".repeat(64);
  const dataset = { schemaVersion: 1, uniqueQuestions: 2, questions: [
    { id, status: "published", payload: { id, status: "published", sourceRefs: [{ examSlug: "10th_bcs", sourceId: "5" }] } },
    { id: keepId, status: "draft", payload: { id: keepId, status: "draft", sourceRefs: [{ examSlug: "11th_bcs", sourceId: "7" }] } }
  ] };
  const result = applyUniversalGitHubStatus(dataset, [item("q_delete", "deleted", "2026-12-28T00:00:00.000Z", 1, [{ examSlug: "10th_bcs", questionNumber: "5" }])]);
  assert.deepEqual(dataset.questions.map(row => row.id), [keepId]);
  assert.equal(dataset.uniqueQuestions, 1);
  assert.equal(result.appliedIds.has("q_delete"), true);
});
