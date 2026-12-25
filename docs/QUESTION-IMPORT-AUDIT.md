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


## PDF-to-CSV subject detection history (2026-12-26)

This section records the read-only investigation comparing the earlier subject-assignment implementation with the later classifier changes. No extraction code was changed as part of this investigation.

### Commit history and behavior

1. **`857a2e7` — Add subject classification to all PDF question exports (2026-12-22).**
   - Added `extract_subject_distribution(raw_text)`, which looks for a heading similar to “বিষয় অনুযায়ী প্রশ্ন” and reads subject/count rows such as “বাংলা ২৬টি”.
   - Added `assign_subjects(...)` that assigned each subject to a consecutive slice of parsed questions, but only when the sum of the listed subject counts exactly matched the number of parsed questions.
   - If the count total did not match, every question was assigned the placeholder `বিষয় শনাক্ত হয়নি`.
   - Important limitation: this implementation assumed the paper's questions were arranged in the same consecutive subject order as the summary counts. A subject/count summary alone does not prove that question order.

2. **`1c2482b` — Fix positional subject assignment in PDF extraction (2026-12-25).**
   - Replaced the positional assignment approach because subject/count summaries describe totals, not necessarily the order of questions in the paper.
   - Added question-level subject rules and `classify_question_subject(question)`, examining the question and its four options for subject clues.
   - Ambiguous or weak matches were intentionally left as `বিষয় শনাক্ত হয়নি` for review rather than guessed.

3. **`5e516a8` and subsequent commits (2026-12-25).**
   - Replaced fragile regular-expression rule definitions with a keyword-based classifier.
   - Follow-up commits refined classification and reduced false positives:
     - `79c3925`: prevent substring false positives in Bangla subject detection.
     - `fdd8c60`: improve conservative question subject classification.
     - `5917b25`: correct English literature classifier keyword.
   - These changes favor conservative classification; questions without sufficiently strong keyword evidence can remain unclassified.

### Why the 19th and 20th BCS results differ

- The extracted source text for both papers contains a “বিষয় অনুযায়ী প্রশ্ন” summary, but the actual question sequence is mixed across subjects. For example, the 19th BCS starts with questions about livestock, Bangladesh geography and the World Bank; the 20th starts with Bangla grammar/language questions. The summary counts therefore cannot safely be applied as consecutive blocks.
- The current classifier is question-level and keyword-based. It can miss questions when OCR splits words or when a question does not contain one of the configured subject clues.
- The 19th and 20th extraction reports show `subject_detection: question_level_keyword_classifier_with_manual_review`. Their `questions_with_subject` values are 29/50 and 37/97 respectively. The reports' subject-distribution totals should not be treated as per-question assignments.
- The user reports that the 48th BCS conversion successfully identified subjects. The exact 48th BCS PDF and its generated output were not present in the inspected `data/source-papers` and `data/question-csv` paths during this investigation, so the precise 48th run and its input layout have not yet been independently reproduced. Do not claim its exact detection route until its source PDF/output or workflow artifact is available.

### Recommended direction (not implemented)

- Keep question-level classification for mixed-order papers.
- Use summary-count positional assignment only when the PDF itself provides reliable evidence that questions are grouped consecutively by subject; matching totals alone is insufficient.
- Improve OCR text normalization before keyword matching (including broken Bengali word spacing), expand/test subject clues against labelled examples, and retain a manual-review fallback for uncertain questions.
- Add regression fixtures for the 48th BCS example and mixed-order 19th/20th BCS papers. Compare per-question subject labels, not only aggregate counts.
- Before changing the classifier, recover the exact 48th BCS source PDF and its corresponding CSV/report to determine which path produced the successful result.

