# BCS DB Audit — ChakriQ

**Status:** Reference audit retained. `data/bcs_db/` is the trusted, tested source for BCS taxonomy and question mapping (10th–50th BCS; 41 JSON files).

## Confirmed
- Each JSON has `exam`, a 10-entry `taxonomy`, and `questions` with `subject_id`, `subject_en`, and `subject_bn`.
- Question subject IDs were checked against the corresponding file taxonomy; no orphan IDs were found.
- Preserve the canonical taxonomy IDs and labels from these JSON files.

## Integration findings
- Admin Subject Master is Firestore `subjects`, not `terms`. Live collection contents have not been verified.
- Static `adminSubjectLabels` does not fully match the 10 canonical BCS subjects.
- PDF extraction currently does not use `bcs_db` for question-level reference matching.
- Smart Import accepts any non-empty subject (including `বিষয় শনাক্ত হয়নি`). Duplicate matching is normalized question text within the same subject; an existing match keeps its original question/answer/explanation and updates exam history.

## Recommended import flow
1. Match by exam + question number + normalized question text; use the canonical BCS subject ID on a match.
2. If unmatched, use positional mapping only when the PDF clearly confirms subject-grouped order.
3. Otherwise use keyword classification; uncertain cases go to manual review.
4. Keep the existing Firestore `questions` collection and app-compatible `subjectId`. Add separate canonical BCS subject fields, exam-history data, and import-batch metadata.
5. Default imports to Draft/review unless direct publishing is explicitly requested.

## Before implementation
Inspect the exact JSON field shapes and current Firestore question document schema. Do not assume source keys or publication fields. Do not create a separate student-facing question bank.

## Resume phrase

**“BCS DB Audit থেকে কাজ শুরু করো।”**

When this phrase is used, resume from this audit: treat `data/bcs_db/` as the trusted reference, continue with the integration findings and recommended import flow above, and inspect the relevant schemas before changing code.
