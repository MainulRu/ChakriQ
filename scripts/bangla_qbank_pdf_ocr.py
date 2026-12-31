#!/usr/bin/env python3
"""Text-layer-first Bangla PDF extraction with quality-gated OCR fallback.

Creates review-only JSON/CSV under data/input-pdf/output by default.
Never edits the canonical question bank.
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
OUT = ROOT / "data/chapterSubjects/extracted"

BN_DIGITS = str.maketrans("০১২৩৪৫৬৭৮৯", "0123456789")
QUESTION_NO_RE = re.compile(r"^\s*([০-৯0-9]{1,4})\s*[.)।:]\s*(.*)$")
OPTION_MARK_RE = re.compile(r"(?<!\S)([কখগঘ])\s*[)）.।ঃ:]\s*")
ANSWER_RE = re.compile(r"(?:উত্তর|সঠিক\s*উত্তর)\s*[:：\-।]?\s*([কখগঘ])")


def normalize_text(value):
    value = unicodedata.normalize("NFC", value or "")
    value = value.replace("\u00a0", " ").replace("\u200c", "").replace("\u200d", "")
    return value


def text_quality(value, page_number=1):
    """Score actual Bangla words and PDF text integrity, not character count alone."""
    value = normalize_text(value).strip()
    visible = len(re.findall(r"\S", value))
    bengali = len(re.findall(r"[\u0980-\u09FF]", value))
    words = re.findall(r"[\u0980-\u09FF]{2,}", value)
    private_use = sum(1 for ch in value if unicodedata.category(ch) == "Co")
    unassigned = sum(1 for ch in value if unicodedata.category(ch) == "Cn")
    replacement = value.count("\ufffd")
    # Detect broken ToUnicode maps that insert Latin glyphs into Bengali words.
    suspicious_glyphs = len(re.findall(r"[<>ǟǏŪ²]", value))
    mixed_script_joins = len(re.findall(
        r"[\u0980-\u09FF][A-Za-z<>ǟǏŪ²]|[A-Za-z<>ǟǏŪ²][\u0980-\u09FF]", value
    ))
    controls = sum(
        1 for ch in value
        if unicodedata.category(ch) == "Cc" and ch not in "\n\r\t"
    )
    mojibake_markers = sum(value.count(x) for x in (
        "Ã", "Â", "â€", "ï¿½", "ðŸ", "�"
    ))
    ratio = bengali / max(visible, 1)
    numbered = len(re.findall(
        r"(?m)^\s*[০-৯0-9]{1,4}\s*[.)।:]\s*\S", value
    ))
    option_marks = len(OPTION_MARK_RE.findall(value))
    glyph_map_corruption = (
        suspicious_glyphs >= 8
        or mixed_script_joins >= max(5, int(bengali * 0.012))
    )
    corruption = private_use + unassigned + replacement + controls + mojibake_markers
    # Continuation and contents pages may not contain question/option markers.
    structural_ok = page_number < 7 or numbered > 0 or option_marks >= 2
    usable = (
        len(value) >= 100 and bengali >= 35 and ratio >= 0.12
        and len(words) >= 5 and corruption == 0 and not glyph_map_corruption
    )
    score = (
        bengali * 2 + len(words) * 8 + numbered * 35 + option_marks * 12
        - corruption * 100 - max(0, visible - bengali * 8) * 0.15
    )
    return {
        "usable": usable, "score": round(score, 2),
        "characters": len(value), "visible_characters": visible,
        "bengali_characters": bengali, "bengali_words": len(words),
        "bengali_ratio": round(ratio, 4), "numbered_question_markers": numbered,
        "option_markers": option_marks, "private_use_characters": private_use,
        "replacement_characters": replacement, "mojibake_markers": mojibake_markers,
        "corruption_indicators": corruption, "structural_check_passed": structural_ok,
        "suspicious_glyphs": suspicious_glyphs,
        "mixed_script_joins": mixed_script_joins,
        "glyph_map_corruption_detected": glyph_map_corruption,
    }


def block_order_text(page):
    """Rebuild text by visual block order as a third extraction candidate."""
    blocks = [b for b in page.get_text("blocks") if len(b) >= 5 and str(b[4]).strip()]
    blocks.sort(key=lambda b: (round(b[1], 1), round(b[0], 1)))
    return "\n".join(str(b[4]).strip() for b in blocks)


def extract_text_layer_candidates(page):
    variants = [
        ("plain", page.get_text("text", sort=False)),
        ("sorted", page.get_text("text", sort=True)),
        ("visual_blocks", block_order_text(page)),
    ]
    evaluated = []
    for method, value in variants:
        value = normalize_text(value)
        quality = text_quality(value, page.number + 1)
        evaluated.append((quality, value, method))
    evaluated.sort(key=lambda x: (x[0]["usable"], x[0]["score"]), reverse=True)
    return evaluated


def run_ocr(page):
    pix = page.get_pixmap(matrix=fitz.Matrix(300 / 72, 300 / 72), alpha=False)
    image = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
    # Try multiple page segmentation modes and score Bengali text integrity.
    from PIL import ImageOps, ImageEnhance
    image = ImageOps.grayscale(image)
    image = ImageOps.autocontrast(image)
    image = ImageEnhance.Contrast(image).enhance(1.35)
    evaluated = []
    for psm in (3, 4, 6, 11):
        value = pytesseract.image_to_string(
            image, lang="ben+eng", config=f"--oem 1 --psm {psm}"
        ).replace("\x0c", "").strip()
        quality = text_quality(value, page.number + 1)
        evaluated.append((quality, value, f"tesseract_psm_{psm}"))
    evaluated.sort(key=lambda x: (x[0]["usable"], x[0]["score"]), reverse=True)
    return evaluated[0]


def extract_page_text(page, force_ocr=False):
    layer_candidates = [] if force_ocr else extract_text_layer_candidates(page)
    if layer_candidates:
        quality, value, method = layer_candidates[0]
        if quality["usable"]:
            return value, "text_layer", method, quality
    quality, value, method = run_ocr(page)
    return value, "ocr_fallback", method, quality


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
    mapped_dir = ROOT / "data/chapterSubjects/mapped"
    validated_dir = ROOT / "data/chapterSubjects/validated"
    output_dir = ROOT / "data/chapterSubjects/output"
    for folder in (out_dir, mapped_dir, validated_dir, output_dir):
        folder.mkdir(parents=True, exist_ok=True)
    if not pdf_path.exists():
        print(f"ERROR: PDF not found: {pdf_path}", file=sys.stderr)
        return 2

    doc = fitz.open(pdf_path)
    pages = []
    for idx, page in enumerate(doc):
        value, method, variant, quality = extract_page_text(page, args.force_ocr)
        pages.append({
            "page": idx + 1, "extraction_method": method,
            "text_layer_variant": variant, "text": value,
            **{k: v for k, v in quality.items() if k != "score"},
            "quality_score": quality["score"],
            "needs_review": not quality["usable"],
        })
        print(
            f"{method} page {idx + 1}/{len(doc)} ({variant}): "
            f"{quality['characters']} chars, {quality['bengali_words']} Bangla words, "
            f"{quality['numbered_question_markers']} question markers, "
            f"{quality['option_markers']} option markers",
            flush=True,
        )

    candidates = []
    for page in pages:
        if page["page"] < 7:
            continue
        lines = [x.strip() for x in page["text"].splitlines() if x.strip()]
        starts = []
        i = 0
        while i < len(lines):
            match = QUESTION_NO_RE.match(lines[i])
            if match:
                number = int(match.group(1).translate(BN_DIGITS))
                tail = match.group(2).strip()
                if not tail and i + 1 < len(lines):
                    tail = lines[i + 1].strip()
                if 1 <= number <= 1100 and len(re.findall(r"[\u0980-\u09FF]", tail)) >= 2:
                    starts.append((i, number, tail))
            i += 1

        for j, (start, qno, first_line) in enumerate(starts):
            end = starts[j + 1][0] if j + 1 < len(starts) else len(lines)
            block_lines = lines[start:end]
            raw = "\n".join(block_lines)
            opts, first_option_line = split_options(block_lines)
            answer_match = ANSWER_RE.search(raw)
            question_lines = [first_line]
            if first_option_line is None:
                question_lines.extend(block_lines[1:])
            else:
                question_lines.extend(block_lines[1:first_option_line])
            question = " ".join(question_lines).strip()
            question = re.sub(r"^\s*[০-৯0-9]{1,4}\s*[.)।:]\s*", "", question)
            option_count = sum(bool(opts.get(key)) for key in "কখগঘ")
            if len(re.findall(r"[\u0980-\u09FF]", question)) < 5 or option_count < 2:
                continue
            reasons = []
            if option_count < 4:
                reasons.append("some_options_not_detected")
            if not answer_match:
                reasons.append("answer_not_detected")
            candidates.append({
                "page": page["page"], "page_extraction_method": page["extraction_method"],
                "text_layer_variant": page["text_layer_variant"],
                "question_number": qno, "question": question,
                "option_a": opts.get("ক", ""), "option_b": opts.get("খ", ""),
                "option_c": opts.get("গ", ""), "option_d": opts.get("ঘ", ""),
                "answer": answer_match.group(1) if answer_match else "",
                "explanation": "", "raw_block": raw,
                "extraction_status": "needs_human_verification" if option_count == 4 and answer_match
                                     else "incomplete_or_ambiguous",
                "review_reasons": reasons,
            })

    baseline_questions, baseline_count = set(), 0
    baseline_path = Path(args.baseline)
    if baseline_path.exists():
        try:
            baseline = json.loads(baseline_path.read_text(encoding="utf-8-sig"))
            baseline_count = len(baseline) if isinstance(baseline, list) else 0
            baseline_questions = {
                re.sub(r"[^\w]", "", unicodedata.normalize("NFC", item.get("question", "")).lower())
                for item in baseline if isinstance(item, dict) and item.get("question")
            }
        except Exception as exc:
            print(f"WARNING: baseline read failed: {exc}", file=sys.stderr)

    for item in candidates:
        key = re.sub(r"[^\w]", "", unicodedata.normalize("NFC", item["question"]).lower())
        item["matches_existing_question_text"] = bool(key and key in baseline_questions)

    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "BCS_QBank_02_Bangla_Extraction_Pages.json").write_text(
        json.dumps(pages, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    page_fields = [
        "page", "extraction_method", "text_layer_variant", "characters",
        "visible_characters", "bengali_characters", "bengali_words", "bengali_ratio",
        "numbered_question_markers", "option_markers", "private_use_characters",
        "replacement_characters", "mojibake_markers", "corruption_indicators",
        "usable", "structural_check_passed", "suspicious_glyphs", "mixed_script_joins",
        "glyph_map_corruption_detected", "quality_score", "needs_review", "text"
    ]
    with (out_dir / "BCS_QBank_02_Bangla_Extraction_Pages.csv").open(
        "w", encoding="utf-8-sig", newline=""
    ) as handle:
        writer = csv.DictWriter(handle, fieldnames=page_fields)
        writer.writeheader()
        writer.writerows(pages)

    (mapped_dir / "BCS_QBank_02_Bangla_Extracted_Candidates.json").write_text(
        json.dumps(candidates, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    candidate_fields = [
        "page", "page_extraction_method", "text_layer_variant", "question_number",
        "question", "option_a", "option_b", "option_c", "option_d", "answer",
        "explanation", "extraction_status", "review_reasons",
        "matches_existing_question_text", "raw_block"
    ]
    with (mapped_dir / "BCS_QBank_02_Bangla_Extracted_Candidates.csv").open(
        "w", encoding="utf-8-sig", newline=""
    ) as handle:
        writer = csv.DictWriter(handle, fieldnames=candidate_fields)
        writer.writeheader()
        for item in candidates:
            row = dict(item)
            row["review_reasons"] = "; ".join(item["review_reasons"])
            writer.writerow({key: row.get(key, "") for key in candidate_fields})

    report = {
        "pipeline_version": "hybrid-glyph-map-aware-ocr-v3",
        "source_pdf": pdf_path.name, "output_directory": str(out_dir),
        "total_pdf_pages": len(pages),
        "text_layer_pages": sum(p["extraction_method"] == "text_layer" for p in pages),
        "ocr_fallback_pages": sum(p["extraction_method"] == "ocr_fallback" for p in pages),
        "pages_with_detected_glyph_map_corruption": sum(
            p.get("glyph_map_corruption_detected", False) for p in pages
        ),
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
            "Text-layer pages with suspicious mixed-script glyph mapping are sent to OCR. "
            "OCR tries PSM 3, 4, 6 and 11 after grayscale/autocontrast preprocessing. "
            "This is review-only output: extracted text and candidates must be checked "
            "against source pages before import. The parser is conservative and does not "
            "guarantee completeness."
        ),
    }
    (validated_dir / "validation-report.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    # Review-only handoff files. No Catalog IDs are guessed and no live DB is touched.
    (output_dir / "questions.json").write_text(
        json.dumps(candidates, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    (output_dir / "chapter-topic-mapping.json").write_text(
        json.dumps({
            "status": "pending_catalog_mapping",
            "source_pdf": pdf_path.name,
            "chapters": [],
            "topics": [],
            "note": "Populate only after OCR text is verified and matched to real ChakriQ Catalog IDs."
        }, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
