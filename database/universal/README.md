# Universal Question Database v1

## BCS dataset import scope
The canonical source is the single merged file `data/bcs_db/dataset/bcs_preliminary_question_bank.json`. It contains all 41 BCS preliminary exams, all 10 canonical subjects (including বাংলা ভাষা ও সাহিত্য), and 5,350 question rows. The BCS import must not filter out Bangla or any other subject. The separate Bangla chapter-question-bank JSON/CSV is a different dataset and is not part of this 5,350-row import.

## Dry run
```sh
node --test database/universal/*.test.mjs
node database/universal/run-dry.mjs . database/universal/output
```
The runner validates the merged dataset's 41 exams, 10 taxonomy subjects, and 5,350 questions. It writes local report artifacts only. Duplicate questions are merged into one canonical record with exam history extended; missing answers enter Review.

## Admin Review Queue
The Admin panel has a separate **Universal DB Review Queue** page. It calls the protected Worker endpoint `POST /admin/universal-review`, which verifies the Firebase ID token and admin custom claim. The queue is paginated; reviewers can correct question text, subject ID, all four options, answer, and explanation, then approve as Draft or dismiss the item.

Approval derives the canonical question ID from normalized question text and the four options. It never publishes automatically. Review writes only to isolated `universal_questions` and `universal_review_queue` tables. The legacy `content_questions`, `content_answers`, and `dashboard_question_items` tables are not modified.

## Production import safety
The D1 adapter requires:
- Explicit production enablement.
- Confirmation string `IMPORT-BCS-DATASET-5350`.
- Explicit confirmation that all 10 subjects, including Bangla Language & Literature, are included.
- A dry-run summary for the single canonical merged dataset file.
- Exactly 41 exams, 10 subjects, 5,350 rows, and action counts matching the results persisted.

Existing question text, options, answer, explanation, subject and taxonomy are preserved during a merge. Only exam history and source provenance may be extended. Existing publication status is preserved. New questions are always inserted as Draft. Review items are not published.

The adapter writes only isolated `universal_*` tables. Legacy student-facing tables, Firebase student accounts, and student history are outside this import.
