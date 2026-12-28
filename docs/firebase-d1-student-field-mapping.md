# Firebase ↔ D1 student/app field mapping (read-only discovery)

Status: D1 schemas and sync-state inspected live; Firebase field audit pending authenticated execution. No sync or migration is authorized by this document.

## Verified D1 targets and Worker consumers

| Firebase collection | D1 target | Key / payload | Evidence / limitations |
| --- | --- | --- | --- |
| modelTests | chakriq-content-db.dashboard_content_items | (collection_name,document_id), payload_json, status | Worker d1ModelTest reads only published items and requires dashboard_content_sync_state.complete=1. Generic cached definitions, not a dedicated modelTests table. |
| modelTestSessions | chakriq-content-db.model_test_sessions | (uid,test_id); session_json; started_at, expires_at, submitted_at | Worker d1ModelSession/saveD1ModelSession; JSON stores Firestore-shaped testId/startedAt/expiresAt, submittedAt reconstructed from column. |
| modelTestAttempts | chakriq-content-db.model_test_attempts | (uid,test_id); result_json; submitted_at | Worker saveD1ModelAttempt inserts only for an existing unsubmitted session and batches result insertion with session closure. |
| modelTestAttemptSummaries | chakriq-content-db.model_test_attempts | Same (uid,test_id) result_json | D1 uses one result row as fallback for Firebase attempt/summary reads. Firebase commit writes attempt, summary and session atomically; D1 batch provides atomic result/session transition but does not create two separate summary documents. Not evidence of historical parity. |
| appConfig | chakriq-content-db.app_config_cache | document_id; payload_json; updated_at | Payment settings Worker explicitly caches paymentSettings; do not assume every appConfig document is cached. |
| practiceAttempts | chakriq-auth-otp-db.mcq_practice_attempts | id; uid; question_id; subject_id; chapter; selected_option; correct_option; is_correct; attempted_at; created_at; topic_id; subtopic_id | Worker history and progress read from this table; write uses insert-on-conflict do nothing. |
| bookmarks | chakriq-auth-otp-db.student_bookmarks | (uid,question_id); question_text; subject_id; chapter; created_at; updated_at; is_saved | Worker list/save/remove/clear routes use this table. Remove marks is_saved=0; clear deletes individual row in existing implementation. This document does not authorize changes. |
| Student Progress | chakriq-auth-otp-db.mcq_practice_attempts (derived) | uid, subject_id, is_correct; aggregate counts | Worker computes total/correct and subject groups from attempts. Recovery tables are not the authoritative progress source. |

### Code evidence

The original main-branch implementation was inspected at commit e4210c71e050c21dfb8b2ad5ab69afe098124009. The proposed PR branch adds the following Model Test changes in services/api/src/index.ts:
- Submission answer keys are read from githubUniversalIndex() rather than Firebase questions/questionAnswers or D1 content_questions/content_answers.
- The current githubUniversalIndex() calls fetchCanonicalBcsDataset(), which is specifically the BCS preliminary dataset. This is not yet proof of complete coverage of every published MCQ category in the GitHub Master Dataset.
- D1 submission persistence uses a batch for result insertion and session closure; the regression tests execute the exact Worker SQL in SQLite, not against a live Cloudflare D1 runtime.
- Payment settings cache-write failures no longer invalidate a successful Firebase read; quota/network fallback remains scoped to paymentSettings.

### Additional live D1 verification (2026-12-28)

Read-only query of dashboard_content_sync_state in chakriq-content-db returned modelTests.complete=1 with document_count=0; dashboard_content_items contains no published model-test rows. Therefore D1 cannot currently serve as a model-test definition fallback, and no Model Test question-ID parity comparison can be completed from D1. This is a verified empty-sync state, not proof that Firebase has no model tests.

### Newly identified gaps and risks

- The PR changes Model Test grading to GitHub-only, which aligns with the required MCQ content read architecture in principle. However, the current GitHub reader is BCS-preliminary-only. Do not enable this grading path in production until every referenced question ID in the authoritative published Model Test definitions is reconciled against the complete published GitHub MCQ dataset.
- D1 model-test definition fallback requires complete dashboard sync and published status. Live D1 currently reports zero model-test documents; do not assume the definitions are available there.
- Firebase session creation may succeed while quota is exhausted later at submission. The PR adds a guarded session mirror to D1 before fallback submission; it refuses to overwrite an existing result and verifies the mirrored timestamps.
- D1 result insertion and session closure are submitted as a D1 batch. Local SQLite regression tests cover duplicate submission, missing/already-submitted sessions, rollback, and Firebase-session mirroring. These tests model transaction semantics; a live D1 integration test remains outstanding.
- Firebase model-test commit writes attempt, summary and session atomically. D1 stores one result row and uses it for both attempt/summary fallback reads; confirm client consumers do not require separate D1 summary rows.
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
5. Reconcile all Model Test question IDs against the complete published GitHub MCQ dataset.
6. Exercise the D1 batch and fallback flow against the actual D1 runtime.
7. Only after review, design any separate additive synchronization change with tests and explicit rollout approval.

## Worker-to-live-D1 audit (2026-12-28, read-only)

### Confirmed live schemas

