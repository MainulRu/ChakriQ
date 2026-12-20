# Question Import Workflow

## Fastest safe workflow

1. Choose exam metadata once: exam name, year, stage, set, date.
2. Upload a CSV/XLSX file containing many questions.
3. Validate required fields and Bengali Unicode.
4. Detect likely duplicates and show side-by-side comparison.
5. For matched questions, link a verified exam-history record to the existing question.
6. Send uncertain rows to review; never auto-publish OCR/AI output.
7. Bulk approve and publish reviewed questions.

## Import columns

`subject,chapter,question,option_a,option_b,option_c,option_d,correct_option,explanation,difficulty,question_number`

Keep exam metadata in the import batch so it does not need to be repeated on every row.

## Review safeguards

- Validate exactly one correct option.
- Preserve original source and page/image reference.
- Detect duplicate rows inside the same upload.
- Report row-level errors with downloadable error output.
- Do not invent exam names, years, or historical frequency.
