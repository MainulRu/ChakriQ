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

def bengali_number(value: str) -> int:
    return int(value.translate(BN_DIGITS))


def extract_subject_distribution(raw_text: str) -> list[tuple[str, int]]:
    """Read an explicit subject/count summary from a PDF's opening pages."""
    lines = [unicodedata.normalize("NFC", line).strip() for line in raw_text.splitlines()]
    start = next((i for i, line in enumerate(lines)
                  if re.search(r"বিষয়\s*অনুযায়ী\s*প্রশ্ন|বিষয়\s*অনুযায়ী\s*প্রশ্ন", line)), None)
    if start is None:
        return []
    distribution: list[tuple[str, int]] = []
    for line in lines[start + 1:]:
        if re.search(r"প্রশ্ন\s*(?:ও|এবং)\s*উত্তর|questions?\s+and\s+answers", line, re.I):
            break
        match = re.search(r"^(.*?)\s+([০-৯0-9]{1,3})\s*টি\s*$", line)
        if not match:
            continue
        subject = re.sub(r"\s*\([^)]*\)\s*$", "", match.group(1)).strip(" ·:—-")
        count = bengali_number(match.group(2))
        if subject and count > 0:
            distribution.append((subject, count))
    return distribution


# Question-level rules: the subject distribution printed on a PDF is only a
# count summary. Its order is NOT the order of questions in the paper.
SUBJECT_RULES: list[tuple[str, tuple[str, ...]]] = [
    ("ইংরেজি", (
        r"\b(?:synonym|antonym|idiom|phrase|preposition|article|voice|narration|tense|verb|adjective|adverb|spelling|"
        r"grammar|vocabulary|sentence|clause|conjunction|pronoun|gerund|participle|infinitive|phrasal verb)\b",
        r"(?:সঠিক বানান|ইংরেজি শব্দ|ইংরেজি বাক্য|ইংরেজি সাহিত্যে|english literature)",
    )),
    ("বাংলা", (
        r"(?:বাংলা ব্যাকরণ|সমাস|সন্ধি|কারক|বিভক্তি|প্রত্যয়|উপসর্গ|বাগধারা|এক কথায় প্রকাশ|"
        r"শুদ্ধ বানান|শব্দের অর্থ|ধ্বনি|বর্ণ|পদ প্রকরণ|বাক্য.?শুদ্ধি|ছন্দ|অলংকার|"
        r"কোন কবি|কোন সাহিত্যিক|কোন ঔপন্যাসিক|কোন নাট্যকার|কাব্যগ্রন্থ|বাংলা সাহিত্যে|"
        r"রবীন্দ্রনাথ|নজরুল|জীবনানন্দ|মাইকেল মধুসূদন|বঙ্কিমচন্দ্র|শরৎচন্দ্র|জসীমউদ্দীন)")),
    ("গাণিতিক যুক্তি ও গণিত", (
        r"(?:সমাধান সেট|সমীকরণ|অনুপাত|শতকরা|শতাংশ|লাভ.?ক্ষতি|সুদ|মুনাফা|চক্রবৃদ্ধি|"
        r"গড় নির্ণয়|গসাগু|লসাগু|ভগ্নাংশ|পূর্ণসংখ্যা|বর্গমূল|ঘনমূল|ত্রিভুজ|বৃত্ত|"
        r"ক্ষেত্রফল|পরিসীমা|আয়তন|ব্যাসার্ধ|উচ্চতা|কোণ|বিন্যাস সংখ্যা|সম্ভাবনা|"
        r"মান কত|x এর মান|y এর মান|কত টাকা|কতটি সংখ্য|\d\s*[x×+−=<>≤≥/²³])")),
    ("সাধারণ বিজ্ঞান", (
        r"(?:পদার্থবিজ্ঞান|রসায়ন|জীববিজ্ঞান|জীবাণু|ব্যাকটেরিয়া|ভাইরাস|কোষ|"
        r"পরমাণু|অণু|ইলেকট্রন|প্রোটন|নিউট্রন|মহাকর্ষ|আলোক|তাপ|শক্তি|বলবিদ্যা|"
        r"অম্ল|ক্ষার|যৌগ|মৌল|রাসায়নিক|ভিটামিন|হরমোন|রক্ত|মানবদেহ|উদ্ভিদ|প্রাণী|"
        r"জিন|ডিএনএ|রোগের জীবাণু)")),
    ("কম্পিউটার ও আইসিটি", (
        r"(?:কম্পিউটার|ইন্টারনেট|ওয়েবসাইট|সফটওয়্যার|হার্ডওয়্যার|প্রোগ্রামিং|"
        r"ডেটাবেজ|অপারেটিং সিস্টেম|নেটওয়ার্ক|সাইবার|কৃত্রিম বুদ্ধিমত্তা|"
        r"তথ্য ও যোগাযোগ প্রযুক্তি|আইসিটি|বাইট|বিট|অ্যালগরিদম|ডিজিটাল)")),
    ("নৈতিকতা ও সুশাসন", (
        r"(?:নৈতিকতা|সুশাসন|মূল্যবোধ|জবাবদিহি|স্বচ্ছতা|দুর্নীতি|সততা|"
        r"মানবাধিকার|সুশাসনের|নৈতিক আদর্শ|আইনের শাসন)")),
    ("আন্তর্জাতিক বিষয়াবলি", (
        r"(?:জাতিসংঘ|ইউনেস্কো|ইউনিসেফ|বিশ্বব্যাংক|আন্তর্জাতিক মুদ্রা তহবিল|আইএমএফ|"
        r"ন্যাটো|সার্ক|আসিয়ান|ওআইসি|ইউরোপীয় ইউনিয়ন|বিশ্ব বাণিজ্য সংস্থা|"
        r"আন্তর্জাতিক আদালত|বিশ্বযুদ্ধ|শীতল যুদ্ধ|কোন দেশের রাজধানী|"
        r"আন্তর্জাতিক সম্পর্ক|বিশ্বের কোন দেশ|কোন মহাদেশ|চুক্তি স্বাক্ষর)")),
    ("ভূ গোল ও পরিবেশ", (
        r"(?:ভূগোল|ভূ গোল|পরিবেশ|জলবায়ু|আবহাওয়া|মহাদেশ|মহাসাগর|অক্ষাংশ|দ্রাঘিমাংশ|"
        r"ভূমিকম্প|আগ্নেয়গিরি|মরুভূমি|হিমবাহ|ব-দ্বীপ|নদীর উৎপত্তি|নদীর দৈর্ঘ্য|"
        r"পাহাড়(?:ি|ে|ের|সমূহ)|পর্বত|সাগর|সমুদ্র|দ্বীপ|বনভূমি|বৃষ্টিপাত|ঘূর্ণিঝড়|"
        r"জনসংখ্যার ঘনত্ব|প্রাকৃতিক সম্পদ|বায়ুমণ্ডল|ওজোন স্তর|বৈশ্বিক উষ্ণতা)")),
    ("বাংলাদেশ বিষয়াবলি", (
        r"(?:বাংলাদেশ|বঙ্গবন্ধু|মুক্তিযুদ্ধ|মুজিবনগর|ছয়.?দফা|৬.?দফা|সংবিধান|"
        r"জাতীয় সংসদ|রাষ্ট্রপতি|প্রধানমন্ত্রী|বাংলাদেশের|বাংলার|পাল শাসন|পাহাড়পুর|"
        r"সোমপুর মহাবিহার|প্রাচীন জনপদ|হরিকেল|ট্রেডিং কর্পোরেশন|রাজস্ব|"
        r"অর্থবছর|রপ্তানি|আমদানি|বেগম রোকেয়া|বিসিএস|স্থানীয় সরকার|"
        r"মন্ত্রণালয়|বাংলাদেশ সরকার|বাংলাদেশি|জাতীয় দিবস|জাতীয় স্মৃতিসৌধ)")),
    ("মানসিক দক্ষতা ও অ্যানালিটিক্যাল", (
        r"(?:ধারার পরবর্তী|পরবর্তী সংখ্যা|সংখ্যার ধারা|বর্ণের ধারা|যুক্তি|"
        r"সাদৃশ্য|বেমানান|কোডিং|ডিকোডিং|বিন্যাস ও সমাবেশ|"
        r"কোনটি ভিন্ন|সম্পর্ক নির্ণয়|দিক নির্ণয়|পাজল|বিশ্লেষণী দক্ষতা)")),
]

