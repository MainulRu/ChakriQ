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

