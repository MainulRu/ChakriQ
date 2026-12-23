# ChakriQ Question Import & Publishing

## Existing import paths (audit)
1. Quick manual entry.
2. Excel/CSV bulk import (XLSX/XLS/CSV).
3. PDF/image extraction using PDF.js and Tesseract.js OCR.
4. Smart Import: OCR text is sent to the configured API for structured MCQ suggestions.
5. Exam-wise metadata attached to subsequent imports in the current admin session.
6. Draft/review/publish workflow with answer keys stored separately in `questionAnswers/{id}`.

## Exam categories
Use these fixed category IDs in the Admin Exam-wise import form:
- `bcs` — BCS
- `primary` — Primary Teacher Recruitment
- `ntrca` — NTRCA
- `bank` — Bank Recruitment
- `ministry` — Ministry / Directorate Recruitment

Each imported question stores `examCategory`. Historical appearances are retained in `exam` / `examAppearances`.

## Question document
`questions/{id}` stores student-readable fields:
- `subjectId, subject, chapter, questionText, options {A,B,C,D}`
- `questionNumber, explanation, difficulty, status`
- `answerKeySeparated: true` (never store `correctOptionKey` here)
- `examCategory, exam, examAppearances`
- `source, sourceMetadata {title,url,rightsStatus,rightsReference,sourceType}`
- `verificationStatus, verifiedBy, verifiedAt`
- `createdAt, createdBy, updatedAt`

The correct answer remains in the admin-only `questionAnswers/{id}` document.

## Source rights values
- `official_public_release`
- `licensed_permission`
- `public_domain`
- `original_content`
- `pending` (default; cannot be published)

Do not assume that a publicly viewable website, PDF, coaching page or third-party archive grants redistribution rights. Keep a permission or rights reference for licensed/original material.

## Human verification and publication
All new imports are drafts and start with `verificationStatus: pending`.
1. Check the original question wording, all four options and question number.
2. Verify the correct answer against an official answer key where available; otherwise use two independent subject reviewers.
3. Check explanation and current factual accuracy.
4. Record source title, source URL/document reference and page.
5. Source and rights details are optional metadata; missing values must not block Draft creation, review, or publication.
6. Use **মানব যাচাই সম্পন্ন** only after the above checks.
7. Publish when verification is `verified`, the question and four options are complete, and the separate answer key is valid. Source metadata and rights information are optional and must not block review or publication.

Firestore rules also reject publishing unless human verification, complete question/options, and a valid separate answer key are present. Existing legacy records are not silently rewritten; review them before publishing again.

## Import limits and known behavior
- PDF/image extraction accepts up to 20 MB total and 30 pages/images per extraction session.
- Smart Import accepts up to 120,000 characters and returns at most 200 structured questions per request.
- Bulk writes are chunked below Firestore's 500-write batch limit because each question and answer key are separate writes.
- Duplicate detection is normalized question-text matching within a subject. It is best-effort and does not prove that two differently worded questions are distinct.
- During exam-aware bulk import, matching is performed by normalized question text within the same subject. A matching existing question is never recreated or overwritten: only its `examAppearances` field is updated, using a Firestore transaction and a stable exam identity so re-importing the same exam does not add another appearance. The existing question text, options, explanation, answer key in `questionAnswers/{id}`, status and other fields are left unchanged. New questions are created as drafts with their first appearance metadata and a separate answer-key document. Repeated matching rows inside the same file are processed only once.
- The review queue uses cursor pagination, ordered by document ID, in pages of 100.
- Student question reads are paginated in 1,000-document pages. Chapter practice filters by subject and chapter; the previous-question screen reads published questions to group exam appearances, so very large banks should be load-tested on low-memory Android devices.

## Index deployment
Deploy `firebase/firestore.indexes.json` with the Firebase CLI after reviewing the generated index changes. A source-code commit alone does not deploy Firestore indexes or rules.

## Admin authorization
The admin panel requires Firebase Authentication custom claim `admin: true`. Do not use a client-side email allowlist or a Firestore document that users can create themselves. Set the claim only with a trusted Firebase Admin SDK environment. Preserve existing custom claims when setting it.

## Import template
Columns: `subject,chapter,question,option_a,option_b,option_c,option_d,correct_option,explanation,difficulty,question_number`.

## Safety of existing data
Imports create new document IDs. Never replace an existing question by matching only its text. Keep repeated exam appearances as metadata on the existing question when a reviewer confirms it is the same item. Do not delete existing questions or student attempts as part of bulk import.
