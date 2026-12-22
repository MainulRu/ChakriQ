#!/usr/bin/env python3
"""Reusable, incremental exam-PDF extraction for ChakriQ.

Produces searchable text/OCR files and a conservative structured question draft.
The structured output is a review draft, never an approved question bank.
"""
from __future__ import annotations

import argparse
import csv
import json
import os
import re
import subprocess
import sys
import traceback
import tempfile
import unicodedata
from pathlib import Path

ROOT = Path("data/source-papers")
BN_DIGITS = str.maketrans("০১২৩৪৫৬৭৮৯", "0123456789")
QUESTION_RE = re.compile(r"^\s*([০-৯0-9]{1,3})\s*[.)।]\s*(.*)$")
OPTION_RE = re.compile(r"^\s*([কখগঘABCD])\s*[).ঃ:]\s*(.*)$", re.I)
OPTION_MARKER_RE = re.compile(r"(?<!\S)([কখগঘABCD])\s*[).ঃ:]\s*", re.I)
ANSWER_RE = re.compile(r"(?:সঠিক\s*উত্তর|উত্তর|answer)\s*[:：-]?\s*([কখগঘABCD])(?:\s*[).ঃ:]\s*(.*))?", re.I)
EXPLANATION_RE = re.compile(r"^\s*(?:ব্যাখ্যা|বিশ্লেষণ|explanation)\s*[:：]?\s*$", re.I)
OPTION_MAP = {"ক":"A", "খ":"B", "গ":"C", "ঘ":"D", "a":"A", "b":"B", "c":"C", "d":"D"}

def run(args: list[str], *, text: bool = False) -> str:
    env = os.environ.copy()
    env["OMP_THREAD_LIMIT"] = "1"
    print("[CMD] " + " ".join(args), flush=True)
    try:
        result = subprocess.run(args, check=True, capture_output=True, text=text, env=env)
    except subprocess.CalledProcessError as exc:
        stdout = exc.stdout or ""
        stderr = exc.stderr or ""
        if isinstance(stdout, bytes):
            stdout = stdout.decode("utf-8", errors="replace")
        if isinstance(stderr, bytes):
            stderr = stderr.decode("utf-8", errors="replace")
        print("[ERROR] command exited " + str(exc.returncode) + ": " + " ".join(args), file=sys.stderr, flush=True)
        if stdout:
            print("[STDOUT]\n" + stdout[-6000:], file=sys.stderr, flush=True)
        if stderr:
            print("[STDERR]\n" + stderr[-12000:], file=sys.stderr, flush=True)
        raise RuntimeError("Command failed (" + str(exc.returncode) + "): " + args[0]) from exc
    return result.stdout if text else ""

def parse_questions(raw_text: str) -> list[dict]:
    lines = [unicodedata.normalize("NFC", line).strip() for line in raw_text.splitlines()]
    lines = [line for line in lines if line and not re.search(r"bd3schools\.com|bd3schools\s*[·|]|পৃষ্ঠা\s*\d+|=====\s*PAGE", line, re.I)]
    starts = []
    for i, line in enumerate(lines):
        m = QUESTION_RE.match(line)
        if m:
            starts.append((i, m.group(1).translate(BN_DIGITS), m.group(2).strip()))
    records = []
    for pos, (start, number, first_line) in enumerate(starts):
        end = starts[pos + 1][0] if pos + 1 < len(starts) else len(lines)
        block = [x for x in lines[start:end] if x]
        question_lines = [first_line]
        options: dict[str, str] = {}
        answer_key = ""
        answer_text = ""
        explanation_lines: list[str] = []
        in_explanation = False
        for line in block[1:]:
            if EXPLANATION_RE.match(line):
                in_explanation = True
                continue
            ans = ANSWER_RE.search(line)
            if ans:
                answer_key = OPTION_MAP.get(ans.group(1).lower(), "")
                answer_text = (ans.group(2) or "").strip()
                in_explanation = False
                continue
            # pdftotext -layout often places two options on one physical line,
            # separated by a wide column gutter (e.g. "ক) ...        খ) ...").
            # Split those paired options before falling back to single-option OCR lines.
            option_marks = list(OPTION_MARKER_RE.finditer(line))
            if option_marks and option_marks[0].start() == 0 and not in_explanation:
                accepted = [option_marks[0]]
                for mark in option_marks[1:]:
                    prefix = line[:mark.start()]
                    gutter_spaces = len(prefix) - len(prefix.rstrip())
                    if gutter_spaces >= 2:
                        accepted.append(mark)
                for mark_index, mark in enumerate(accepted):
                    key = OPTION_MAP.get(mark.group(1).lower())
                    value_end = accepted[mark_index + 1].start() if mark_index + 1 < len(accepted) else len(line)
                    value = line[mark.end():value_end].strip()
                    if key and key not in options and value:
                        options[key] = value
                continue
            opt = OPTION_RE.match(line)
            if opt and not in_explanation:
                key = OPTION_MAP.get(opt.group(1).lower())
                if key and key not in options:
                    options[key] = opt.group(2).strip()
                continue
            if in_explanation:
                explanation_lines.append(line)
            elif len(options) < 4:
                question_lines.append(line)
        question = " ".join(x for x in question_lines if x).strip()
        if not question and not options and not answer_key:
            continue
        records.append({
            "question_number": int(number) if number.isdigit() else number,
            "question": question,
            "option_a": options.get("A", ""),
            "option_b": options.get("B", ""),
            "option_c": options.get("C", ""),
            "option_d": options.get("D", ""),
            "correct_option": answer_key,
            "answer_text": answer_text,
            "explanation": "\n".join(explanation_lines).strip(),
            "review_status": "needs_human_review",
            "raw_block": "\n".join(block),
        })
    return records

