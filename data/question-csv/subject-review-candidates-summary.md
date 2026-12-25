# Subject review candidate CSVs

Generated from the existing PDF-derived question draft JSON files on the main branch. These are review candidates only; original draft CSV/JSON files and source PDFs were not overwritten.

- Questions retained: 1,433 across 13 exams.
- Questions marked `বিষয় শনাক্ত হয়নি` / requiring manual review: 823.
- Questions assigned a tentative subject by keyword evidence: 610.
- Candidate rows are sorted by numeric question number (stable order for ties).
- `previous_subject` preserves the earlier label.
- `subject_evidence`, `subject_confidence`, and `subject_review_required` explain the new candidate label.

| Exam | Rows | Manual review |
|---|---:|---:|
| 10th BCS | 100 | 48 |
| 11th BCS | 97 | 60 |
| 12th BCS | 99 | 56 |
| 13th BCS | 100 | 63 |
| 14th BCS | 100 | 56 |
| 15th BCS | 100 | 53 |
| 16th BCS | 99 | 56 |
| 17th BCS | 99 | 63 |
| 18th BCS | 100 | 70 |
| 19th BCS | 50 | 21 |
| 20th BCS | 97 | 60 |
| 46th BCS | 195 | 105 |
| 47th BCS | 197 | 112 |

These candidates were generated from the repository's existing extracted question JSON, not by running OCR again against the source PDFs. Therefore OCR/text extraction defects remain unchanged and must be audited separately before importing into the live question bank.

The separate `data/source-papers/46th-bcs-2024/46th-bcs-2024-draft.csv` dataset (2,356 records) was intentionally left untouched.
