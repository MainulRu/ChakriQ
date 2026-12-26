# Universal Question Database v1

## Import scope
The active pipeline is BCS-only: exactly 41 canonical JSON files in `data/bcs_db/`. The Bangla chapter-question-bank JSON/CSV files remain excluded until their cleanup is complete.

## Dry run
```sh
node --test database/universal/*.test.mjs
node database/universal/run-dry.mjs . database/universal/output
```
The runner fails closed unless it finds exactly 41 BCS JSON files. It writes local report artifacts only.

## Admin Review Queue
The Admin panel now has a separate **Universal DB Review Queue** page. It calls the protected Worker endpoint `POST /admin/universal-review`, which verifies the Firebase ID token and admin custom claim. The queue is paginated; reviewers can correct question text, subject ID, all four options, answer, and explanation, then approve as Draft or dismiss the item.

Approval derives the canonical question ID from normalized question text and the unordered four options, matching the importer identity algorithm. It never publishes automatically. Review writes only to isolated `universal_questions` and `universal_review_queue` tables. The legacy `content_questions`, `content_answers`, and `dashboard_question_items` tables are not modified.

The Worker creates the isolated schema lazily when an authorized admin opens the queue. This is an additive schema setup, not a question import.

## Production import remains disabled
The D1 adapter is not invoked by the dry-run workflow or Admin UI. No BCS questions have been imported to production. Do not enable a production importer until the merge behavior, duplicate identity handling, source-file manifest, and compatibility projection have been verified against the live database. Bangla sources remain out of scope.
