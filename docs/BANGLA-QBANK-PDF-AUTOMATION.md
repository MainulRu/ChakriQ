# Bangla QBank PDF Extraction — Manual Review

This workflow runs only on `feature/bangla-qbank-pdf-automation`.

## Source PDF

The current source PDF is read from:

`data/chapterSubjects/pdf-input/BCS_QBank_02_Bangla.pdf`

Upload/replace the PDF on the automation branch. A push to this PDF path starts GitHub Actions automatically. You can also run it manually from **Actions → Bangla QBank PDF Extraction → Run workflow**.

## Output location

The workflow creates all generated files under this path in its checked-out automation-branch workspace:

`data/input-pdf/output/`

The same folder is uploaded as the downloadable Actions artifact. Files include:
- `BCS_QBank_02_Bangla_Extraction_Pages.json` and `.csv`
- `BCS_QBank_02_Bangla_Extracted_Candidates.json` and `.csv`
- `BCS_QBank_02_Bangla_Validation_Report.json`

The workflow does not automatically commit generated output files. Download, inspect, and manually commit only verified files if desired.

## Extraction logic

1. Try embedded PDF text in normal order, sorted order, and visual-block order.
2. Score Bengali words, Unicode corruption, question-number markers, and option markers.
3. If the embedded text fails those checks, run Bengali+English Tesseract OCR for that page and compare two page-segmentation modes.
4. Extracted questions remain review candidates, not publish-ready records.

## Safety

- Runs only on `feature/bangla-qbank-pdf-automation`.
- Read-only repository permissions.
- Does not commit, push, or overwrite any source file.
- Does not modify canonical question-bank JSON/CSV.
- Every candidate must be checked against the exact PDF page before import.
