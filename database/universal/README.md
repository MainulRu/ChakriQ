# Universal Question Database v1

## Current import scope
The current pipeline is **BCS-only** and reads exactly the 41 JSON files in `data/bcs_db/`.
Bangla chapter-question-bank JSON/CSV sources are deliberately excluded until their data cleanup is complete.

## Dry run
```sh
node --test database/universal/*.test.mjs
node database/universal/run-dry.mjs . database/universal/output
```
The runner fails closed unless it finds exactly 41 BCS JSON files. It writes only local report artifacts:
- `summary.json`
- `records.json`
- `report.json`

## Import safety
The current importer is an in-memory dry-run engine. It does **not** write Firestore, Cloudflare D1, or source files.
Identity is a SHA-256 fingerprint of normalized question text plus the unordered four options; correct option text is checked separately. This is exact matching, not fuzzy matching.
Existing question text, options, answer, and explanation are preserved on merge. Exam history, chapter/topic links, and source references are additive. Missing/invalid content and subject conflicts go to review.
Production persistence, D1 compatibility projection, Admin review UI, and authorized import execution remain pending. No production import is enabled by this workflow.