COMPILED_SUBJECT_RULES = []
for subject, patterns in SUBJECT_RULES:
    compiled_patterns = []
    for pattern in patterns:
        try:
            compiled_patterns.append(re.compile(pattern, re.I))
        except re.error as exc:
            raise ValueError(f"Invalid subject rule for {subject}: {pattern!r}: {exc}") from exc
    COMPILED_SUBJECT_RULES.append((subject, tuple(compiled_patterns)))


def classify_question_subject(question: dict) -> tuple[str, float, list[str]]:
    """Classify from the question itself; uncertain/tied results remain unassigned."""
    text = " ".join(str(question.get(key, "") or "") for key in (
        "question", "option_a", "option_b", "option_c", "option_d"
    ))
    text = unicodedata.normalize("NFC", text).casefold()
    scores: dict[str, int] = {}
    evidence: dict[str, list[str]] = {}
    for subject, patterns in COMPILED_SUBJECT_RULES:
        hits = [pattern.pattern for pattern in patterns if pattern.search(text)]
        if hits:
            scores[subject] = len(hits)
            evidence[subject] = hits
    # A short English title/name embedded in a Bengali question is a useful
    # English-literature clue, but ordinary Latin digits/formulae are excluded.
    question_text = str(question.get("question", "") or "")
    latin_words = re.findall(r"[A-Za-z]{3,}", question_text)
    if len(latin_words) >= 3:
        scores["ইংরেজি"] = scores.get("ইংরেজি", 0) + 1
        evidence.setdefault("ইংরেজি", []).append("english_title_or_stem")
    if not scores:
        return "বিষয় শনাক্ত হয়নি", 0.0, []
    ranked = sorted(scores.items(), key=lambda item: item[1], reverse=True)
    best_subject, best_score = ranked[0]
    second_score = ranked[1][1] if len(ranked) > 1 else 0
    # One unambiguous subject clue may be used as a provisional assignment.
    # Close scores are ambiguous and must be reviewed instead of guessed.
    if best_score == second_score:
        return "বিষয় শনাক্ত হয়নি", 0.0, []
    confidence = min(0.95, 0.55 + 0.12 * best_score + 0.08 * (best_score - second_score))
    return best_subject, round(confidence, 2), evidence[best_subject]


