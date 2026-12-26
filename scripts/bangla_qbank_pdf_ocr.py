# Text-layer-first extraction with per-page OCR fallback.
#!/usr/bin/env python3
"""Text-layer-first extraction with OCR fallback for ChakriQ Bangla QBank PDF.

Creates review candidates only; never edits canonical JSON/CSV.
"""
import argparse
import csv
import json
import re
import sys
import unicodedata
from pathlib import Path

import fitz
from PIL import Image
import pytesseract

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_PDF = ROOT / "data/chapterSubjects/pdf-input/BCS_QBank_02_Bangla.pdf"
BASELINE_JSON = ROOT / "data/chapterSubjects/BCS_QBank_02_Bangla_Full.json"
OUT = ROOT / "output/bangla-qbank-pdf"

BN_DIGITS = str.maketrans("০১২৩৪৫৬৭৮৯", "0123456789")
QUESTION_NO_RE = re.compile(r"^\s*([০-৯0-9]{1,4})[.)]\s+(\S.*)$")
OPTION_MARK_RE = re.compile(r"(?<!\S)([কখগঘ])\s*[)）.ঃ:]\s*")
ANSWER_RE = re.compile(r"(?:উত্তর|সঠিক\s*উত্তর)\s*[:：\-]?\s*([কখগঘ])")


def norm(value):
    value = unicodedata.normalize("NFKC", value or "").lower().translate(BN_DIGITS)
    return re.sub(r"[\W_]+", "", value, flags=re.UNICODE)


def text_quality(value):
    """Conservative page-level test: reject absent, broken, or mostly non-Bengali text."""
    value = (value or "").strip()
    bengali = len(re.findall(r"[\u0980-\u09FF]", value))
    visible = len(re.findall(r"\S", value))
    replacement = value.count("\ufffd")
    ratio = bengali / max(visible, 1)
    usable = len(value) >= 120 and bengali >= 45 and ratio >= 0.12 and replacement == 0
    return {
        "usable": usable,
        "characters": len(value),
        "bengali_characters": bengali,
        "bengali_ratio": round(ratio, 4),
        "replacement_characters": replacement,
    }


def extract_page_text(page, force_ocr=False):
    # Compare normal and geometry-sorted text extraction; keep the version with
    # the stronger Bengali-text quality score.
    candidates = []
    if not force_ocr:
        for sort in (False, True):
            candidate = page.get_text("text", sort=sort).strip()
            score = text_quality(candidate)
            candidates.append((score, candidate, sort))
        candidates.sort(key=lambda item: (
            item[0]["usable"], item[0]["bengali_characters"],
            item[0]["characters"]
        ), reverse=True)
        score, value, sort_used = candidates[0]
        if score["usable"]:
            return value, "text_layer", score, sort_used

    # OCR is used only when the embedded text is absent or fails quality checks.
    pix = page.get_pixmap(matrix=fitz.Matrix(300 / 72, 300 / 72), alpha=False)
    image = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
    value = pytesseract.image_to_string(
        image, lang="ben+eng", config="--oem 1 --psm 6"
    ).replace("\x0c", "").strip()
    score = text_quality(value)
    return value, "ocr_fallback", score, None


