import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import worker, { bearerToken, classifyProgressRecoveryWriteFailure, sameProgressRecoverySnapshot, canApplyProgressRecoveryConflict, mapUniversalQuestionForStudent, filterPublishedExamAppearances, mergePublishedDuplicateExamHistory, expandPublishedExamOccurrences, groupCommonPublishedQuestions, rateLimitBuckets, isFirestoreAvailabilityError } from "../services/api/src/index.ts";

test("question-list reads use a dedicated rate limit instead of the shared 60-request bucket", () => {
  assert.deepEqual(rateLimitBuckets("questionlist"), [{ s: "questionlist", n: 180 }]);
  assert.deepEqual(rateLimitBuckets("content"), [{ s: "all", n: 60 }, { s: "content", n: 60 }]);
});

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

test("Published canonical MCQs expose only exam appearances explicitly published", () => {
  const row = {
    examAppearances: [
      { name: "31st BCS", year: "2011", stage: "প্রিলিমিনারি", set: "সুরমা", categoryId: "bcs", questionNumber: "51" },
      { name: "30th BCS", year: "2010", stage: "প্রিলিমিনারি", set: "সুরমা", categoryId: "bcs", questionNumber: "55" },
      { name: "12th BCS", year: "1991", stage: "প্রিলিমিনারি", set: "সুরমা", categoryId: "bcs", questionNumber: "62" }
    ]
  };
  filterPublishedExamAppearances(row, [{
    name: "12th BCS", year: "1991", stage: "প্রিলিমিনারি", set: "সুরমা", categoryId: "bcs"
  }], { sourceExamTitle: "31st BCS" });
  assert.deepEqual(row.examAppearances.map(item => item.name), ["12th BCS"]);
  assert.equal(row.exam.name, "12th BCS");
  assert.equal(row.questionNumber, "62");
});

test("Published exam history removes duplicate occurrences of the same exam", () => {
  const row = { examAppearances: [
    { name: "12th BCS", year: "1991", stage: "প্রিলিমিনারি", categoryId: "bcs", questionNumber: "1" },
    { name: "12th BCS", year: "1991", stage: "প্রিলিমিনারি", categoryId: "bcs", questionNumber: "15" },
    { name: "10th BCS", year: "1989", stage: "প্রিলিমিনারি", categoryId: "bcs", questionNumber: "7" }
  ] };
  filterPublishedExamAppearances(row, [
    { name: "12th BCS", year: "1991", stage: "প্রিলিমিনারি", categoryId: "bcs", questionNumber: "1" },
    { name: "12th BCS", year: "1991", stage: "প্রিলিমিনারি", categoryId: "bcs", questionNumber: "15" },
    { name: "10th BCS", year: "1989", stage: "প্রিলিমinary", categoryId: "bcs", questionNumber: "7" }
  ]);
  assert.equal(row.publishedExamAppearances.length, 2);
  assert.equal(row.examAppearances.length, 2);
  assert.deepEqual(row.publishedExamAppearances.map(item => item.name), ["12th BCS", "10th BCS"]);
  assert.deepEqual(row.examAppearances.map(item => item.name), ["12th BCS", "10th BCS"]);
});

test("Published canonical MCQs can be explicitly published in multiple exams", () => {
  const row = {
    examAppearances: [
      { name: "31st BCS", year: "2011", stage: "প্রিলিমিনারি", set: "সুরমা", categoryId: "bcs" },
      { name: "12th BCS", year: "1991", stage: "প্রিলিমিনারি", set: "সুরমা", categoryId: "bcs" }
    ]
  };
  filterPublishedExamAppearances(row, [
    { name: "12th BCS", year: "1991", stage: "প্রিলিমিনারি", set: "সুরমা", categoryId: "bcs" },
    { name: "31st BCS", year: "2011", stage: "প্রিলিমিনারি", set: "সুরমা", categoryId: "bcs" }
  ]);
  assert.deepEqual(row.examAppearances.map(item => item.name), ["12th BCS", "31st BCS"]);
});

test("Published exam-bank rows preserve every exam occurrence while retaining full question history", () => {
  const rows = [
    {
      id: "q_shared",
      subjectId: "bn",
      question: "ক্রিয়া পদের মূল অংশকে বলা হয়?",
      options: { A: "বিভক্তি", B: "ধাতু", C: "প্রত্যয়", D: "কৃৎ" },
      answer: undefined,
      examAppearances: [
        { name: "12th BCS", year: "1991", categoryId: "bcs", questionNumber: "15" },
        { name: "10th BCS", year: "1989", categoryId: "bcs", questionNumber: "15" }
      ],
      publishedExamAppearances: [
        { name: "10th BCS", year: "1989", categoryId: "bcs", questionNumber: "15" },
        { name: "12th BCS", year: "1991", categoryId: "bcs", questionNumber: "15" }
      ],
      publishedExam: { name: "10th BCS", year: "1989", categoryId: "bcs", questionNumber: "15" }
    }
  ];
  const result = expandPublishedExamOccurrences(rows);
  assert.equal(result.length, 2);
  assert.deepEqual(result.map(item => item.publishedExam.name), ["10th BCS", "12th BCS"]);
  assert.deepEqual(result[0].examAppearances.map(item => item.name), ["12th BCS", "10th BCS"]);
  assert.deepEqual(result[1].examAppearances.map(item => item.name), ["12th BCS", "10th BCS"]);
  assert.equal(result[0].questionNumber, "15");
  assert.equal(result[1].questionNumber, "15");
  assert.deepEqual(result[0].options, rows[0].options);
  assert.deepEqual(result[1].options, rows[0].options);
});

