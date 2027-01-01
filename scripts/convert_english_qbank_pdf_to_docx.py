#!/usr/bin/env python3
"""Convert the ChakriQ English question-bank PDF to an editable DOCX.

Text-layer pages are extracted as editable paragraphs. Image-only pages use
English Tesseract OCR. Source page boundaries are retained for easier checking.
No question/answer content is inferred or corrected by this converter.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

import fitz
import pytesseract
from docx import Document
from docx.enum.text import WD_BREAK
from docx.shared import Inches, Pt
from PIL import Image


PDF = Path("data/chapterSubjects/pdf-input/BCS_QBank_01_English.pdf")
OUT = Path("data/chapterSubjects/docx-output/BCS_QBank_01_English.docx")
REPORT = Path("data/chapterSubjects/docx-output/BCS_QBank_01_English-conversion-report.json")


def clean_text(value: str) -> str:
    value = value.replace("\x00", "")
    return re.sub(r"[ \t]+", " ", value).strip()


def add_span_paragraph(doc: Document, spans: list[dict]) -> int:
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(3)
    p.paragraph_format.line_spacing = 1.05
    for span in spans:
        text = clean_text(span.get("text", ""))
        if not text:
            continue
        run = p.add_run(text)
        size = span.get("size")
        if isinstance(size, (int, float)) and 5 <= size <= 30:
            run.font.size = Pt(min(max(size, 8), 18))
        flags = int(span.get("flags", 0))
        run.bold = bool(flags & 16)
        run.italic = bool(flags & 2)
        run.font.name = "Arial"
    return 1 if p.text.strip() else 0


def main() -> None:
    if not PDF.is_file():
        raise SystemExit(f"Source PDF not found: {PDF}")
    OUT.parent.mkdir(parents=True, exist_ok=True)

    pdf = fitz.open(PDF)
    doc = Document()
    section = doc.sections[0]
    section.top_margin = Inches(0.55)
    section.bottom_margin = Inches(0.55)
    section.left_margin = Inches(0.65)
    section.right_margin = Inches(0.65)

    normal = doc.styles["Normal"]
    normal.font.name = "Arial"
    normal.font.size = Pt(10)

    title = doc.add_heading("BCS Question Bank — English", level=0)
    title.paragraph_format.space_after = Pt(4)
    doc.add_paragraph("Converted from the original ChakriQ PDF. Verify all content against the PDF.")
    doc.add_paragraph(f"Source: {PDF.as_posix()}")
    doc.add_page_break()

    text_pages = 0
    ocr_pages = 0
    total_words = 0
    page_stats = []

    for page_index, page in enumerate(pdf):
        if page_index:
            doc.add_page_break()
        doc.add_heading(f"Source PDF page {page_index + 1}", level=2)

        data = page.get_text("dict", sort=True)
        blocks = [b for b in data.get("blocks", []) if b.get("type") == 0]
        page_text = " ".join(
            clean_text(span.get("text", ""))
            for block in blocks
            for line in block.get("lines", [])
            for span in line.get("spans", [])
        )
        page_text = clean_text(page_text)

        if len(page_text) >= 35:
            text_pages += 1
            page_words = 0
            for block in blocks:
                for line in block.get("lines", []):
                    spans = line.get("spans", [])
                    if add_span_paragraph(doc, spans):
                        page_words += len(" ".join(s.get("text", "") for s in spans).split())
            total_words += page_words
            page_stats.append({"page": page_index + 1, "method": "pdf_text_layer", "words": page_words})
        else:
            ocr_pages += 1
            pix = page.get_pixmap(matrix=fitz.Matrix(3, 3), alpha=False)
            image = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
            ocr_text = pytesseract.image_to_string(image, lang="eng", config="--psm 3")
            lines = [clean_text(x) for x in ocr_text.splitlines() if clean_text(x)]
            for line in lines:
                p = doc.add_paragraph(line)
                p.paragraph_format.space_after = Pt(3)
            page_words = len(ocr_text.split())
            total_words += page_words
            page_stats.append({"page": page_index + 1, "method": "tesseract_english_ocr", "words": page_words})

    doc.save(OUT)
    report = {
        "source_pdf": PDF.as_posix(),
        "output_docx": OUT.as_posix(),
        "pdf_pages": len(pdf),
        "text_layer_pages": text_pages,
        "ocr_pages": ocr_pages,
        "estimated_words": total_words,
        "page_methods": page_stats,
        "note": "Automated conversion only. OCR/text extraction may alter layout or contain errors. Original PDF remains authoritative; verify questions, options, answers and explanations against it."
    }
    REPORT.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({k: report[k] for k in ("pdf_pages", "text_layer_pages", "ocr_pages", "estimated_words")}, ensure_ascii=False))


if __name__ == "__main__":
    main()

# Trigger conversion workflow after workflow registration.
