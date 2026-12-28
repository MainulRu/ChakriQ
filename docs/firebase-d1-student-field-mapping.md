# Firebase ↔ D1 student/app field mapping (read-only discovery)

Status: D1 schemas inspected live; Firebase field audit pending authenticated execution. No sync or migration is authorized by this document.

## Verified D1 targets

| Firebase collection | D1 target | Key / payload | Status |
| --- | --- | --- | --- |
| modelTests | Not established | No corresponding table in the inspected D1 databases; inspect Worker routes before proposing one | Gap to investigate |
| modelTestSessions | chakriq-content-db.model_test_sessions | (uid,test_id); session_json; started_at, expires_at, submitted_at | Candidate; not field parity |
| modelTestAttempts | chakriq-content-db.model_test_attempts | (uid,test_id); result_json; submitted_at | Candidate; not field parity |
| modelTestAttemptSummaries | Not established | Do not assume equivalence to model_test_attempts | Gap to investigate |
| appConfig | chakriq-content-db.app_config_cache | document_id; payload_json; updated_at | Candidate; not field parity |
| practiceAttempts | chakriq-auth-otp-db.mcq_practice_attempts | id; uid; question_id; subject_id; chapter; selected_option; correct_option; is_correct; attempted_at; created_at; topic_id; subtopic_id | Candidate; not field parity |
| bookmarks | chakriq-auth-otp-db.student_bookmarks | (uid,question_id); question_text; subject_id; chapter; created_at; updated_at; is_saved | Candidate; not field parity |
| Student Progress | No direct Firestore progress target established by current audit | Recovery tables are not a replacement for authoritative progress | Gap to investigate |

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