test("Separate published duplicate MCQ records remain present in their own exam banks", () => {
  const rows = [
    { id: "q10", subjectId: "bn", question: "ক্রিয়া পদের মূল অংশকে বলা হয়-", options: { A: "বিভক্তি", B: "ধাতু", C: "প্রত্যয়", D: "কৃৎ" }, examAppearances: [{ name: "10th BCS" }], publishedExamAppearances: [{ name: "10th BCS", questionNumber: "7" }] },
    { id: "q12", subjectId: "bn", question: "ক্রিয়া পদের মূল অংশকে বলা হয়?", options: { A: "বিভক্তি", B: "ধাতু", C: "প্রত্যয়", D: "কৃৎ" }, examAppearances: [{ name: "12th BCS" }], publishedExamAppearances: [{ name: "12th BCS", questionNumber: "1" }] }
  ];
  const result = expandPublishedExamOccurrences(rows);
  assert.equal(result.length, 2);
  assert.deepEqual(result.map(item => item.publishedExam.name), ["10th BCS", "12th BCS"]);
  assert.deepEqual(result.map(item => item.questionNumber), ["7", "1"]);
});

test("Shared instructions with different choices remain separate MCQs", () => {
  const rows = [
    { id: "q21", subjectId: "en", question: "Choose the correct sentence.", examAppearances: [{ name: "10th BCS" }] },
    { id: "q22", subjectId: "en", question: "Choose the correct sentence.", examAppearances: [{ name: "10th BCS" }] },
    { id: "q23", subjectId: "en", question: "Choose the correct sentence.", examAppearances: [{ name: "10th BCS" }] },
    { id: "q12", subjectId: "en", question: "Choose the correct sentence!", examAppearances: [{ name: "12th BCS" }] }
  ];
  const payloads = new Map([
    ["q21", { options: { A: "a", B: "b", C: "c", D: "d" } }],
    ["q22", { options: { A: "e", B: "f", C: "g", D: "h" } }],
    ["q23", { options: { A: "i", B: "j", C: "k", D: "l" } }],
    ["q12", { options: { A: "d", B: "c", C: "b", D: "a" } }]
  ]);
  const result = mergePublishedDuplicateExamHistory(rows, payloads);
  assert.equal(result.length, 3);
  assert.deepEqual(result[0].examAppearances.map(item => item.name), ["12th BCS", "10th BCS"]);
});

test("Merged published MCQ history deduplicates the same exam despite different appearance IDs", () => {
  const rows = [
    { id: "q10", subjectId: "en", question: "Choose the correct sentence.", examAppearances: [{ appearanceId: "legacy-12-a", categoryId: "bcs", name: "12th BCS", year: "1991", stage: "প্রিলিমিনারি", set: "সুরমা", questionNumber: "18" }] },
    { id: "q12", subjectId: "en", question: "Choose the correct sentence!", examAppearances: [{ appearanceId: "new-12-b", categoryId: "bcs", name: "12th BCS", year: "1991", stage: "প্রিলিমিনারি", set: "যমুনা", questionNumber: "22" }] },
    { id: "q10b", subjectId: "en", question: "Choose the correct sentence?", examAppearances: [{ appearanceId: "10th-bcs", categoryId: "bcs", name: "10th BCS", year: "1989", stage: "প্রিলিমিনারি", set: "সুরমা", questionNumber: "41" }] }
  ];
  const payloads = new Map([
    ["q10", { options: { A: "a", B: "b", C: "c", D: "d" }, answer: "B" }],
    ["q12", { options: { A: "a", B: "b", C: "c", D: "d" }, answer: "B" }],
    ["q10b", { options: { A: "a", B: "b", C: "c", D: "d" }, answer: "B" }]
  ]);
  const result = mergePublishedDuplicateExamHistory(rows, payloads);
  assert.equal(result.length, 1);
  assert.deepEqual(result[0].examAppearances.map(item => item.name), ["12th BCS", "10th BCS"]);
});

test("Published duplicate MCQs differing only by question punctuation share exam history", () => {
  const rows = [
    { id: "q10", subjectId: "bn", question: "ক্রিয়া পদের মূল অংশকে বলা হয়-", exam: { name: "10th BCS" }, examAppearances: [{ appearanceId: "10th_bcs:7", name: "10th BCS", date: "1989-01-01", questionNumber: "7" }] },
    { id: "q12", subjectId: "bn", question: "ক্রিয়া পদের মূল অংশকে বলা হয়?", exam: { name: "12nd BCS" }, examAppearances: [{ appearanceId: "12nd_bcs:1", name: "12nd BCS", date: "1991-01-01", questionNumber: "1" }] }
  ];
  const payloads = new Map([
    ["q10", { options: { A: "বিভক্তি", B: "ধাতু", C: "প্রত্যয়", D: "কৃৎ" }, answer: "B" }],
    ["q12", { options: { A: "বিভক্তি", B: "ধাতু", C: "প্রত্যয়", D: "কৃৎ" }, answer: "B" }]
  ]);
  const result = mergePublishedDuplicateExamHistory(rows, payloads);
  assert.equal(result.length, 1);
  assert.deepEqual(result[0].examAppearances.map(item => item.name), ["12nd BCS", "10th BCS"]);
});

