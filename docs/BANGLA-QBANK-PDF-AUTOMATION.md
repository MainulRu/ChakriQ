# Bangla QBank PDF OCR — Manual Review

This workflow runs only on `feature/bangla-qbank-pdf-automation`.

## Upload the source PDF

Upload the PDF to this exact path on the automation branch:

`data/chapterSubjects/pdf-input/BCS_QBank_02_Bangla.pdf`

Commit the PDF upload. That push starts GitHub Actions automatically.

You can also run it manually from **Actions → Bangla QBank PDF OCR (Manual Review) → Run workflow**.

## Download results

Open the completed workflow run and download its artifact. It contains:
- `BCS_QBank_02_Bangla_OCR_Pages.json` and `.csv`
- `BCS_QBank_02_Bangla_Extracted_Candidates.json` and `.csv`
- `BCS_QBank_02_Bangla_Validation_Report.json`

## Safety

- The workflow has read-only repository permissions.
- It does not commit, push, or overwrite any source file.
- It does not modify the canonical `BCS_QBank_02_Bangla_Full.json` or `.csv`.
- OCR candidates are unverified. Confirm every question against its exact PDF page before importing.
- The PDF has a complex/custom text layer and reading order may be unreliable; OCR and candidate parsing are deliberately conservative.
