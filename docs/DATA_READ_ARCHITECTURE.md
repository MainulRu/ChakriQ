# ChakriQ — Data Read Architecture

Status: user-approved read policy; implementation and live migration not yet verified.

## Source of truth for reads

| Data | GitHub | Firebase | Cloudflare D1 |
|---|---|---|---|
| MCQ questions, options, correct answers, explanations | Yes | No | No |
| Question/explanation images | Yes | No | No |
| Subjects, chapters, topics/subtopics | Yes | No | No |
| Exam metadata, institution information, exam history | Yes | No | No |
| Model tests | No | Yes | Yes |
| App configuration | No | Yes | Yes |
| Student history | No | Yes | Yes |
| Bookmarks (দাগান) | No | Yes | Yes |
| Student progress | No | Yes | Yes |

## Implementation constraints

- GitHub is the sole MCQ content read source for admin and student applications. Use versioned datasets and cache; avoid per-question GitHub API requests.
- Firebase and D1 remain read sources for the dynamic and student-specific categories above. Read precedence, consistency and fallback policy for these categories remain to be specified; do not assume one.
- Firebase Auth remains available for authentication; authentication is separate from MCQ content reads.
- Existing MCQ records, D1 records, student data and history must not be deleted, overwritten or truncated as part of this migration.
- Before disabling any existing MCQ status reads, reconcile live Durable Object status overlays (draft/review/published) with the GitHub snapshot. Do not silently lose status changes or assume snapshot counts are live.
- Admin write/review/publish paths are separate from this read policy and require authenticated authorization. Do not expose write tokens in clients or auto-publish drafts.
- Preserve existing UI design, features and student data. Stage migration, test counts, filters, answer display and offline/cache behavior before cutover.
- No implementation, production deployment or live data migration is implied by this document.

## Suggested implementation sequence (not yet implemented)

1. Inspect current GitHub dataset and schema.
2. Reconcile live publication/review statuses with GitHub.
3. Build and validate versioned GitHub MCQ reader and cache.
4. Switch admin MCQ reads after validation; remove old MCQ reads only after reconciliation.
5. Switch student MCQ reads and verify answers, images and exam history.
6. Verify Firebase/D1 reads for dynamic and student data separately.
7. Deploy after checks and authenticated end-to-end testing.

Potential dataset partitioning by subject and a manifest is an implementation option, not a current repository fact.