test("Published MCQs with the same stem but different options remain separate", () => {
  const rows = [
    { id: "q10", subjectId: "en", question: "Choose the correct sentence.", examAppearances: [{ appearanceId: "10th", name: "10th BCS" }] },
    { id: "q12", subjectId: "en", question: "Choose the correct sentence.", examAppearances: [{ appearanceId: "12th", name: "12th BCS" }] }
  ];
  const payloads = new Map([
    ["q10", { options: { A: "I asked Javed had he passed", B: "I asked Javed if he had passed", C: "I asked Javed if you had passed", D: "I asked Javed that had he passed" }, answer: "B" }],
    ["q12", { options: { A: "A few of the three boys got a prize", B: "Each of the three boys got a prize", C: "Every of the three boys got a prize", D: "All of the three boys got a prize" }, answer: "C" }]
  ]);
  const result = mergePublishedDuplicateExamHistory(rows, payloads);
  assert.equal(result.length, 2);
});

test("Common-question matching stays within the same subject", () => {
  const rows = [
    { id: "q10", subjectId: "en", question: "Who wrote this book?", examAppearances: [{ name: "10th BCS" }] },
    { id: "q12", subjectId: "gk", question: "Who wrote this book?", examAppearances: [{ name: "12th BCS" }] }
  ];
  const result = mergePublishedDuplicateExamHistory(rows, new Map());
  assert.equal(result.length, 2);
});

test("Common Questions group same subject and question by correct answer text while preserving original option sets", () => {
  const rows = [
    { id: "q10", subjectId: "en", question: "Who is the author of 'A Farewell to Arms'?", options: { A: "H. G. Wells", B: "George Orwell", C: "Thomas Hardy", D: "Ernest Hemingway" }, examAppearances: [{ name: "10th BCS", year: "1989", questionNumber: "29", categoryId: "bcs" }] },
    { id: "q12", subjectId: "en", question: "Who is the author of ‘A Farewell to Arms’?", options: { A: "T. S. Eliot", B: "John Milton", C: "Plato", D: "Ernest Hemingway" }, examAppearances: [{ name: "12th BCS", year: "1991", questionNumber: "31", categoryId: "bcs" }] },
    { id: "qother", subjectId: "en", question: "Who is the author of 'A Farewell to Arms'?", options: { A: "Ernest Hemingway", B: "John Milton", C: "Plato", D: "T. S. Eliot" }, examAppearances: [{ name: "13th BCS", year: "1992", categoryId: "bcs" }] }
  ];
  const payloads = new Map([
    ["q10", { answer: "D", options: rows[0].options }],
    ["q12", { answer: "D", options: rows[1].options }],
    ["qother", { answer: "D", options: rows[2].options }]
  ]);
  const result = groupCommonPublishedQuestions(rows, payloads);
  assert.equal(result.length, 1);
  const common = result.find(item => item.examAppearances.length === 2);
  assert.ok(common);
  assert.equal(common.id, "q10");
  assert.deepEqual(common.examAppearances.map(item => item.name), ["12th BCS", "10th BCS"]);
  assert.equal(common.options.D, "Ernest Hemingway");
  assert.equal(rows[1].options.A, "T. S. Eliot");
  assert.equal(rows[1].options.D, "Ernest Hemingway");
});

test("Common Questions compare correct-answer text rather than the answer-key letter", () => {
  const rows = [
    { id: "qa", subjectId: "en", question: "Who wrote this novel?", options: { A: "Ernest Hemingway", B: "John Milton", C: "Plato", D: "T. S. Eliot" }, examAppearances: [{ name: "10th BCS" }] },
    { id: "qb", subjectId: "en", question: "Who wrote this novel?", options: { A: "T. S. Eliot", B: "Plato", C: "Ernest Hemingway", D: "John Milton" }, examAppearances: [{ name: "12th BCS" }] }
  ];
  const payloads = new Map([
    ["qa", { answer: "A", options: rows[0].options }],
    ["qb", { answer: "C", options: rows[1].options }]
  ]);
  const result = groupCommonPublishedQuestions(rows, payloads);
  assert.equal(result.length, 1);
  assert.deepEqual(result[0].examAppearances.map(item => item.name), ["12th BCS", "10th BCS"]);
  assert.deepEqual(rows[0].options, { A: "Ernest Hemingway", B: "John Milton", C: "Plato", D: "T. S. Eliot" });
  assert.deepEqual(rows[1].options, { A: "T. S. Eliot", B: "Plato", C: "Ernest Hemingway", D: "John Milton" });
});

