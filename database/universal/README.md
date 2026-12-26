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

Approval derives the canonical question ID from normalized question text and the four options. It never publishes automatically. Review writes only to isolated `universal_questions` and `universal_review_queue` tables. The legacy `content_questions`, `content_answers`, and `dashboard_question_items` tables are not modified.

The Worker creates the isolated schema lazily when an authorized admin opens the queue. This is an additive schema setup, not a question import.

## Production import safety
The D1 adapter now fails closed unless it receives all of the following:
- Explicit production enablement.
- An explicit confirmation string: `IMPORT-41-BCS-ONLY`.
- An explicit confirmation that Bangla cleanup is complete.
- A dry-run summary for the exact same 41 unique `data/bcs_db/*.json` source files.
- Dry-run action counts that match the results being persisted.

The adapter also preserves an existing question's original question text, options, answer, explanation, subject and taxonomy during a merge. Only exam history and source provenance may be extended. Existing publication status is preserved. New questions are always inserted as Draft.

**Important:** This is a fail-closed persistence guard, not permission to import. No production importer is wired or invoked by the dry-run workflow or Admin UI. No BCS questions have been imported to production. Do not pass the gate or run production persistence until the Bangla cleanup is complete and the exact BCS-only import is explicitly authorized. The legacy student-facing tables are not part of this adapter and must not be modified as part of this step.
