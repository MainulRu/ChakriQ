# Question Import System — Code Audit

Audit scope: Admin Web import code, Student Web/Android question loading, Firestore rules and indexes on the `main` branch.

## Existing implementation found
- Manual MCQ entry.
- CSV/XLS/XLSX bulk import and downloadable template.
- PDF text extraction and scanned-image OCR.
- AI Smart Import preview and editable structured question rows.
- Exam metadata form (exam name, year, stage, set, date, source, notes).
- Draft/review/publish controls.
- Separate answer storage in `questionAnswers`.
- Student subject/chapter practice, answer checking, previous-exam grouping and model tests.
- Student Web and Android use the same question-bank logic, with separate asset files.

## Defects / gaps found
1. Exam metadata had no fixed category ID for BCS, Primary, NTRCA, Bank and Ministry/Directorate.
2. Source metadata was only a free-text source label; source title, URL, rights/permission reference and reviewer verification were not mandatory.
3. AI answer provenance/confidence was retained, but there was no hard publication gate for human verification and reuse rights.
4. Student question loader fetched only the first 500 published documents, silently excluding later questions.
5. Chapter practice loaded a global question set and filtered locally, causing unnecessary reads as the bank grows.
6. Review queue is limited to the first 100 draft/review documents and needs cursor pagination for a large backlog.
7. Duplicate matching is best-effort normalized text matching; it can flag near-identical questions and cannot establish legal provenance.

## CSV import code audit (2026-12-26)

Scope: Current `admin/web/app.js` CSV normalization, validation, duplicate detection, bulk save and exam-history merge logic. This was a read-only audit; **no application code was changed**.

### Confirmed behavior
- The `valid(q)` check requires a non-empty subject, chapter and question, all four options, and a correct-option key of A/B/C/D.
- The literal placeholder subject `বিষয় শনাক্ত হয়নি` is non-empty, so it passes the current subject validation. Such rows can therefore be imported under that placeholder unless reviewed or rejected separately.
- Duplicate identity is built from normalized question text plus all four normalized options (A-D), and the lookup is scoped to the same `subjectId`.
- As a result, the same question with changed options may not be detected as a duplicate; a matching question assigned to a different subject is also outside the current duplicate lookup.
- When an existing question matches and exam metadata is available, the importer merges the exam appearance/history. It updates exam-history-related fields (`examAppearances`, `exam`, and `examCategory`) without replacing the existing question text, options, answer key or explanation.
- New questions are written to the `questions` collection and their answer data to `questionAnswers`, using batched writes.
- The PDF extraction script can emit `বিষয় শনাক্ত হয়নি` when it cannot classify a question. Its subject-distribution summary is not a safe way to infer each question's subject because the summary counts do not represent question order.

### Risks and follow-up
1. Add an explicit import validation/review rule for placeholder or unrecognized subjects before saving/publishing.
2. Consider broader duplicate detection for changed options and cross-subject matches, but design it carefully to avoid false-positive merges.
3. Preserve the current rule that a matched existing question's original content and answer remain unchanged when only exam history is being added.
4. Test CSVs containing blank subjects, placeholder subjects, changed options, cross-subject repeated questions, repeated rows within one file, and multiple exam appearances before changing import behavior.

## Changes made in this implementation pass
- Added fixed Exam Category choices and source/rights fields to Admin Exam-wise import metadata.
- New question documents now retain `examCategory`, `sourceMetadata` and a default `verificationStatus: pending`.
- Added an explicit human-verification action. Publishing checks the verification state, source metadata, accepted rights status and separate answer key.
- Firestore create/update rules reject publishing without verified status and an accepted rights value.
- Student Web/Android question reads now use 1,000-document cursor pages; chapter practice requests are scoped by subject and chapter.
- Previous-exam grouping now includes exam category.
- Added Firestore composite indexes for paginated student question queries.

## Not yet verified / operational dependencies
- Firestore rules and indexes must be deployed to Firebase; GitHub commits do not deploy them by themselves.
- No live Firebase dataset was available to run a real 10k-question benchmark or inspect existing production question counts.
- No Android APK build/install or physical-device test has been run in this pass.
- No BCS past-paper batch was imported: the public BPSC portal does not provide a confirmed comprehensive official past-paper/answer-key archive in the reviewed evidence. Third-party pages are leads only; redistribution rights have not been established. Import only a paper the project owns, has licensed, or can lawfully redistribute.
- BCS batch acceptance criteria: source provenance, documented reuse rights, answer-key check, independent reviewer, duplicate check, preview, then publish.

## Performance test plan
Run against a non-production test project or isolated test collection:
- 1k, 5k and 10k published questions, distributed across categories, subjects and chapters.
- Measure cold/warm load time, documents read, page count, memory use and Android scroll/navigation responsiveness.
- Verify that questions after document 1,000 remain reachable and no duplicate/missing records appear across cursor boundaries.
- Verify previous-exam grouping when questions have multiple exam appearances.
- Test with a low-memory Android device and a throttled network.