test("Common Questions do not group different subjects or different correct answers", () => {
  const rows = [
    { id: "q1", subjectId: "bn", question: "একই প্রশ্ন?", examAppearances: [{ name: "10th BCS" }] },
    { id: "q2", subjectId: "bn", question: "একই প্রশ্ন?", examAppearances: [{ name: "12th BCS" }] },
    { id: "q3", subjectId: "en", question: "একই প্রশ্ন?", examAppearances: [{ name: "13th BCS" }] }
  ];
  const payloads = new Map([
    ["q1", { answer: "A", options: { A: "উত্তর এক", B: "খ", C: "গ", D: "ঘ" } }],
    ["q2", { answer: "A", options: { A: "উত্তর দুই", B: "খ", C: "গ", D: "ঘ" } }],
    ["q3", { answer: "A", options: { A: "উত্তর এক", B: "খ", C: "গ", D: "ঘ" } }]
  ]);
  assert.equal(groupCommonPublishedQuestions(rows, payloads).length, 0);
});

test("Published MCQs with reordered options merge when the same option text is correct", () => {
  const rows = [
    { id: "q10", subjectId: "gk", question: "বাংলাদেশের রাজধানী কোনটি?", examAppearances: [{ appearanceId: "10th", name: "10th BCS" }] },
    { id: "q12", subjectId: "gk", question: "বাংলাদেশের রাজধানী কোনটি?", examAppearances: [{ appearanceId: "12th", name: "12th BCS" }] }
  ];
  const payloads = new Map([
    ["q10", { options: { A: "ঢাকা", B: "চট্টগ্রাম", C: "খুলনা", D: "রাজশাহী" }, answer: "A" }],
    ["q12", { options: { A: "চট্টগ্রাম", B: "রাজশাহী", C: "ঢাকা", D: "খুলনা" }, answer: "C" }]
  ]);
  const result = mergePublishedDuplicateExamHistory(rows, payloads);
  assert.equal(result.length, 1);
  assert.deepEqual(result[0].examAppearances.map(item => item.name), ["12th BCS", "10th BCS"]);
});

test("Published MCQs with the same options merge even if the stored answer keys differ", () => {
  const rows = [
    { id: "q10", subjectId: "gk", question: "বাংলাদেশের রাজধানী কোনটি?", examAppearances: [{ appearanceId: "10th", name: "10th BCS" }] },
    { id: "q12", subjectId: "gk", question: "বাংলাদেশের রাজধানী কোনটি?", examAppearances: [{ appearanceId: "12th", name: "12th BCS" }] }
  ];
  const payloads = new Map([
    ["q10", { options: { A: "ঢাকা", B: "চট্টগ্রাম", C: "খুলনা", D: "রাজশাহী" }, answer: "A" }],
    ["q12", { options: { A: "চট্টগ্রাম", B: "রাজশাহী", C: "ঢাকা", D: "খুলনা" }, answer: "A" }]
  ]);
  const result = mergePublishedDuplicateExamHistory(rows, payloads);
  assert.equal(result.length, 1);
  assert.deepEqual(result[0].examAppearances.map(item => item.name), ["12th BCS", "10th BCS"]);
});

test("Published MCQs with different question text remain separate even when options and answer match", () => {
  const rows = [
    { id: "q10", subjectId: "bn", question: "ক্রিয়া পদের মূল অংশ কী নামে পরিচিত?", examAppearances: [{ appearanceId: "10th", name: "10th BCS" }] },
    { id: "q12", subjectId: "bn", question: "ক্রিয়া পদের মূল অংশকে কী বলা হয়?", examAppearances: [{ appearanceId: "12th", name: "12th BCS" }] }
  ];
  const payloads = new Map([
    ["q10", { options: { A: "বিভক্তি", B: "ধাতু", C: "প্রত্যয়", D: "কৃৎ" }, answer: "B" }],
    ["q12", { options: { A: "বিভক্তি", B: "ধাতু", C: "প্রত্যয়", D: "কৃৎ" }, answer: "B" }]
  ]);
  const result = mergePublishedDuplicateExamHistory(rows, payloads);
  assert.equal(result.length, 2);
});

test("Published MCQs without publication metadata do not expose ambiguous exam history", () => {
  const row = {
    examAppearances: [
      { name: "12th BCS", year: "1991", stage: "প্রিলিমিনারি", set: "সুরমা", categoryId: "bcs", questionNumber: "62" },
      { name: "30th BCS", year: "2010", stage: "প্রিলিমিনারি", set: "সুরমা", categoryId: "bcs", questionNumber: "55" }
    ],
    examCategory: "bcs"
  };
  filterPublishedExamAppearances(row, null, { sourceExamTitle: "12th BCS" });
  assert.deepEqual(row.examAppearances, []);
  assert.equal(row.exam, null);
});

test("Legacy published MCQs without exam metadata retain a single unambiguous appearance", () => {
  const row = {
    examAppearances: [
      { name: "10th BCS", year: "1989", stage: "প্রিলিমিনারি", set: "সুরমা", categoryId: "bcs", questionNumber: "33" }
    ],
    examCategory: "bcs"
  };
  filterPublishedExamAppearances(row, null);
  assert.deepEqual(row.examAppearances.map(item => item.name), ["10th BCS"]);
  assert.equal(row.exam.name, "10th BCS");
  assert.equal(row.questionNumber, "33");
});