- `chakriq-auth-otp-db.student_bookmarks`: `uid`, `question_id`, `question_text`, `subject_id`, `chapter`, `created_at`, `updated_at`, `is_saved`.
- `chakriq-auth-otp-db.mcq_practice_attempts`: `id`, `uid`, `question_id`, `subject_id`, `chapter`, `selected_option`, `correct_option`, `is_correct`, `attempted_at`, `created_at`, `topic_id`, `subtopic_id`.
- `mcq_entitlement_cache`: `uid`, `is_premium`, `expires_at`, `updated_at`.
- `mcq_policy_cache`: `id`, `policy_json`, `updated_at`.
- `mcq_daily_usage`: `uid`, `usage_day`, `used`.
- `chakriq-content-db.model_test_sessions`: `uid`, `test_id`, `started_at`, `expires_at`, `submitted_at`, `session_json`.
- `chakriq-content-db.model_test_attempts`: `uid`, `test_id`, `result_json`, `submitted_at`.
- `chakriq-content-db.app_config_cache`: `document_id`, `payload_json`, `updated_at`.

The Worker writes practice-attempt topic fields and the live D1 schema contains both columns. Bookmark Firebase camelCase fields map to the D1 snake_case columns. The Model Test session/result columns match the Worker SQL. These are schema-level matches only; no student record values were inspected.

### Aggregate live state (no student identifiers or payloads read)

- Auth D1: zero practice-attempt rows and zero bookmark rows; one entitlement-cache row, one policy-cache row, and five daily-usage rows.
- Content D1: zero Model Test sessions, zero Model Test attempts, zero app-config cache rows, and zero published Model Test definition rows.
- Model Test sync state is marked complete but has `document_count=0`. A complete empty sync is not a usable Model Test fallback.
- These counts do not establish whether Firebase contains corresponding records.

### Worker behavior gaps found

1. `practiceHistoryRequest` reads MCQ attempts only from D1, while `checkAnswer` writes to Firebase first and uses D1 only on Firebase availability failure. Therefore, normal Firebase-written attempts are omitted from the returned practice history.
2. `studentProgressRequest` aggregates only D1 attempts. It likewise omits normal Firebase-written attempts.
3. `studentBookmarksRequest` lists and mutates D1 only. Firestore Rules also define `users/{uid}/bookmarks`, and the user-facing architecture requires Firebase primary with D1 fallback. This route does not currently implement that primary/fallback contract.
4. `featurePolicy` reads the nested `appConfig/paymentSettings.featurePolicy` fields and caches a reduced policy object in `mcq_policy_cache`. The payment route separately caches the full `paymentSettings` Firestore fields in `app_config_cache`. The live full-config cache is currently empty, so only the mapping code—not a populated cache round-trip—has been verified.
5. The Model Test fallback uses `dashboard_content_items` for definitions, not a dedicated `model_tests` table. The live definition set is empty; session/result tables alone cannot provide test questions.
6. Model Test result JSON is reused for both attempt and summary fallback reads in D1. This is an intentional one-row representation, but it is not a one-to-one Firestore document mirror.

### Required next implementation and validation work

- Restore Firebase-primary reads for practice history and progress; use D1 only when Firestore is unavailable, and normalize both sources to the same response shape.
- Implement Firebase-primary bookmark list/save/remove behavior consistent with the current Firestore Rules; retain D1 as availability fallback. Do not bulk-delete or rewrite existing bookmark records.
- Add tests for Firebase-success reads, Firestore quota fallback, timestamp normalization, and source labels for history/progress/bookmarks.
- Keep Model Test fallback disabled until published definitions are actually synced and all referenced question IDs are reconciled against the complete published GitHub dataset.
- Run the authenticated Firebase aggregate field audit before claiming full Firebase↔D1 parity.

No D1 records, schemas, or Worker deployments were changed during this audit.

## Follow-up implementation (2026-12-28)

The Worker now follows Firebase-primary / D1-fallback for the student endpoints below:

- Practice history lists `users/{uid}/practiceAttempts` from Firestore first; on recognized Firestore quota/network/5xx availability failures only, it reads the D1 fallback table. Both paths return the same normalized row shape and an explicit `historyStore`.
- Student progress aggregates Firestore practice-attempt documents first and falls back to D1 only on recognized availability failures. The response identifies `progressStore`.
- Bookmark list reads `users/{uid}/bookmarks` from Firestore first. Save uses create-only semantics (it does not attempt a forbidden Firestore update); remove/delete uses the Firestore document delete endpoint. Recognized availability failures use D1 fallback, and responses identify the store. The optional bookmark backfill action now creates missing Firestore documents only and leaves existing Firebase documents untouched.
- A shared Firestore collection reader follows `nextPageToken` and normalizes Firestore timestamp values for history/progress/bookmark responses.
- Regression tests cover Firebase-first source selection, D1 fallback branches, bookmark create/delete handling, and collection pagination. The audit workflow now runs these tests when Worker or test files change.

### Remaining validation blockers

- CI must pass on the updated branch; a source-level regression test is not a live Firestore/D1 integration test.
- Authenticated Firebase data/field audit still requires a valid service-account-backed workflow or a safe user-run audit. Do not request or store a raw access token in chat.
- D1 currently has no published Model Test definitions. Do not mark the Model Test fallback complete or merge/deploy until actual Firebase Model Test definitions are checked, additively synced, and every referenced question ID is verified against the full canonical GitHub MCQ dataset.
- Existing Firebase and D1 records were not bulk modified by this code change. No Worker deployment or PR merge was performed.

### Payment policy field compatibility

The Worker now reads the policy values from `featurePolicy` when present and falls back to the legacy root-level `paymentSettings` fields (`dailyMcqLimit`, `freeTestIds`, `freePapersEnabled`, `adsEnabled`, `premiumCoursesEnabled`) when a nested value is absent. The admin settings response uses the same fallback. This is based on the observed Firestore document shape; no live payment configuration was edited.

