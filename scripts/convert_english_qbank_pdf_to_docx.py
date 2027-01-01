#!/usr/bin/env python3
"""OCR the original ChakriQ English QBank PDF into an editable DOCX. Diagnostic rerun.

The source PDF is authoritative. OCR output is a draft and is never used to
infer or repair question/answer content.
"""
from __future__ import annotations
import argparse
import json
import re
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
DIAG_DIR = OUT_DIR / "ocr-diagnostics"
PSM_MODES = (3, 4, 6, 11)

def render_page(page, dpi: int):
    pix = page.get_pixmap(matrix=fitz.Matrix(dpi / 72, dpi / 72), alpha=False)
    return Image.frombytes("RGB", [pix.width, pix.height], pix.samples)

def ocr_page(image, psm: int):
    data = pytesseract.image_to_data(
        image, lang="ben+eng",
        config=f"--oem 1 --psm {psm}", output_type=Output.DICT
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

def adaptive_page_lines(image):
    """Detect variable-position lines; OCR enlarged crops in both language modes."""
    data = pytesseract.image_to_data(
        image, lang="ben+eng", config="--oem 1 --psm 3",
        output_type=Output.DICT
    )
    grouped = {}
    for i, raw in enumerate(data["text"]):
        token = raw.strip()
        if not token:
            continue
        key = (data["block_num"][i], data["par_num"][i], data["line_num"][i])
        grouped.setdefault(key, []).append({
            "text": token, "left": int(data["left"][i]),
            "top": int(data["top"][i]), "width": int(data["width"][i]),
            "height": int(data["height"][i]),
            "conf": float(data["conf"][i]) if str(data["conf"][i]).replace(".", "", 1).lstrip("-").isdigit() else -1
        })

    def recognize(crop, lang):
        # Upscale thin text lines before recognition; line crops otherwise lose
        # Bengali vowel marks and punctuation at their original height.
        enlarged = crop.resize((crop.width * 3, crop.height * 3))
        cfg = "--oem 1 --psm 7"
        text = pytesseract.image_to_string(enlarged, lang=lang, config=cfg).strip()
        details = pytesseract.image_to_data(
            enlarged, lang=lang, config=cfg, output_type=Output.DICT
        )
        scores = []
        for raw_conf, raw_text in zip(details["conf"], details["text"]):
            try:
                score = float(raw_conf)
                if raw_text.strip() and score >= 0:
                    scores.append(score)
            except (TypeError, ValueError):
                pass
        return text, (statistics.mean(scores) if scores else 0.0)

    result = []
    for key, tokens in sorted(grouped.items()):
        x0 = max(0, min(t["left"] for t in tokens) - 24)
        y0 = max(0, min(t["top"] for t in tokens) - 18)
        x1 = min(image.width, max(t["left"] + t["width"] for t in tokens) + 24)
        y1 = min(image.height, max(t["top"] + t["height"] for t in tokens) + 18)
        if x1 <= x0 or y1 <= y0:
            continue
        crop = image.crop((x0, y0, x1, y1))
        detected = " ".join(t["text"] for t in tokens)
        english_text, english_conf = recognize(crop, "eng")
        mixed_text, mixed_conf = recognize(crop, "ben+eng")
        bengali_letters = len(re.findall(r"[\\u0980-\\u09FF]", mixed_text))
        # Prefer bilingual output when it actually recovers Bengali words; for
        # English-only lines prefer English so Bengali glyph substitutions in
        # option markers do not contaminate the sentence.
        if bengali_letters >= 2:
            chosen, chosen_lang, chosen_conf = mixed_text, "ben+eng", mixed_conf
        elif english_conf >= 55 or english_conf >= mixed_conf - 5:
            chosen, chosen_lang, chosen_conf = english_text, "eng", english_conf
        else:
            chosen, chosen_lang, chosen_conf = mixed_text, "ben+eng", mixed_conf

        detected_conf = statistics.mean(
            [t["conf"] for t in tokens if t["conf"] >= 0]
        ) if any(t["conf"] >= 0 for t in tokens) else 0.0
        detected_has_bengali = bool(re.search(r"[\\u0980-\\u09FF]", detected))
        # The initial bilingual line detector often preserves Bengali words
        # and option labels better than the second OCR pass. Prefer it when
        # its own confidence is high, while retaining OCR alternatives in report.
        if detected_has_bengali and detected_conf >= 75:
            chosen, chosen_lang, chosen_conf = detected, "ben+eng-detected", detected_conf

        # Option labels are positional and should be one of ক/খ/গ/ঘ. Prefer
        # a valid label from the detector, then from bilingual OCR, without
        # rewriting the option text itself.
        label_pattern = r"^\\s*([কখগঘ])\\s*[)।.]"
        detector_label = re.match(label_pattern, detected)
        chosen_label = re.match(label_pattern, chosen)
        mixed_label = re.match(label_pattern, mixed_text)
        label_match = detector_label or chosen_label or mixed_label
        if label_match:
            label = label_match.group(1) + ")"
            chosen = re.sub(r"^\\s*[^)।.]{1,5}[)।.]\\s*", label + " ", chosen, count=1)

        result.append({
            "text": chosen or detected, "language": chosen_lang,
            "detected_text": detected,
            "english_alternative": english_text, "bilingual_alternative": mixed_text,
            "selected_confidence": round(chosen_conf, 2),
            "detected_confidence": round(detected_conf, 2),
            "english_confidence": round(english_conf, 2),
            "bilingual_confidence": round(mixed_conf, 2),
            "bbox": [x0, y0, x1, y1]
        })
    return result


def normalize_option_markers(lines):
    """Normalize four consecutive option markers in reading order per answer block."""
    labels = ["ক", "খ", "গ", "ঘ"]
    option_index = 0
    marker_re = re.compile(r"(?<!\S)([^\s]{1,3})\)\s*")
    for item in lines:
        value = item.get("text", "")
        if re.search(r"উত্তর\\s*[:：]", value):
            option_index = 0
            continue
        matches = list(marker_re.finditer(value))
        if not matches or matches[0].start() != 0 or option_index >= 4:
            continue
        rebuilt = []
        cursor = 0
        for match in matches:
            if option_index >= 4:
                break
            rebuilt.append(value[cursor:match.start()])
            rebuilt.append(labels[option_index] + ") ")
            cursor = match.end()
            option_index += 1
        rebuilt.append(value[cursor:])
        item["text"] = "".join(rebuilt).rstrip()
    return lines


def apply_pdf_verified_corrections(lines, page_no):
    """Apply narrowly scoped manual corrections verified against rendered source pages 7–10."""
    page_prefixes = {
        7: [(">. Identify", "১. Identify")],
        8: [("২... You will", "২. You will"), ("©. After lunch", "৩. After lunch")],
        9: [("8. Select", "৪. Select"), ("৩... ‘We work", "৫. ‘We work")],
        10: [("উ. She works", "৬. She works"), ("9. Select", "৭. Select")],
    }
    replacements = {
        7: [
            ("এখানে ৪-এর", "এখানে up-এর"),
            ('preposition "00"-এর', 'preposition "on"-এর'),
            ("preposition 8 adjective", "preposition ও adjective"),
        ],
        8: [
            ('<) adverb 2) adjective', 'ক) adverb খ) adjective'),
            ('y) noun ঘ) conjunction', 'গ) noun ঘ) conjunction'),
            ('noun "50:011"-কে', 'noun "stroll"-কে'),
        ],
        9: [
            ('"travels\'-c&', '"travels"-কে'),
            ("well-4a", "well-এর"),
            ("weather-4s আগে", "weather-এর আগে"),
            ("Pil) |", "করা) |"),
            ('Friday"-44 আগে', 'Friday"-এর আগে'),
            ("wl2 preposition", "তাই preposition"),
        ],
        10: [
            ("[স্বাস্থ্য)", "(স্বাস্থ্য)"),
            ('"works"-c&', '"works"-কে'),
            ("(কীভাবে কাজ @a?)", "(কীভাবে কাজ করে?)"),
            ("O18 adverb", "তাই adverb"),
            ("hard 42 40 adjective 8 adverb 43-8", "hard একই রূপে adjective ও adverb দুই-ই হয়"),
            ("হয় হয়:", "হয়:"),
            ("hardly-", "hardly-এর"),
            ("1-8 verb", "গ-তে verb"),
            ("রোজা! রাখা", "রোজা রাখা"),
            ('"drive"-ce', '"drive"-কে'),
            ("PAC, WIZ adverb", "করছে, তাই adverb"),
            ("*-Co fast adjective", "খ-তে fast adjective"),
        ],
    }
    for item in lines:
        value = item.get("text", "")
        for old, new in page_prefixes.get(page_no, []):
            if value.startswith(old):
                value = new + value[len(old):]
                break
        for old, new in replacements.get(page_no, []):
            value = value.replace(old, new)
        item["text"] = value
    if page_no == 8:
        for item in lines:
            item["text"] = item["text"].replace("নয় ৪", "নয় 8")
    if page_no == 10:
        for i, item in enumerate(lines):
            value = item.get("text", "")
            value = value.replace("@a?), তাই adverb", "করে?), তাই adverb")
            value = value.replace("1-8", "গ-তে")
            if value.startswith("হয়: a hard task"):
                value = value[len("হয়: "):]
            if value.endswith("hardly-এর") and i + 1 < len(lines) and lines[i + 1].get("text", "").startswith("র অর্থ আলাদা"):
                value += ' অর্থ আলাদা: "প্রায় না"।'
                lines[i + 1]["text"] = ""
            item["text"] = value
    return lines


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--limit", type=int, default=10, help="initial PDF pages; use 0 for all")
    parser.add_argument("--dpi", type=int, default=300)
    parser.add_argument("--diagnose-pages", default="7,8,9,10",
                        help="comma-separated 1-based pages for PSM comparison and PNG previews")
    args = parser.parse_args()
    if not PDF.is_file():
        raise SystemExit(f"Source PDF not found: {PDF}")
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    DIAG_DIR.mkdir(parents=True, exist_ok=True)
    pdf = fitz.open(PDF)
    total = len(pdf)
    count = min(args.limit, total) if args.limit > 0 else total
    diagnostic_pages = sorted({int(x.strip()) for x in args.diagnose_pages.split(",") if x.strip()})
    if any(p < 1 or p > total for p in diagnostic_pages):
        raise SystemExit("Diagnostic page number is outside the PDF.")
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
    diagnostic_stats = []
    for idx in range(count):
        if idx:
            doc.add_page_break()
        doc.add_heading(f"Source PDF page {idx + 1}", level=2)
        image = render_page(pdf[idx], args.dpi)
        lines, conf = ocr_page(image, 3)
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
    # Diagnostic comparison on question pages, with page images retained for visual review.
    for page_no in diagnostic_pages:
        image = render_page(pdf[page_no - 1], args.dpi)
        image_path = DIAG_DIR / f"english-pdf-page-{page_no:03d}.png"
        image.save(image_path, optimize=True)
        for psm in PSM_MODES:
            lines, conf = ocr_page(image, psm)
            text_path = DIAG_DIR / f"english-page-{page_no:03d}-psm-{psm}.txt"
            text_path.write_text("\n".join(lines), encoding="utf-8")
            diagnostic_stats.append({
                "page": page_no, "psm": psm,
                "lines": len(lines),
                "words": sum(len(x.split()) for x in lines),
                "mean_confidence": round(statistics.mean(conf), 2) if conf else None,
                "low_confidence_words": sum(1 for x in conf if x < 60),
                "text_file": text_path.as_posix(),
                "image_file": image_path.as_posix(),
            })
        # Adaptive line-level OCR diagnostics: use Tesseract's detected word boxes rather
        # than fixed page-height crops, because the number and vertical position of
        # questions/explanations vary from page to page.
        line_data = pytesseract.image_to_data(
            image, lang="ben+eng", config="--oem 1 --psm 3",
            output_type=Output.DICT
        )
        grouped = {}
        for wi, raw in enumerate(line_data["text"]):
            token = raw.strip()
            if not token:
                continue
            key = (line_data["block_num"][wi], line_data["par_num"][wi], line_data["line_num"][wi])
            grouped.setdefault(key, []).append({
                "text": token,
                "left": int(line_data["left"][wi]),
                "top": int(line_data["top"][wi]),
                "width": int(line_data["width"][wi]),
                "height": int(line_data["height"][wi]),
                "confidence": float(line_data["conf"][wi]) if str(line_data["conf"][wi]).replace(".", "", 1).lstrip("-").isdigit() else -1
            })
        adaptive_lines = []
        for li, (key, tokens) in enumerate(sorted(grouped.items()), start=1):
            x0 = max(0, min(t["left"] for t in tokens) - 18)
            y0 = max(0, min(t["top"] for t in tokens) - 12)
            x1 = min(image.width, max(t["left"] + t["width"] for t in tokens) + 18)
            y1 = min(image.height, max(t["top"] + t["height"] for t in tokens) + 12)
            if x1 <= x0 or y1 <= y0:
                continue
            line_crop = image.crop((x0, y0, x1, y1))
            # Save one crop per detected line; OCR in both language modes so the
            # results can be compared without guessing which script the line contains.
            crop_name = f"english-page-{page_no:03d}-adaptive-line-{li:03d}.png"
            crop_path = DIAG_DIR / crop_name
            line_crop.save(crop_path, optimize=True)
            variants = {}
            for lang in ("eng", "ben+eng"):
                value = pytesseract.image_to_string(
                    line_crop, lang=lang, config="--oem 1 --psm 7"
                ).strip()
                variants[lang] = value
            raw_line = " ".join(t["text"] for t in tokens)
            adaptive_lines.append({
                "line": li, "bbox": [x0, y0, x1, y1],
                "detected_text": raw_line,
                "mean_detected_confidence": round(statistics.mean(
                    [t["confidence"] for t in tokens if t["confidence"] >= 0]
                ), 2) if any(t["confidence"] >= 0 for t in tokens) else None,
                "ocr_eng": variants["eng"], "ocr_ben_eng": variants["ben+eng"],
                "crop": crop_path.as_posix()
            })
        adaptive_path = DIAG_DIR / f"english-page-{page_no:03d}-adaptive-lines.json"
        adaptive_path.write_text(json.dumps({
            "page": page_no, "image_size": [image.width, image.height],
            "line_count": len(adaptive_lines), "lines": adaptive_lines
        }, ensure_ascii=False, indent=2), encoding="utf-8")
        diagnostic_stats.append({
            "page": page_no, "mode": "adaptive_line_level",
            "lines": len(adaptive_lines), "json_file": adaptive_path.as_posix()
        })
        # Separate English question text from Bengali explanation to reduce script interference.
        w, h = image.size
        zones = {
            "question-english": (0, int(h * 0.24), w, int(h * 0.44), "eng", 6),
            "explanation-bengali": (0, int(h * 0.45), w, int(h * 0.62), "ben+eng", 6),
            "explanation-bengali-sparse": (0, int(h * 0.45), w, int(h * 0.62), "ben+eng", 11),
        }
        for zone_name, (x0, y0, x1, y1, langs, psm) in zones.items():
            crop = image.crop((x0, y0, x1, y1))
            crop_path = DIAG_DIR / f"english-page-{page_no:03d}-{zone_name}.png"
            crop.save(crop_path, optimize=True)
            data = pytesseract.image_to_data(
                crop, lang=langs, config=f"--oem 1 --psm {psm}",
                output_type=Output.DICT
            )
            words, confs = [], []
            for k, raw in enumerate(data["text"]):
                token = raw.strip()
                if token:
                    words.append(token)
                    try:
                        value = float(data["conf"][k])
                        if value >= 0:
                            confs.append(value)
                    except (TypeError, ValueError):
                        pass
            text_path = DIAG_DIR / f"english-page-{page_no:03d}-{zone_name}.txt"
            text_path.write_text(" ".join(words), encoding="utf-8")
            diagnostic_stats.append({
                "page": page_no, "mode": zone_name, "languages": langs,
                "psm": psm, "words": len(words),
                "mean_confidence": round(statistics.mean(confs), 2) if confs else None,
                "low_confidence_words": sum(1 for value in confs if value < 60),
                "text_file": text_path.as_posix(),
                "image_file": crop_path.as_posix(),
            })
    suffix = f"-OCR-test-{count}-pages" if args.limit > 0 else "-OCR"
    out = OUT_DIR / f"BCS_QBank_01_English{suffix}.docx"
    report_path = OUT_DIR / f"BCS_QBank_01_English{suffix}-report.json"
    doc.save(out)

    # Experimental line-adaptive DOCX: separate editable paragraphs from
    # detected line boxes and select OCR language per line. Kept separate from
    # the earlier draft until manually validated against source PDF pages.
    adaptive_doc = Document()
    adaptive_section = adaptive_doc.sections[0]
    adaptive_section.top_margin = Inches(0.55)
    adaptive_section.bottom_margin = Inches(0.55)
    adaptive_section.left_margin = Inches(0.65)
    adaptive_section.right_margin = Inches(0.65)
    adaptive_doc.styles["Normal"].font.name = "Noto Sans Bengali"
    adaptive_doc.styles["Normal"].font.size = Pt(10)
    adaptive_doc.add_heading("BCS Question Bank — English (adaptive OCR experiment)", level=0)
    adaptive_doc.add_paragraph("Experimental OCR draft. Verify every line against the original PDF; not approved for publishing.")
    adaptive_stats = []
    for idx in range(count):
        if idx:
            adaptive_doc.add_page_break()
        page_no = idx + 1
        page_image = render_page(pdf[idx], args.dpi)
        if page_no <= 6:
            # Preserve cover, contents and chart pages as original images;
            # OCR misreads dense designed tables and page-number columns.
            image_path = DIAG_DIR / f"english-pdf-page-{page_no:03d}-docx.png"
            page_image.save(image_path, optimize=True)
            para = adaptive_doc.add_paragraph()
            para.alignment = 1
            para.add_run().add_picture(str(image_path), width=Inches(6.8))
            adaptive_stats.append({
                "page": page_no, "mode": "source_page_image",
                "lines": 0, "editable_text": False,
                "reason": "Original PDF page preserved to avoid OCR corruption."
            })
            continue
        adaptive_doc.add_heading(f"Source PDF page {page_no}", level=2)
        detected_lines = apply_pdf_verified_corrections(
            normalize_option_markers(adaptive_page_lines(page_image)), page_no=page_no
        )
        for item in detected_lines:
            if item["text"].strip():
                para = adaptive_doc.add_paragraph(item["text"])
                para.paragraph_format.space_after = Pt(3)
        adaptive_stats.append({
            "page": page_no, "lines": len(detected_lines),
            "languages": {
                "eng": sum(1 for x in detected_lines if x["language"] == "eng"),
                "bilingual_or_detected": sum(1 for x in detected_lines if x["language"] != "eng")
            },
            "low_detection_confidence_lines": sum(
                1 for x in detected_lines if x["selected_confidence"] < 60
            ),
            "mode": "adaptive_ocr_draft", "editable_text": True
        })
    adaptive_out = OUT_DIR / f"BCS_QBank_01_English-OCR-adaptive-test-{count}-pages.docx"
    adaptive_report = OUT_DIR / f"BCS_QBank_01_English-OCR-adaptive-test-{count}-pages-report.json"
    adaptive_doc.save(adaptive_out)
    adaptive_report.write_text(json.dumps({
        "source_pdf": PDF.as_posix(), "output_docx": adaptive_out.as_posix(),
        "pdf_total_pages": total, "pages_ocr_processed": count, "dpi": args.dpi,
        "method": "Pages 1-6 preserved as original PDF images; pages 7 onward use adaptive Bengali/English line OCR with PDF-verified corrections and option-label normalization",
        "page_stats": adaptive_stats,
        "status": "experimental_test_only_mixed_image_and_ocr",
        "warning": "This is an OCR draft, not a verified transcription. Compare every question, option, answer and explanation with the original PDF before use."
    }, ensure_ascii=False, indent=2), encoding="utf-8")
    report = {
        "source_pdf": PDF.as_posix(),
        "output_docx": out.as_posix(),
        "pdf_total_pages": total,
        "pages_ocr_processed": count,
        "dpi": args.dpi,
        "languages": "ben+eng",
        "main_ocr_psm": 3,
        "mean_word_confidence": round(statistics.mean(all_conf), 2) if all_conf else None,
        "page_stats": page_stats,
        "diagnostic_psm_modes": list(PSM_MODES),
        "diagnostic_pages": diagnostic_stats,
        "diagnostic_images": [f"{DIAG_DIR.as_posix()}/english-pdf-page-{p:03d}.png" for p in diagnostic_pages],
        "status": "test_and_psm_diagnostics" if args.limit > 0 else "full_ocr_draft",
        "warning": "OCR is not guaranteed accurate. Do not publish or correct MCQ data from this DOCX without checking the original PDF page by page. Confidence scores do not prove character accuracy; manually compare the diagnostic text against the page images."
    }
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps({
        "pdf_total_pages": total, "pages_ocr_processed": count,
        "dpi": args.dpi, "languages": "ben+eng",
        "mean_word_confidence": report["mean_word_confidence"],
        "diagnostic_pages": diagnostic_pages, "psm_modes": list(PSM_MODES),
        "output_docx": out.as_posix()
    }, ensure_ascii=False))

if __name__ == "__main__":
    main()
