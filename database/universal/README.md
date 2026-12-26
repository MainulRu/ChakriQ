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

## Persistence and review workflow
- `d1-migration.sql` creates isolated `universal_*` tables only.
- `d1-adapter.mjs` accepts exactly 41 `data/bcs_db/*.json` source paths.
- `review-service.mjs` provides admin-authorized, paginated review listing and approve/dismiss operations.
- Approval requires a corrected question with a non-empty stem, all four options, a valid answer key, and a subject ID. Approved records enter as drafts; the service never publishes automatically.
- Review decisions use the isolated universal tables and do not write legacy `content_questions` or `dashboard_question_items`.

The review service is a tested persistence/service layer, **not yet connected to the Worker routes or Admin web UI**. The adapter is not wired to the Worker or invoked by the dry-run workflow. A production import gate, compatibility projection, live API integration, and UI remain pending. No production import is enabled.

## Merge safety
The dry-run matcher preserves canonical question text, options, answer, and explanation while preparing additive exam-history and source links. Do not execute the D1 adapter against production until its persistence merge behavior has been verified against pre-existing question IDs and duplicate identity hashes.