def assign_subjects(questions: list[dict], raw_text: str) -> tuple[list[dict], list[tuple[str, int]], str]:
    """Never assign a subject by slicing questions according to summary counts."""
    distribution = extract_subject_distribution(raw_text)
    for question in questions:
        subject, confidence, evidence = classify_question_subject(question)
        question["subject"] = subject
        question["subject_confidence"] = confidence
        question["subject_evidence"] = evidence
        question["subject_review_required"] = subject == "বিষয় শনাক্ত হয়নি" or confidence < 0.7
    return questions, distribution, "question_level_keyword_classifier_with_manual_review"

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
        try:
            with csv_out.open("r", encoding="utf-8-sig", newline="") as existing_file:
                existing_header = next(csv.reader(existing_file))
            existing_draft = json.loads(draft_out.read_text(encoding="utf-8"))
            has_subject = "subject" in existing_header and all("subject" in q for q in existing_draft.get("questions", []))
        except (OSError, StopIteration, json.JSONDecodeError):
            has_subject = False
        if has_subject:
            print(f"SKIP (already processed with subject field): {pdf}")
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
    questions, subject_distribution, subject_detection = assign_subjects(questions, native_text or ocr_text)
    draft = {
        "schema_version": 1,
        "source_pdf": str(pdf).replace("\\", "/"),
        "source_name": pdf.stem,
        "page_count": len(images),
        "language": "ben+eng",
        "structured_parse_source": selected_variant,
        "status": "draft_needs_review",
        "question_count_detected": len(questions),
        "subject_detection": subject_detection,
        "subject_distribution": [{"subject": name, "question_count": count} for name, count in subject_distribution],
        "questions": questions,
    }
    draft_out.write_text(json.dumps(draft, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    csv_out.parent.mkdir(parents=True, exist_ok=True)
    csv_fields = [
        "exam_folder", "source_pdf", "subject", "question_number", "question",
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
                "subject": question.get("subject", "বিষয় শনাক্ত হয়নি"),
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
        "subject_detection": subject_detection,
        "subject_distribution": [{"subject": name, "question_count": count} for name, count in subject_distribution],
        "questions_with_subject": sum(bool(q.get("subject")) and q["subject"] != "বিষয় শনাক্ত হয়নি" for q in questions),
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