def split_options(lines):
    opts = {}
    first_option_line = None
    for line_index, line in enumerate(lines):
        matches = list(OPTION_MARK_RE.finditer(line))
        if not matches:
            continue
        if first_option_line is None:
            first_option_line = line_index
        for i, match in enumerate(matches):
            label = match.group(1)
            start = match.end()
            end = matches[i + 1].start() if i + 1 < len(matches) else len(line)
            value = line[start:end].strip(" \t|")
            if value:
                opts[label] = (opts.get(label, "") + " " + value).strip()
    return opts, first_option_line


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--pdf", default=str(DEFAULT_PDF))
    ap.add_argument("--baseline", default=str(BASELINE_JSON))
    ap.add_argument("--out", default=str(OUT))
    ap.add_argument("--force-ocr", action="store_true",
                    help="Diagnostic only: bypass embedded text and OCR every page.")
    args = ap.parse_args()
    pdf_path, out_dir = Path(args.pdf), Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)
    if not pdf_path.exists():
        print(f"ERROR: PDF not found: {pdf_path}", file=sys.stderr)
        return 2

    doc = fitz.open(pdf_path)
    pages = []
    for idx, page in enumerate(doc):
        value, method, quality, sort_used = extract_page_text(page, args.force_ocr)
        pages.append({
            "page": idx + 1,
            "extraction_method": method,
            "text_layer_sort": sort_used,
            "text": value,
            "character_count": quality["characters"],
            "bengali_character_count": quality["bengali_characters"],
            "bengali_ratio": quality["bengali_ratio"],
            "needs_review": not quality["usable"],
        })
        print(
            f"{method} page {idx + 1}/{len(doc)}: "
            f"{quality['characters']} chars, "
            f"{quality['bengali_characters']} Bengali",
            flush=True,
        )

    candidates = []
    for page in pages:
        # Opening contents/overview pages are not question pages.
        if page["page"] < 7:
            continue
        lines = [x.strip() for x in page["text"].splitlines() if x.strip()]
        starts = []
        for i, line in enumerate(lines):
            match = QUESTION_NO_RE.match(line)
            if not match:
                continue
            number = int(match.group(1).translate(BN_DIGITS))
            tail = match.group(2).strip()
            if 1 <= number <= 1100 and len(re.findall(r"[\u0980-\u09FF]", tail)) >= 2:
                starts.append((i, number, tail))

        for j, (start, qno, first_line) in enumerate(starts):
            end = starts[j + 1][0] if j + 1 < len(starts) else len(lines)
            block_lines = lines[start:end]
            raw = "\n".join(block_lines)
            opts, first_option_line = split_options(block_lines)
            answer_match = ANSWER_RE.search(raw)
            if first_option_line is not None:
                question_lines = [first_line] + block_lines[1:first_option_line]
            else:
                question_lines = [first_line] + block_lines[1:]
            question = " ".join(question_lines).strip()
            question = re.sub(r"^\s*[০-৯0-9]{1,4}[.)]\s*", "", question)
            option_count = sum(bool(opts.get(key)) for key in "কখগঘ")
            if len(re.findall(r"[\u0980-\u09FF]", question)) < 5 or option_count < 2:
                continue

            complete_shape = option_count == 4 and bool(answer_match)
            reasons = []
            if option_count < 4:
                reasons.append("some_options_not_detected")
            if not answer_match:
                reasons.append("answer_not_detected")
            candidates.append({
                "page": page["page"],
                "page_extraction_method": page["extraction_method"],
                "question_number": qno,
                "question": question,
                "option_a": opts.get("ক", ""),
                "option_b": opts.get("খ", ""),
                "option_c": opts.get("গ", ""),
                "option_d": opts.get("ঘ", ""),
                "answer": answer_match.group(1) if answer_match else "",
                "explanation": "",
                "raw_block": raw,
                "extraction_status": (
                    "needs_human_verification" if complete_shape
                    else "incomplete_or_ambiguous"
                ),
                "review_reasons": reasons,
            })

    baseline_questions, baseline_count = set(), 0
    baseline_path = Path(args.baseline)
    if baseline_path.exists():
        try:
            baseline = json.loads(baseline_path.read_text(encoding="utf-8-sig"))
            baseline_count = len(baseline) if isinstance(baseline, list) else 0
            baseline_questions = {
                norm(item.get("question", ""))
                for item in baseline
                if isinstance(item, dict) and item.get("question")
            }
        except Exception as exc:
            print(f"WARNING: baseline read failed: {exc}", file=sys.stderr)

    for item in candidates:
        question_norm = norm(item["question"])
        item["matches_existing_question_text"] = bool(
            question_norm and question_norm in baseline_questions
        )

    (out_dir / "BCS_QBank_02_Bangla_Extraction_Pages.json").write_text(
        json.dumps(pages, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    page_fields = [
        "page", "extraction_method", "text_layer_sort", "character_count",
        "bengali_character_count", "bengali_ratio", "needs_review", "text"
    ]
    with (out_dir / "BCS_QBank_02_Bangla_Extraction_Pages.csv").open(
        "w", encoding="utf-8-sig", newline=""
    ) as handle:
        writer = csv.DictWriter(handle, fieldnames=page_fields)
        writer.writeheader()
        writer.writerows(pages)

    (out_dir / "BCS_QBank_02_Bangla_Extracted_Candidates.json").write_text(
        json.dumps(candidates, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    candidate_fields = [
        "page", "page_extraction_method", "question_number", "question",
        "option_a", "option_b", "option_c", "option_d", "answer",
        "explanation", "extraction_status", "review_reasons",
        "matches_existing_question_text", "raw_block"
    ]
    with (out_dir / "BCS_QBank_02_Bangla_Extracted_Candidates.csv").open(
        "w", encoding="utf-8-sig", newline=""
    ) as handle:
        writer = csv.DictWriter(handle, fieldnames=candidate_fields)
        writer.writeheader()
        for item in candidates:
            row = dict(item)
            row["review_reasons"] = "; ".join(item["review_reasons"])
            writer.writerow({key: row.get(key, "") for key in candidate_fields})

    report = {
        "pipeline_version": "text-layer-first-ocr-fallback-v1",
        "source_pdf": pdf_path.name,
        "total_pdf_pages": len(pages),
        "text_layer_pages": sum(p["extraction_method"] == "text_layer" for p in pages),
        "ocr_fallback_pages": sum(p["extraction_method"] == "ocr_fallback" for p in pages),
        "pages_needing_manual_text_review": sum(p["needs_review"] for p in pages),
        "question_candidates_detected": len(candidates),
        "candidate_complete_shape_but_unverified": sum(
            c["extraction_status"] == "needs_human_verification" for c in candidates
        ),
        "incomplete_or_ambiguous_candidates": sum(
            c["extraction_status"] != "needs_human_verification" for c in candidates
        ),
        "candidate_text_matches_in_existing_bank": sum(
            c["matches_existing_question_text"] for c in candidates
        ),
        "existing_bank_rows": baseline_count,
        "force_ocr_diagnostic": args.force_ocr,
        "canonical_json_or_csv_modified": False,
        "important": (
            "Text-layer pages pass only a conservative character-quality check; "
            "reading order and every extracted question still require PDF-page review. "
            "OCR fallback is used when the text layer is absent or fails that check."
        ),
    }
    (out_dir / "BCS_QBank_02_Bangla_Validation_Report.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
