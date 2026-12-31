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
