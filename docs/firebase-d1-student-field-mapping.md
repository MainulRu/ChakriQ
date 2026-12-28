# Firebase ↔ D1 student/app field mapping (read-only discovery)

Status: D1 schemas and sync-state inspected live; Firebase field audit pending authenticated execution. No sync or migration is authorized by this document.

## Verified D1 targets and Worker consumers

| Firebase collection | D1 target | Key / payload | Evidence / limitations |
| --- | --- | --- | --- |
| modelTests | chakriq-content-db.dashboard_content_items | (collection_name,document_id), payload_json, status | Worker d1ModelTest reads only published items and requires dashboard_content_sync_state.complete=1. Generic cached definitions, not a dedicated modelTests table. |
| modelTestSessions | chakriq-content-db.model_test_sessions | (uid,test_id); session_json; started_at, expires_at, submitted_at | Worker d1ModelSession/saveD1ModelSession; JSON stores Firestore-shaped testId/startedAt/expiresAt, submittedAt reconstructed from column. |
| modelTestAttempts | chakriq-content-db.model_test_attempts | (uid,test_id); result_json; submitted_at | Worker saveD1ModelAttempt stores Firestore-shaped fields JSON and marks D1 session submitted. |
| modelTestAttemptSummaries | chakriq-content-db.model_test_attempts | Same (uid,test_id) result_json | Worker uses same D1 result as fallback for Firebase summary. Firebase atomic commit writes both collections; D1 has one row. Not evidence of historical parity. |
| appConfig | chakriq-content-db.app_config_cache | document_id; payload_json; updated_at | Payment settings Worker explicitly caches paymentSettings; do not assume every appConfig document is cached. |
| practiceAttempts | chakriq-auth-otp-db.mcq_practice_attempts | id; uid; question_id; subject_id; chapter; selected_option; correct_option; is_correct; attempted_at; created_at; topic_id; subtopic_id | Worker history and progress read from this table; write uses insert-on-conflict do nothing. |
| bookmarks | chakriq-auth-otp-db.student_bookmarks | (uid,question_id); question_text; subject_id; chapter; created_at; updated_at; is_saved | Worker list/save/remove/clear routes use this table. Remove marks is_saved=0; clear deletes individual row in existing implementation. This document does not authorize changes. |
| Student Progress | chakriq-auth-otp-db.mcq_practice_attempts (derived) | uid, subject_id, is_correct; aggregate counts | Worker computes total/correct and subject groups from attempts. Recovery tables are not the authoritative progress source. |

### Code evidence (default main commit e4210c71e050c21dfb8b2ad5ab69afe098124009)

`services/api/src/index.ts` lines 450–463 (history), 642–675 (progress/bookmarks), 728–789 (practice attempts), 830–908 (model tests), 1841–1842 (payment cache). Inspected read-only via GitHub. No deployment or code change.

### Additional live D1 verification (2026-12-28)\n\nRead-only query of `dashboard_content_sync_state` in `chakriq-content-db` returned `modelTests.complete=1` with `document_count=0`; `dashboard_content_items` contains no published model-test rows. Therefore D1 cannot currently serve as a model-test definition fallback, and no Model Test question-ID parity comparison can be completed from D1. This is a verified empty-sync state, not proof that Firebase has no model tests. Do not enable D1 model-test fallback or GitHub-only grading in production until the authoritative Firebase definitions are audited and the question IDs are reconciled against the actual published GitHub question dataset.\n\n### Newly identified gaps and risks

- Model-test submission still reads MCQ questions and answers from Firebase or D1 (`questions`, `questionAnswers`, `d1Question`, `d1Answer`; lines 902–904). This conflicts with the required GitHub-only MCQ content architecture. A separate implementation must use the GitHub MCQ reader and server-side answer validation before production cutover. Do not disable existing fallback until published GitHub data and parity are verified.
- D1 model-test definition fallback requires complete dashboard sync and published status; verify completeness and stale cache behavior before relying on it.
- D1 result insertion and session update are sequential, not atomic. A failure after result insert can leave session state inconsistent; retry and reconciliation behavior need separate tests.
- Existing Firebase model-test commit writes attempt, summary and session atomically; D1 stores one result and separately updates session. Treat as functional mapping, not equivalent transaction semantics.
- Existing bookmark clear deletes a row. Preserve current production data and do not run clear or any destructive reconciliation as part of audit.
- App configuration evidence confirms paymentSettings only, not universal appConfig coverage.
- Student progress is derived from attempts, not an independent D1 progress document; do not invent a Firebase progress collection or migration target.

## Evidence and rules

- D1 schemas were read from sqlite_master only, without reading student rows or values.
- Recovery conflict/action tables are operational records, not an automatic progress destination.
- Firebase collection paths are root collections for modelTests and appConfig, and users/{uid}/ subcollections for the other audited targets.
- GitHub remains the sole MCQ content read source; this mapping does not authorize MCQ content replication.
- Keep existing D1 records untouched. Never truncate, delete, replace, or overwrite on missing or ambiguous data.
- Field parity requires a completed authenticated Firebase report and inspection of actual Worker read/write paths. A candidate is not a confirmed mapping.
- JSON payload tables must not be assumed to accept arbitrary Firebase data without validating consumers, timestamp handling, identity mapping, and privacy.
- Before any future additive synchronization, separately approve the destination, key mapping, conflict policy, and dry-run results.

## Audit command

```sh
FIRESTORE_ACCESS_TOKEN="$(gcloud auth print-access-token)" \
  node tools/audit-firebase-student-fields.mjs --project chakriq > firebase-fields.private.json
```

Use a least-privilege read identity. Do not commit tokens or private output. The report contains aggregate field metadata only and uses an allowlist; unknown names are redacted. Firestore reads may incur quota usage. No production writes are performed.

## Remaining gates

1. Run the authenticated Firebase audit and retain the complete aggregate report privately.
2. Compare each reported field with the Worker consumers and verified D1 columns.
3. Identify unmapped collections and decide whether an existing route is authoritative.
4. Produce a read-only gap report with counts and conflict categories; no values or identifiers.
5. Only after review, design a separate additive synchronization change with tests and explicit rollout approval.