def process_pdf(pdf: Path, force: bool = False) -> None:
    if not pdf.is_file() or pdf.suffix.lower() != ".pdf":
        raise SystemExit(f"Not a PDF file: {pdf}")
    native_out = pdf.with_suffix(".txt")
    ocr_out = pdf.with_name(pdf.stem + "-ocr.txt")
    psm3_out = pdf.with_name(pdf.stem + "-ocr-psm3.txt")
    psm4_out = pdf.with_name(pdf.stem + "-ocr-psm4.txt")
    draft_out = pdf.with_name(pdf.stem + "-questions-draft.json")
    report_out = pdf.with_name(pdf.stem + "-extraction-report.json")
    relative_pdf = pdf.relative_to(ROOT)
    csv_out = Path("data/question-csv") / relative_pdf.parent / (pdf.stem + "-questions-draft.csv")
    outputs = [native_out, ocr_out, psm3_out, psm4_out, draft_out, csv_out, report_out]
    if not force and all(p.exists() and p.stat().st_size for p in outputs):
        print(f"SKIP (already processed): {pdf}")
        return

    print("[START] Processing " + str(pdf), flush=True)
    with tempfile.TemporaryDirectory(prefix="chakriq-pdf-") as temp:
        temp_path = Path(temp)
        native_path = temp_path / "native.txt"
        # Poppler generally handles layout and embedded font maps better than raw PDF text APIs.
        run(["pdftotext", "-enc", "UTF-8", "-layout", str(pdf), str(native_path)])
        native_text = native_path.read_text(encoding="utf-8", errors="replace")
        native_out.write_text(native_text, encoding="utf-8")

        image_prefix = temp_path / "page"
        print("[STAGE] Render PDF pages: " + str(pdf), flush=True)
        run(["pdftoppm", "-r", "250", "-jpeg", "-jpegopt", "quality=92", str(pdf), str(image_prefix)])
        images = sorted(temp_path.glob("page-*.jpg"), key=lambda p: int(re.search(r"-(\d+)\.jpg$", p.name).group(1)))
        if not images:
            raise RuntimeError("pdftoppm produced no page images for " + str(pdf))
        print("[STAGE] OCR " + str(len(images)) + " pages x 3 layouts: " + str(pdf), flush=True)
        variants: dict[str, list[str]] = {"ocr": [], "psm3": [], "psm4": []}
        for page_no, image in enumerate(images, 1):
            for label, psm in (("ocr", "6"), ("psm3", "3"), ("psm4", "4")):
                args = ["tesseract", str(image), "stdout", "-l", "ben+eng", "--oem", "1", "--psm", psm,
                        "-c", "preserve_interword_spaces=1"]
                recognized = run(args, text=True)
                variants[label].append(f"===== PAGE {page_no} =====\n{recognized.strip()}")
        ocr_text = "\n\n".join(variants["ocr"])
        psm3_text = "\n\n".join(variants["psm3"])
        psm4_text = "\n\n".join(variants["psm4"])
        ocr_out.write_text(ocr_text, encoding="utf-8")
        psm3_out.write_text(psm3_text, encoding="utf-8")
        psm4_out.write_text(psm4_text, encoding="utf-8")

    # Embedded Bengali text is usually much cleaner than OCR. Parse native layout\n    # first; keep OCR variants as fallbacks for scanned/image-only PDFs.\n    print("[STAGE] Parse native/OCR candidates: " + str(pdf), flush=True)
    candidates = {"native": native_text, "ocr": ocr_text, "psm3": psm3_text, "psm4": psm4_text}
    parsed = {name: parse_questions(value) for name, value in candidates.items()}
    def quality(rows: list[dict]) -> tuple[int, int, int]:
        complete = sum(all(row[f"option_{key}"] for key in "abcd") for row in rows)
        answered = sum(bool(row["correct_option"]) for row in rows)
        return (complete, answered, len(rows))
    selected_variant = max(parsed, key=lambda name: quality(parsed[name]))
    questions = parsed[selected_variant]
    draft = {
        "schema_version": 1,
        "source_pdf": str(pdf).replace("\\", "/"),
        "source_name": pdf.stem,
        "page_count": len(images),
        "language": "ben+eng",
        "structured_parse_source": selected_variant,
        "status": "draft_needs_review",
        "question_count_detected": len(questions),
        "questions": questions,
    }
    draft_out.write_text(json.dumps(draft, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    csv_out.parent.mkdir(parents=True, exist_ok=True)
    csv_fields = [
        "exam_folder", "source_pdf", "question_number", "question",
        "option_a", "option_b", "option_c", "option_d",
        "correct_option", "answer_text", "explanation", "review_status",
    ]
    with csv_out.open("w", encoding="utf-8-sig", newline="") as csv_file:
        writer = csv.DictWriter(csv_file, fieldnames=csv_fields, extrasaction="ignore")
        writer.writeheader()
        for question in questions:
            writer.writerow({
                **question,
                "exam_folder": relative_pdf.parent.as_posix(),
                "source_pdf": str(pdf).replace("\\", "/"),
            })
    report = {
        "source_pdf": str(pdf).replace("\\", "/"),
        "page_count": len(images),
        "native_text_characters": len(native_text),
        "ocr_characters": len(ocr_text),
        "question_markers_detected": len(questions),
        "structured_parse_source": selected_variant,
        "complete_four_option_questions": sum(all(q[f"option_{k}"] for k in "abcd") for q in questions),
        "questions_with_answer_key": sum(bool(q["correct_option"]) for q in questions),
        "outputs": [str(p).replace("\\", "/") for p in outputs],
        "warning": "OCR and parsed question data are drafts. Verify question text, options, answer and explanation before publishing.",
    }
    report_out.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False))

def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("pdfs", nargs="*", help="PDF paths; when omitted, process PDFs missing one or more outputs.")
    parser.add_argument("--force", action="store_true", help="Reprocess selected PDFs even if outputs exist.")
    args = parser.parse_args()
    if args.pdfs:
        pdfs = [Path(p) for p in args.pdfs]
    else:
        pdfs = sorted(ROOT.rglob("*.pdf"))
    if not pdfs:
        raise SystemExit("No PDF files found.")
    failures = []
    for pdf in pdfs:
        try:
            process_pdf(pdf, force=args.force)
        except Exception as exc:
            failures.append((pdf, str(exc)))
            print("[PDF FAILED] " + str(pdf) + ": " + str(exc), file=sys.stderr, flush=True)
            traceback.print_exc()
    if failures:
        print("[SUMMARY] Failed PDFs:", file=sys.stderr, flush=True)
        for pdf, error in failures:
            print(" - " + str(pdf) + ": " + error, file=sys.stderr, flush=True)
        raise SystemExit(1)
    print("[SUMMARY] Successfully processed " + str(len(pdfs)) + " PDF(s).", flush=True)

if __name__ == "__main__":
    main()