test("Latest exam cards use the exam-specific Published occurrence supplied by the API", () => {
  const web = readFileSync(new URL("../student/web/js/app.js", import.meta.url), "utf8");
  assert.match(web, /const examCards=publishedExam\?\[publishedExam\]:\[\];/);
  assert.match(web, /examCards\.forEach\(e=>/);
});

test("Universal question mapping preserves non-BCS institution and exam metadata", () => {
  const row = mapUniversalQuestionForStudent("q_" + "9".repeat(64), {
    question: "বাংলাদেশ ব্যাংকের প্রধান কার্যালয় কোথায়?",
    options: { A: "ঢাকা", B: "চট্টগ্রাম", C: "খুলনা", D: "রাজশাহী" },
    answer: "A",
    subjectId: "gk",
    subjectBn: "সাধারণ জ্ঞান",
    chapterName: "বাংলাদেশ বিষয়াবলি",
    topicIds: ["bangladesh-affairs"],
    topicName: "বাংলাদেশ",
    institutionId: "bangladesh-bank",
    institutionName: "বাংলাদেশ ব্যাংক",
    examHistory: [{
      institutionId: "bangladesh-bank",
      institutionName: "বাংলাদেশ ব্যাংক",
      examId: "assistant-director-2025",
      examName: "সহকারী পরিচালক নিয়োগ পরীক্ষা",
      categoryId: "bank",
      questionNumber: "42",
      year: 2025,
      stage: "লিখিত",
      setCode: "A",
      examDate: "2025-04-12"
    }]
  });
  assert.equal(row.subjectName, "সাধারণ জ্ঞান");
  assert.equal(row.chapter, "বাংলাদেশ বিষয়াবলি");
  assert.equal(row.topicId, "bangladesh-affairs");
  assert.equal(row.examCategory, "bank");
  assert.equal(row.exam.institutionName, "বাংলাদেশ ব্যাংক");
  assert.equal(row.exam.name, "সহকারী পরিচালক নিয়োগ পরীক্ষা");
  assert.equal(row.exam.stage, "লিখিত");
  assert.equal(row.questionNumber, "42");
  assert.equal(Object.hasOwn(row, "answer"), false);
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


test("Recovery conflict history rejects missing credentials with an isolated D1 rate-limit fixture", async () => {
  const rateBuckets = [];
  const schemaStatements = [];
  const columns = {
    mcq_practice_attempts: ["topic_id", "subtopic_id"],
    student_progress_recovery_conflicts: ["reviewed_at", "reviewed_by", "resolution", "resolved_at", "resolved_by", "resolution_note"],
    student_bookmarks: ["is_saved"]
  };
  const db = {
    prepare(sql) {
      let args = [];
      return {
        bind(...values) { args = values; return this; },
        async run() {
          assert.match(sql, /^CREATE (TABLE|INDEX) IF NOT EXISTS /);
          schemaStatements.push(sql);
          return { success: true };
        },
        async all() {
          const match = /^PRAGMA table_info\((\w+)\)$/.exec(sql);
          assert.ok(match, "Unexpected query: " + sql);
          return { results: (columns[match[1]] || []).map(name => ({ name })) };
        },
        async first() {
          assert.match(sql, /^INSERT INTO password_reset_rate_limits/);
          assert.equal(args.length, 2);
          rateBuckets.push(args);
          return { request_count: 1 };
        }
      };
    }
  };
  for (const action of ["history", "apply_resolution"]) {
    const response = await worker.fetch(new Request(
      "https://api.chakriq.example/admin/dashboard/progress-recovery/conflicts",
      { method: "POST", headers: { "Content-Type": "application/json", "CF-Connecting-IP": "192.0.2.10" }, body: JSON.stringify({ action, id: "test-conflict", confirm: true }) }
    ), { APP_ENV: "test", OTP_DB: db });
    assert.equal(response.status, 401);
    const result = await response.json();
    assert.equal(result.success, false);
  }
  assert.ok(schemaStatements.length > 0);
  assert.equal(rateBuckets.length, 4);
});


test("Recovery write audit distinguishes definite rejection from ambiguous outcome", () => {
  for (const status of [400,401,403,404,409,412,422]) {
    assert.equal(classifyProgressRecoveryWriteFailure(true,status),"failed",String(status));
  }
  for (const status of [null,408,429,500,502,503,504]) {
    assert.equal(classifyProgressRecoveryWriteFailure(true,status),"unknown",String(status));
  }
  assert.equal(classifyProgressRecoveryWriteFailure(false,null),"failed");
  assert.equal(classifyProgressRecoveryWriteFailure(true,200),"unknown"); // post-write audit failure
});


test("Recovery reservation SQL atomically blocks duplicate, unknown and completed actions", () => {
  const source = readFileSync(new URL("../services/api/src/index.ts", import.meta.url), "utf8");
  const reservation = source.match(/prepare\("(INSERT INTO student_progress_recovery_actions[^"]+)"\)/);
  assert.ok(reservation);
  assert.match(reservation[1], /WHERE NOT EXISTS/);
  assert.match(reservation[1], /'started','unknown','completed'/);
  assert.doesNotMatch(reservation[1], /'failed'/);
  assert.match(source, /if\(!Number\(reservation\.meta\?\.changes\|\|0\)\)return respond\(req,\{success:false/);
});

test("Unknown recovery verification compares canonical timestamps and rejects malformed snapshots", () => {
  const base={questionId:"q1",subjectId:"math",chapter:"",topicId:"",subtopicId:"",selectedOption:"A",correctOption:"B",isCorrect:false,attemptedAt:"2026-12-28T00:00:00Z"};
  assert.equal(sameProgressRecoverySnapshot(base,{...base,attemptedAt:"2026-12-28T00:00:00.000Z"}),true);
  assert.equal(sameProgressRecoverySnapshot(base,{...base,isCorrect:true}),false);
  assert.equal(sameProgressRecoverySnapshot(base,{...base,questionId:"q2"}),false);
  assert.equal(sameProgressRecoverySnapshot(base,{...base,attemptedAt:"invalid"}),false);
  assert.equal(sameProgressRecoverySnapshot(base,{...base,attemptedAt:"2026-12-28T00:00:01Z"}),false);
  assert.equal(sameProgressRecoverySnapshot(base,{...base,isCorrect:null}),false);
  assert.equal(sameProgressRecoverySnapshot(base,null),false);
});


test("Bookmark backfill accepts bounded batches and creates only missing Firebase documents", () => {
  const source = readFileSync(new URL("../services/api/src/index.ts", import.meta.url), "utf8");
  const start = source.indexOf("async function studentBookmarksRequest");
  const end = source.indexOf("async function questionAnswerKeyRequest", start);
  assert.ok(start >= 0 && end > start);
  const handler = source.slice(start, end);
  const backfill = handler.indexOf('if(action==="backfill")');
  const idValidation = handler.indexOf('if(!/^[A-Za-z0-9_-]{1,150}$/.test(id))');
  assert.ok(backfill >= 0 && idValidation > backfill, "batch backfill must run before single-question ID validation");
  assert.match(handler, /items\.slice\(0,100\)/);
  assert.match(handler, /const existing=await firestoreGet\(env,docPath\)/);
  assert.match(handler, /currentDocument\.exists=false/);
  assert.match(handler, /if\(existing\)\{alreadyPresent\+\+;continue\}/);
});


test("student bookmark operations remain UID-scoped, Firebase-first, and bounded", () => {
  const source = readFileSync(new URL("../services/api/src/index.ts", import.meta.url), "utf8");
  const start = source.indexOf("async function studentBookmarksRequest");
  const end = source.indexOf("async function questionAnswerKeyRequest", start);
  assert.ok(start >= 0 && end > start);
  const handler = source.slice(start, end);
  assert.match(handler, /firebaseUser\(env,token\)/);
  assert.match(handler, /users\/"\+encodeURIComponent\(who\.uid\)\+"\/bookmarks/);
  assert.match(handler, /firestoreListDocuments\(env,path,1000\)/);
  assert.match(handler, /WHERE uid=\?/);
  assert.match(handler, /items\.slice\(0,100\)/);
  assert.match(handler, /currentDocument\.exists=false/);
  assert.match(handler, /ON CONFLICT\(uid,question_id\) DO UPDATE/);
  assert.match(handler, /DELETE FROM student_bookmarks WHERE uid=\? AND question_id=\?/);
  assert.match(handler, /is_saved=0/);
  assert.match(handler, /bookmarkStore:"cloudflare-d1"/);
});


test("student progress and practice history are Firebase-first with UID-scoped D1 fallback", () => {
  const source = readFileSync(new URL("../services/api/src/index.ts", import.meta.url), "utf8");
  const progressStart = source.indexOf("async function studentProgressRequest");
  const bookmarkStart = source.indexOf("async function studentBookmarksRequest", progressStart);
  assert.ok(progressStart >= 0 && bookmarkStart > progressStart);
  const progress = source.slice(progressStart, bookmarkStart);
  assert.match(progress, /firebaseUser\(env,token\)/);
  assert.match(progress, /firestoreListDocuments\(env,"users\/"\+encodeURIComponent\(who\.uid\)\+"\/practiceAttempts",5000\)/);
  assert.match(progress, /FROM mcq_practice_attempts WHERE uid=\?/);
  assert.match(progress, /progressStore="cloudflare-d1"/);
  const historyStart = source.indexOf("async function practiceHistoryRequest");
  const recoveryStart = source.indexOf("async function recoverStudentProgressRequest", historyStart);
  assert.ok(historyStart >= 0 && recoveryStart > historyStart);
  const history = source.slice(historyStart, recoveryStart);
  assert.match(history, /firestoreListDocuments\(env,"users\/"\+encodeURIComponent\(who\.uid\)\+"\/practiceAttempts",5000\)/);
  assert.match(history, /FROM mcq_practice_attempts WHERE uid=\?/);
  assert.match(history, /ORDER BY created_at DESC LIMIT \?/);
  assert.match(history, /historyStore="cloudflare"/);
});


test("model test submission checks D1 committed results before Firebase resubmission", () => {
  const source = readFileSync(new URL("../services/api/src/index.ts", import.meta.url), "utf8");
  const start = source.indexOf("async function submitModelTest");
  const end = source.indexOf("async function adminDashboardStatsRequest", start);
  assert.ok(start >= 0 && end > start);
  const handler = source.slice(start, end);
  const d1Guard = handler.indexOf('SELECT result_json FROM model_test_attempts WHERE uid=? AND test_id=?');
  const firebaseRead = handler.indexOf('firestoreGet(env,testSessionPath(who.uid,testId))');
  assert.ok(d1Guard >= 0 && firebaseRead > d1Guard, "D1 committed result must be checked before reading Firebase session");
  assert.match(handler, /alreadySubmitted:true/);
  assert.match(handler, /source:"cloudflare-d1"/);
  assert.match(handler, /saveD1ModelAttempt\(env,who\.uid,testId,fields,submittedAt\)/);
});


test("free MCQ quota is consumed only after question and answer validation", () => {
  const source = readFileSync(new URL("../services/api/src/index.ts", import.meta.url), "utf8");
  const start = source.indexOf("async function checkAnswer");
  const end = source.indexOf("export function canApplyProgressRecoveryConflict", start);
  assert.ok(start >= 0 && end > start);
  const handler = source.slice(start, end);
  const answerValidation = handler.indexOf('if(!["A","B","C","D"].includes(correct))');
  const quotaConsumption = handler.indexOf("consumeFreeMcq(env,who.uid,policy.dailyMcqLimit)");
  assert.ok(answerValidation >= 0 && quotaConsumption > answerValidation, "invalid or unavailable questions must not consume a daily MCQ quota");
});


test("practice attempt idempotency checks D1 before Firebase after recovery", () => {
  const source = readFileSync(new URL("../services/api/src/index.ts", import.meta.url), "utf8");
  const start = source.indexOf("async function checkAnswer");
  const end = source.indexOf("export function canApplyProgressRecoveryConflict", start);
  assert.ok(start >= 0 && end > start);
  const handler = source.slice(start, end);
  const d1Lookup = handler.indexOf('SELECT question_id,selected_option,correct_option,is_correct FROM mcq_practice_attempts WHERE id=? AND uid=?');
  const firebaseLookup = handler.indexOf('firestoreGet(env,"users/"+encodeURIComponent(who.uid)+"/practiceAttempts/"+encodeURIComponent(attemptId))');
  assert.ok(d1Lookup >= 0 && firebaseLookup > d1Lookup, "a prior D1 fallback attempt must be returned before a recovered Firebase lookup");
  assert.match(handler, /historyStore:"cloudflare"/);
});


test("Firestore fallback classifies transient outages but excludes permission and validation failures", () => {
  assert.equal(isFirestoreAvailabilityError(new Error("FIRESTORE_READ_FAILED:429")), true);
  assert.equal(isFirestoreAvailabilityError(new Error("FIRESTORE_READ_FAILED:503")), true);
  assert.equal(isFirestoreAvailabilityError(new Error("fetch failed: connection reset")), true);
  assert.equal(isFirestoreAvailabilityError(new Error("deadline exceeded")), true);
  assert.equal(isFirestoreAvailabilityError(new Error("FIRESTORE_READ_FAILED:403")), false);
  assert.equal(isFirestoreAvailabilityError(new Error("invalid document path")), false);
});

test("Firebase question, entitlement, and model-test reads use D1 on availability failures", () => {
  const source = readFileSync(new URL("../services/api/src/index.ts", import.meta.url), "utf8");
  assert.match(source, /if\(!isFirestoreAvailabilityError\(error\)\)throw error;\s*console\.error\("UNIVERSAL_CHECK_FIREBASE_AVAILABILITY_FALLBACK"/);
  assert.match(source, /if\(!isFirestoreAvailabilityError\(error\)\)throw error;\s*const cached=await env\.OTP_DB\.prepare\("SELECT is_premium/);
  assert.match(source, /catch\(e\)\{if\(!isFirestoreAvailabilityError\(e\)\)throw e;test=await d1ModelTest\(env,testId\)/);
});


test("model test start validates every linked question against the canonical Published MCQ index before creating or resuming a session", () => {
  const source = readFileSync(new URL("../services/api/src/index.ts", import.meta.url), "utf8");
  const start = source.indexOf("async function startModelTest");
  const end = source.indexOf("async function submitModelTest", start);
  assert.ok(start >= 0 && end > start);
  const handler = source.slice(start, end);
  const questionValidation = handler.indexOf("githubUniversalIndex()");
  const missingCheck = handler.indexOf("!publishedIndex.byId.has(id)");
  const sessionLookup = handler.indexOf("testSessionPath(who.uid,testId)");
  assert.ok(questionValidation >= 0 && missingCheck > questionValidation, "all linked MCQs must be checked against the canonical Published index");
  assert.ok(sessionLookup > missingCheck, "do not create or resume a session for a model test with Draft or missing MCQs");
  assert.match(handler, /MODEL_TEST_HAS_UNPUBLISHED_QUESTIONS/);
});

test("model test session and result writes fall back to D1 on transient Firebase outages", () => {
  const source = readFileSync(new URL("../services/api/src/index.ts", import.meta.url), "utf8");
  const start = source.indexOf("async function startModelTest");
  const end = source.indexOf("async function adminDashboardStatsRequest", start);
  assert.ok(start >= 0 && end > start);
  const handlers = source.slice(start, end);
  assert.match(handlers, /status===408\|\|status===429\|\|status>=500\|\|\(!status&&isFirestoreAvailabilityError\(writeError\)\)/);
  assert.match(handlers, /saveD1ModelSession\(env,who\.uid,testId,started,expires\)/);
  assert.match(handlers, /saveD1ModelAttempt\(env,who\.uid,testId,fields,submittedAt\)/);
  assert.match(handlers, /isFirestoreAvailabilityError\(commitError\)/);
});


test("practice history and separated answer-key reads use D1 for transient Firebase outages", () => {
  const source = readFileSync(new URL("../services/api/src/index.ts", import.meta.url), "utf8");
  const start = source.indexOf("async function checkAnswer");
  const end = source.indexOf("export function canApplyProgressRecoveryConflict", start);
  assert.ok(start >= 0 && end > start);
  const handler = source.slice(start, end);
  assert.match(handler, /firestoreGet\(env,"users\/".*?catch\(error\)\{if\(!isFirestoreAvailabilityError\(error\)\)throw error\}/s);
  assert.match(handler, /firestoreGet\(env,"questionAnswers\/".*?catch\(error\)\{if\(!isFirestoreAvailabilityError\(error\)\)throw error;correct=await d1Answer\(env,id\)\}/s);
});


test("Android model test list respects the same premium/free-test entitlements as web", () => {
  const android = readFileSync(new URL("../student/android/app/src/main/assets/js/app.js", import.meta.url), "utf8");
  const web = readFileSync(new URL("../student/web/js/app.js", import.meta.url), "utf8");
  assert.match(android, /async function getStudentEntitlements\(\)/);
  assert.match(android, /action:"entitlements"/);
  assert.match(android, /const items=entitlement\.premium\?all:all\.filter\(x=>\(entitlement\.freeTestIds\|\|\[\]\)\.includes\(x\.id\)\)/);
  assert.match(web, /const items=entitlement\.premium\?all:all\.filter\(x=>\(entitlement\.freeTestIds\|\|\[\]\)\.includes\(x\.id\)\)/);
});


test("answer reveal consumes quota only after a published valid answer is available", () => {
  const source = readFileSync(new URL("../services/api/src/index.ts", import.meta.url), "utf8");
  const start = source.indexOf("async function questionAnswerKeyRequest");
  const end = source.indexOf("async function checkAnswer", start);
  assert.ok(start >= 0 && end > start);
  const handler = source.slice(start, end);
  const answerValidation = handler.indexOf('if(!["A","B","C","D"].includes(correct))');
  const legacyQuota = handler.indexOf("if(!(await chargeQuota()))return limitResponse();", answerValidation);
  assert.ok(answerValidation >= 0 && legacyQuota > answerValidation, "missing answers must not consume quota");
  assert.match(handler, /if\(firebaseQuestion\)\{if\(!\(await chargeQuota\(\)\)\)return limitResponse\(\);/);
  assert.match(handler, /if\(!isFirestoreAvailabilityError\(error\)\)throw error;correct=await d1Answer\(env,id\)/);
});


test("Question Bank shares Common MCQ identity and history across option variants without replacing exam-specific options", () => {
  const rows = [
    { id: "q10", subjectId: "en", question: "Who is the author of 'A Farewell to Arms'?", options: { A: "H. G. Wells", B: "George Orwell", C: "Thomas Hardy", D: "Ernest Hemingway" }, examAppearances: [{ name: "10th BCS", year: "1989", questionNumber: "29", categoryId: "bcs" }] },
    { id: "q12", subjectId: "en", question: "Who is the author of ‘A Farewell to Arms’?", options: { A: "T. S. Eliot", B: "John Milton", C: "Plato", D: "Ernest Hemingway" }, examAppearances: [{ name: "12th BCS", year: "1991", questionNumber: "31", categoryId: "bcs" }] }
  ];
  const payloads = new Map([
    ["q10", { answer: "D", options: rows[0].options }],
    ["q12", { answer: "D", options: rows[1].options }]
  ]);
  const result = mergePublishedDuplicateExamHistory(rows, payloads);
  assert.equal(result.length, 2, "each exam must retain its own question variant");
  assert.equal(result[0].commonMcqKey, result[1].commonMcqKey, "both variants share one Global MCQ key");
  for (const row of result) {
    assert.deepEqual(row.commonExamAppearances.map(item => item.name), ["12th BCS", "10th BCS"]);
  }
  assert.deepEqual(result[0].options, rows[0].options);
  assert.deepEqual(result[1].options, rows[1].options);
  assert.deepEqual(result.map(row => row.examAppearances[0].name), ["10th BCS", "12th BCS"]);
});

test("Generic English instruction stems are not automatically grouped as Common MCQs", () => {
  const rows = [
    { id: "generic1", subjectId: "en", question: "Choose the correct sentence.", options: { A: "A", B: "B", C: "C", D: "D" }, examAppearances: [{ name: "10th BCS" }] },
    { id: "generic2", subjectId: "en", question: "Choose the correct sentence!", options: { A: "E", B: "F", C: "G", D: "H" }, examAppearances: [{ name: "12th BCS" }] }
  ];
  const payloads = new Map([
    ["generic1", { answer: "A", options: rows[0].options }],
    ["generic2", { answer: "A", options: rows[1].options }]
  ]);
  const result = mergePublishedDuplicateExamHistory(rows, payloads);
  assert.equal(result.length, 2);
  assert.equal(result.some(row => row.commonMcqKey), false);
});
