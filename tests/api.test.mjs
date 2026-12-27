import test from "node:test";
import assert from "node:assert/strict";
import worker, { bearerToken, canApplyProgressRecoveryConflict, mapUniversalQuestionForStudent } from "../services/api/src/index.ts";

test("Bearer authorization parser accepts standard headers", () => {
  assert.equal(bearerToken("Bearer abc.def.ghi"), "abc.def.ghi");
  assert.equal(bearerToken("bearer   token-value"), "token-value");
  assert.equal(bearerToken("Basic abc"), null);
  assert.equal(bearerToken(""), null);
});

test("health endpoint reports the ChakriQ service", async () => {
  const response = await worker.fetch(
    new Request("https://api.chakriq.example/health"),
    { APP_ENV: "test" }
  );
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    success: true,
    service: "chakriq-auth-otp",
    environment: "test",
    status: "running",
    passwordReset: "email-otp"
  });
});

test("unknown routes return a JSON 404", async () => {
  const response = await worker.fetch(
    new Request("https://api.chakriq.example/not-found"),
    { APP_ENV: "test" }
  );
  assert.equal(response.status, 404);
  assert.deepEqual(await response.json(), {
    success: false,
    error: "NOT_FOUND"
  });
});

test("CORS allows only the production web and Android WebView origins", async () => {
  for (const origin of [
    "https://mainulru.github.io",
    "https://appassets.androidplatform.net"
  ]) {
    const response = await worker.fetch(new Request(
      "https://api.chakriq.example/questions/check-answer",
      { method: "OPTIONS", headers: { Origin: origin } }
    ), { APP_ENV: "test" });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("access-control-allow-origin"), origin);
  }
  const denied = await worker.fetch(new Request(
    "https://api.chakriq.example/questions/check-answer",
    { method: "OPTIONS", headers: { Origin: "https://untrusted.example" } }
  ), { APP_ENV: "test" });
  assert.equal(denied.status, 403);
});


test("Universal BCS questions map to the existing student MCQ response without exposing answers", () => {
  const row = mapUniversalQuestionForStudent("q_" + "a".repeat(64), {
    question: "বাংলাদেশের রাজধানী কোনটি?",
    options: { A: "ঢাকা", B: "চট্টগ্রাম", C: "খুলনা", D: "রাজশাহী" },
    answer: "A",
    subjectId: "gk",
    explanation: "ঢাকা বাংলাদেশের রাজধানী।",
    questionImages: ["images/10_bcs/q1.png"],
    explanationImages: ["images/10_bcs/e1.png"],
    sourceMetadata: { sourceSubjectBn: "বাংলাদেশ বিষয়াবলি", sourceQuestionNumber: 12 },
    examHistory: [
      { examSlug: "10th_bcs", questionNumber: 12, exam: { slug: "10th_bcs", title: "10th BCS", date: "1989-01-01", set_code: "সুরমা" } },
      { examSlug: "12th_bcs", questionNumber: 18, exam: { slug: "12th_bcs", title: "12th BCS", date: "1991-11-01", set_code: "পদ্মা" } }
    ]
  });

  assert.equal(row.id, "q_" + "a".repeat(64));
  assert.equal(row.subjectId, "gk");
  assert.equal(row.subjectName, "বাংলাদেশ বিষয়াবলি");
  assert.equal(row.chapter, "বাংলাদেশ বিষয়াবলি");
  assert.equal(row.examCategory, "bcs");
  assert.equal(row.exam.name, "12th BCS");
  assert.equal(row.examAppearances.length, 2);
  assert.equal(row.questionNumber, "18");
  assert.deepEqual(row.questionImages, ["images/10_bcs/q1.png"]);
  assert.deepEqual(row.explanationImages, ["images/10_bcs/e1.png"]);
  assert.equal(Object.hasOwn(row, "answer"), false);
  assert.equal(JSON.stringify(row).includes('"answer":"A"'), false);
});

test("Universal legacy questions derive a usable chapter from their canonical subject ID", () => {
  const row = mapUniversalQuestionForStudent("q_" + "c".repeat(64), {
    question: "শুদ্ধ বানান কোনটি?",
    options: { A: "ক", B: "খ", C: "গ", D: "ঘ" },
    answer: "B",
    subjectId: "bn"
  });
  assert.equal(row.subjectName, "বাংলা");
  assert.equal(row.chapter, "বাংলা");
});

test("Universal image-only BCS questions retain their image data for student display", () => {
  const row = mapUniversalQuestionForStudent("q_" + "b".repeat(64), {
    question: "",
    options: { A: "ক", B: "খ", C: "গ", D: "ঘ" },
    answer: "C",
    subjectId: "bn",
    sourceMetadata: { sourceSubjectBn: "বাংলা ভাষা ও সাহিত্য" },
    questionImages: ["images/34_bcs/q100.png"]
  });
  assert.equal(row.question, "");
  assert.equal(row.chapter, "বাংলা ভাষা ও সাহিত্য");
  assert.equal(row.questionImages.length, 1);
});

test("Recovery apply is limited to verified conflict reasons and explicit keep decisions", () => {
  assert.equal(canApplyProgressRecoveryConflict("existing_firebase_record_differs", "keep_firebase"), true);
  assert.equal(canApplyProgressRecoveryConflict("existing_firebase_record_differs", "keep_d1"), true);
  assert.equal(canApplyProgressRecoveryConflict("firebase_create_precondition_conflict", "keep_d1"), true);
  assert.equal(canApplyProgressRecoveryConflict("firebase_create_precondition_conflict", "needs_investigation"), false);
  assert.equal(canApplyProgressRecoveryConflict("unknown_reason", "keep_d1"), false);
  assert.equal(canApplyProgressRecoveryConflict("already_present", "keep_firebase"), false);
  assert.equal(canApplyProgressRecoveryConflict("", "keep_d1"), false);
});


test("Progress recovery audit history requires an authenticated admin session", async () => {
  for (const action of ["history", "apply_resolution"]) {
    const response = await worker.fetch(new Request(
      "https://api.chakriq.example/admin/dashboard/progress-recovery/conflicts",
      { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ action, id: "test-conflict", confirm: true }) }
    ), { APP_ENV: "test" });
    assert.equal(response.status, 401);
    assert.equal((await response.json()).success, false);
  }
});
