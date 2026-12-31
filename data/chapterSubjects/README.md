# CHAPTER PRACTICE Catalog

This directory is the canonical GitHub source for the homepage **CHAPTER PRACTICE / অধ্যায় ভিত্তিক** section.

## Source of truth

- `catalog.json` is the only catalog source for both Web and Android.
- Cloudflare D1 is not used for this section.
- The student clients load the JSON from the repository's `main` branch.
- Do not add a second catalog copy to a database or API.

## Structure

`catalog.json` contains:

- `subjects`: the eight homepage subject cards and their current display counts.
- `groups`: subject-specific groups, chapters and topics.
- Stable IDs for groups, chapters and topics.
- `questionMapping`: an explicit mapping status and question ID list for each topic.

## Mapping policy

Existing group/chapter/topic labels and descriptions have been moved from the previous homepage data without rewriting their wording. Question mappings are currently marked `not_mapped` with an empty `questionIds` list. Do not invent question IDs or infer mappings from display counts. Change a mapping to a verified status only after matching it against the canonical question records.

For subjects whose chapter/topic source data has not yet been verified, keep `catalogStatus` as `chapter-data-pending`; do not create placeholder chapters.

## Editing rules

1. Update `catalog.json` on `main`.
2. Preserve existing IDs after they are used by question mappings.
3. Keep the Web and Android renderers data-driven and visually unchanged.
4. Do not reintroduce the `/chapter-practice/catalog` API or D1 table for this section.

## Current verification boundary (2026-12-31)

- The Bangla source PDF has a separate completed-review extraction of 1,021 questions and a separate 8-chapter / 44-topic PDF mapping. Those records do not themselves contain canonical ChakriQ question IDs.
- The canonical BCS dataset provides a 10-subject taxonomy, not chapter/topic assignments. The current 5,314 records in `data/bcs_db/dataset/universal_admin_questions.json` are draft records and have empty `chapterId`, `chapterIds`, `topicName`, and `topicIds` fields.
- Therefore, do not copy PDF sequence numbers, question numbers, or temporary extraction row IDs into `questionMapping.questionIds`. First match each extracted question to a canonical record using question text, options, answer, and exam history; send ambiguous or conflicting matches to manual review.
- The remaining six homepage subjects have source PDFs in `pdf-input/`, but their chapter/topic structures have not yet been extracted and independently verified. Keep their `catalogStatus` as `chapter-data-pending` until that work is complete.
- Do not change the existing homepage taxonomy or populate guessed topic mappings merely to mark the work complete.

## Verified Bangla canonical question mapping (2026-12-31)

A conservative exact-match pass was run against the 1,021 extracted PDF question blocks and the 1,003 Bangla records in `data/bcs_db/dataset/universal_admin_questions.json`.

- 79 records passed all three checks: exact normalized question text, all four option texts, and identical answer letter.
- 24 records had an exact question-text candidate but an option and/or answer conflict; they were excluded.
- 4 records had multiple canonical candidates; they were excluded.
- 914 source questions had no exact normalized question-text candidate.
- No canonical question record was edited. The 79 verified IDs are stored in this catalog's `questionMapping.questionIds` on the matching existing catalog nodes, and the row-by-row evidence is in `bangla-completed-review/canonical-topic-mapping.json`.
- The PDF's 44 topic headings are not identical to the existing homepage taxonomy. The 79 accepted records were attached only to the closest existing node where the relationship was direct: 19 to `bn-chapter-2-1`, 52 to `bn-chapter-2-3`, and 8 to `bn-topic-1-2-1`. No other topic was force-mapped.
- These are partial source mappings, not a claim that all 1,021 questions are imported or that the homepage topic taxonomy has been fully covered.

The remaining English, general knowledge, mathematics, science, computer, mental ability, and other subject PDF contents still require page-level TOC extraction and validation. The PDFs are present in `pdf-input/`, but their chapter/topic outlines have not yet been independently verified; their catalog status must remain pending until that review is completed.


## Manual review queue (2026-12-31)

- `bangla-completed-review/manual-review-candidates.json` contains the 24 exact-question-text candidates with option/answer conflicts and the 4 source questions with multiple canonical candidates.
- Each record includes the extracted source question and its canonical candidate record(s), including options, answer, explanation, and available exam history.
- All 28 items remain `pending_human`. This file is a review aid only; it does not alter question records or authorize adding any candidate to `catalog.json`.
- After manual verification, update the canonical mapping evidence first, then update only the matching catalog node's `questionMapping.questionIds`.

### Candidate recommendations update (2026-12-31)

The manual review queue now includes a `reviewAssessment` for every item. Four ambiguous items have a suggested canonical candidate based on a unique matching BCS exam number (29th, 24th, 22nd, and 16th BCS). These are suggestions only: all 28 items remain `pending_human`, and `canonical-topic-mapping.json` and `catalog.json` are unchanged. For conflict items, the assessment highlights whether exam number and answer letter agree while still requiring option-level human verification.
