#!/usr/bin/env python3
"""OCR the original ChakriQ English QBank PDF into an editable DOCX.

The source PDF is authoritative. OCR output is a draft and is never used to
infer or repair question/answer content.
"""
from __future__ import annotations
import argparse
import json
import statistics
from pathlib import Path
import fitz
import pytesseract
from pytesseract import Output
from docx import Document
from docx.shared import Inches, Pt
from PIL import Image

PDF = Path("data/chapterSubjects/pdf-input/BCS_QBank_01_English.pdf")
OUT_DIR = Path("data/chapterSubjects/docx-output")

def ocr_page(page, dpi: int):
    pix = page.get_pixmap(matrix=fitz.Matrix(dpi / 72, dpi / 72), alpha=False)
    image = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
    data = pytesseract.image_to_data(
        image, lang="ben+eng", config="--oem 1 --psm 3", output_type=Output.DICT
    )
    lines = {}
    confidences = []
    for i, raw in enumerate(data["text"]):
        word = raw.strip()
        if not word:
            continue
        try:
            conf = float(data["conf"][i])
        except (TypeError, ValueError):
            conf = -1
        if conf >= 0:
            confidences.append(conf)
        key = (data["block_num"][i], data["par_num"][i], data["line_num"][i])
        lines.setdefault(key, []).append(word)
    text_lines = [" ".join(words) for _, words in sorted(lines.items()) if words]
    return text_lines, confidences

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--limit", type=int, default=10, help="number of initial PDF pages to OCR; use 0 for all")
    parser.add_argument("--dpi", type=int, default=300)
    args = parser.parse_args()
    if not PDF.is_file():
        raise SystemExit(f"Source PDF not found: {PDF}")
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    pdf = fitz.open(PDF)
    total = len(pdf)
    count = min(args.limit, total) if args.limit > 0 else total
    doc = Document()
    section = doc.sections[0]
    section.top_margin = Inches(0.55)
    section.bottom_margin = Inches(0.55)
    section.left_margin = Inches(0.65)
    section.right_margin = Inches(0.65)
    normal = doc.styles["Normal"]
    normal.font.name = "Noto Sans Bengali"
    normal.font.size = Pt(10)
    doc.add_heading("BCS Question Bank — English (OCR draft)", level=0)
    doc.add_paragraph("OCR converted from original PDF. Check every question, option, answer and explanation against the source PDF.")
    doc.add_paragraph(f"Source: {PDF.as_posix()} | OCR: Bengali + English | DPI: {args.dpi}")
    page_stats = []
    all_conf = []
    for idx in range(count):
        if idx:
            doc.add_page_break()
        doc.add_heading(f"Source PDF page {idx + 1}", level=2)
        lines, conf = ocr_page(pdf[idx], args.dpi)
        for line in lines:
            p = doc.add_paragraph(line)
            p.paragraph_format.space_after = Pt(3)
        all_conf.extend(conf)
        page_stats.append({
            "page": idx + 1,
            "ocr_lines": len(lines),
            "ocr_words": sum(len(x.split()) for x in lines),
            "mean_confidence": round(statistics.mean(conf), 2) if conf else None,
            "low_confidence_words": sum(1 for x in conf if x < 60),
        })
    suffix = f"-OCR-test-{count}-pages" if args.limit > 0 else "-OCR"
    out = OUT_DIR / f"BCS_QBank_01_English{suffix}.docx"
    report_path = OUT_DIR / f"BCS_QBank_01_English{suffix}-report.json"
    doc.save(out)
    report = {
        "source_pdf": PDF.as_posix(),
        "output_docx": out.as_posix(),
        "pdf_total_pages": total,
        "pages_ocr_processed": count,
        "dpi": args.dpi,
        "languages": "ben+eng",
        "mean_word_confidence": round(statistics.mean(all_conf), 2) if all_conf else None,
        "page_stats": page_stats,
        "status": "test_10_pages_only" if args.limit > 0 else "full_ocr_draft",
        "warning": "OCR is not guaranteed accurate. Do not publish or correct MCQ data from this DOCX without checking the original PDF page by page. Low-confidence text requires manual review."
    }
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({k: report[k] for k in ("pdf_total_pages","pages_ocr_processed","dpi","languages","mean_word_confidence","output_docx")}, ensure_ascii=False))

if __name__ == "__main__":
    main()
