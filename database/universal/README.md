# Universal Question Database v1

## BCS dataset import scope
The canonical source is the single merged file `data/bcs_db/dataset/bcs_preliminary_question_bank.json`. It contains all 41 BCS preliminary exams, all 10 canonical subjects (including বাংলা ভাষা ও সাহিত্য), and 5,350 question rows. The BCS import must not filter out Bangla or any other subject. The separate Bangla chapter-question-bank JSON/CSV is a different dataset and is not part of this 5,350-row import.

## Dry run
```sh
node --test database/universal/*.test.mjs
node --experimental-strip-types --test tests/universal-status.test.mjs
node database/universal/run-dry.mjs . database/universal/output
```
The runner validates the merged dataset's 41 exams, 10 taxonomy subjects, and 5,350 questions. It writes local report artifacts only. Duplicate questions are merged into one canonical record with exam history extended; missing answers enter Review.

## Admin Review Queue
The Admin panel has a separate **Universal DB Review Queue** page. It calls the protected Worker endpoint `POST /admin/universal-review`, which verifies the Firebase ID token and admin custom claim. The queue is paginated; reviewers can correct question text, subject ID, all four options, answer, and explanation, then approve as Draft or dismiss the item.

Approval derives the canonical question ID from normalized question text and the four options. It never publishes automatically. Review writes only to isolated `universal_questions` and `universal_review_queue` tables. The legacy `content_questions`, `content_answers`, and `dashboard_question_items` tables are not modified.

## Production import safety
The D1 adapter requires explicit production enablement, confirmation string `IMPORT-BCS-DATASET-5350`, inclusion of all 10 subjects, a dry-run summary for the single canonical merged dataset file, and exactly 41 exams, 10 subjects, 5,350 rows with matching action counts.

Existing question text, options, answer, explanation, subject and taxonomy are preserved during a merge. Only exam history and source provenance may be extended. Existing publication status is preserved. New questions are always inserted as Draft. Review items are not published.

The adapter writes only isolated `universal_*` tables. Legacy student-facing tables, Firebase student accounts, and student history are outside this import.


## Production import status (2026-12-27)
The approved BCS dataset import completed in Cloudflare D1 database `chakriq-content-db` using batch `bcs-dataset-5350-cba62cd88d130cb6f5e6a4a2c8f3a2645f8ca9c1`.

- Source rows accounted for: 5,350 across all 41 exams and all 10 canonical taxonomy subjects, including বাংলা ভাষা ও সাহিত্য.
- 5,314 unique canonical questions stored in `universal_questions` as Draft.
- 24 duplicate occurrences merged into canonical records by extending exam history.
- 12 answer-missing items stored in `universal_review_queue` as Open Review items.
- Verified: all 41 exam slugs are represented; 49 questions have question images and 743 have explanation images.
- Legacy `content_questions`, `content_answers`, and `dashboard_question_items` were not changed. Student-facing compatibility projection remains a separate integration step.

## Runtime database and fallback architecture

- The Worker runtime reads the versioned universal snapshot `data/bcs_db/dataset/universal_admin_questions.json`; it no longer reads the BCS-only raw dataset directly. The current snapshot contains the initial BCS import, while the reader accepts the universal envelope (`schemaVersion`, `questions[]`, canonical `id`, `status`, and `payload`) without hard-coded exam, subject, or row counts. New institutions and exams can be added to the same snapshot format by the canonical importer. Raw source PDFs, OCR files, and draft CSV folders are not runtime read sources.
- Cloudflare D1 remains the writable source of truth for Universal question payloads and `draft` / `review` / `published` status. Admin edits, review decisions, and publish actions continue to write to the existing `universal_*` tables.
- The existing student question endpoint still uses Firebase first, D1 on recognized Firebase quota exhaustion, and GitHub only when the D1 read path also fails. Its GitHub fallback now reads the universal snapshot and selects only records whose snapshot-level or payload-level status is `published`; draft/review/deleted records remain hidden.
- GitHub snapshot records are never assumed to be published. The canonical wrapper and payload status are both maintained by the versioned sync queue; the reader requires a valid canonical ID, a valid answer key, a complete four-option set, and the student-compatible subject/chapter fields before returning a row. Answer keys are stripped from the student question-list response.
- The universal snapshot's question content, options, answers, explanations, images, exam history, and taxonomy remain unchanged by status synchronization. A versioned D1 queue matches canonical source references (institution/exam/source IDs where available, otherwise exam slug/question number) and changes only the wrapper and payload `status` fields; delete events remove only the matched canonical record.
- GitHub status synchronization uses the Worker secret `GITHUB_TOKEN`, the GitHub Contents API, SHA-based optimistic concurrency, and bounded conflict retries. Queue states are `pending`, `synced`, `retry`, `conflict`, and `failed`; transient failures retry with capped exponential backoff. Missing canonical source references are marked Conflict for Admin review.
- The scheduled Worker seeds a resumable status-sync backfill from existing Universal D1 records, then processes pending status changes. Admins can inspect GitHub queue counts through `action: syncStatus` and manually retry failed/conflict items with `action: retryGitHubSync`.
- Universal answer-key reads and answer checks use D1 first, then the matching Published Firebase question plus its separate `questionAnswers` document. The answer key is never returned by the question-list endpoint.
- Published Universal questions are synchronized from D1 to Firebase by the existing 15-minute Worker scheduled task. Admins can retry failed/pending Firebase sync from the Universal DB Review endpoint. Firebase Auth and student practice history remain separate and are not modified by the BCS dataset import.
- Admin Dashboard statistics use D1 when available. If D1 reads fail, Published question counts come from Firebase status documents and the subject count comes from the canonical GitHub taxonomy; Draft/Review and other D1-only counts are shown as unavailable rather than guessed.
- The initial 5,350-row BCS import remains idempotent and its existing records/statuses are preserved. The runtime reader and status synchronizer no longer require that fixed BCS row count, 41-exam count, or 10-subject taxonomy, so subsequent institution datasets can share the same canonical snapshot format.

