import argparse
import csv
import json
import re
from pathlib import Path

from docx import Document


def norm(value):
    return re.sub(r"\\s+", " ", value).strip()


QUESTION_RE = re.compile(r"^([০-৯0-9]+)\\.\\s*(?:\\[([^\\]]+)\\]\\s*)?(.*)")
OPTION_RE = re.compile(r"(?:^|\\s)([কখগঘ])\\)\\s*")
ANSWER_RE = re.compile(r"^উত্তর:\\s*([কখগঘ])")
DIGITS = str.maketrans("০১২৩৪৫৬৭৮৯", "0123456789")


def parse_metadata(chapter, topic):
    result = {
        "chapter_no": None,
        "topic_no": None,
        "topic_name": None,
        "topic_question_count": None,
    }

    chapter_match = re.match(r"^অধ্য[াা]য়\\s*([০-৯0-9]+)", chapter)
    if chapter_match:
        result["chapter_no"] = int(chapter_match.group(1).translate(DIGITS))

    topic_match = re.match(
        r"^টপিক\\s*([০-৯0-9]+\\s*\\.\\s*[০-৯0-9]+)\\s*[·:]\\s*(.+)",
        topic,
    )
    if not topic_match:
        return result

    result["topic_no"] = re.sub(r"\\s+", "", topic_match.group(1)).translate(DIGITS)
    name = topic_match.group(2)
    range_match = re.search(
        r"প্রশ্ন\\s*([০-৯0-9]+)\\s*[–—-]\\s*([০-৯0-9]+)",
        name,
    )
    if range_match:
        start, end = (
            int(value.translate(DIGITS)) for value in range_match.groups()
        )
        if end >= start:
            result["topic_question_count"] = end - start + 1
        name = name[:range_match.start()].rstrip(" (—–-")

    result["topic_name"] = name.strip() or None
    return result


def parse_docx(path):
    lines = [
        norm(line)
        for paragraph in Document(path).paragraphs
        for line in paragraph.text.splitlines()
        if norm(line)
    ]
    rows = []
    current = None
    chapter = ""
    topic = ""
    mode = "question"

    def finish():
        if current is not None:
            rows.append(current)

    for line in lines:
        question_match = QUESTION_RE.match(line)
        if question_match:
            finish()
            current = {
                "number": question_match.group(1),
                "exam": question_match.group(2) or "",
                "question": question_match.group(3),
                "chapter": chapter,
                "topic": topic,
                **parse_metadata(chapter, topic),
                "options": {},
                "answer": "",
                "explanation": "",
            }
            mode = "question"
            continue

        if line.startswith(("অধ্যায়", "অধ্যায়")):
            chapter = line
            topic = ""
            continue
        if line.startswith("টপিক"):
            topic = line
            continue
        if current is None:
            continue

        if line.startswith("উত্তর:"):
            answer_match = ANSWER_RE.match(line)
            current["answer"] = answer_match.group(1) if answer_match else ""
            mode = "answer"
            continue
        if line.startswith("ব্যাখ্যা:"):
            current["explanation"] = line.split(":", 1)[1].strip()
            mode = "explanation"
            continue

        option_matches = list(OPTION_RE.finditer(line))
        if option_matches:
            for index, match in enumerate(option_matches):
                end = (
                    option_matches[index + 1].start()
                    if index + 1 < len(option_matches)
                    else len(line)
                )
                current["options"][match.group(1)] = line[match.end():end].strip(" |")
            mode = "options"
            continue

        if mode == "question":
            current["question"] += " " + line
        elif mode == "explanation":
            current["explanation"] += " " + line
        elif mode == "options" and current["options"]:
            last_option = list(current["options"])[-1]
            current["options"][last_option] += " " + line

    finish()
    return rows


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", default="data/input-docx/input")
    parser.add_argument("--output", default="data/input-docx/output")
    args = parser.parse_args()

    input_dir = Path(args.input)
    output_dir = Path(args.output)
    output_dir.mkdir(parents=True, exist_ok=True)

    all_rows = []
    input_files = sorted(input_dir.glob("*.docx"))
    for source_file in input_files:
        for row in parse_docx(source_file):
            row["source_file"] = source_file.name
            all_rows.append(row)

    seen_questions = set()
    review_rows = []
    for row in all_rows:
        reasons = []
        metadata_fields = (
            "chapter_no",
            "topic_no",
            "topic_name",
            "topic_question_count",
        )
        if any(row[field] is None for field in metadata_fields):
            reasons.append("missing_topic_metadata")
        if not row["question"] or not row["exam"]:
            reasons.append("missing_question_or_exam")
        if set(row["options"]) != set("কখগঘ") or not all(row["options"].values()):
            reasons.append("invalid_options")
        if row["answer"] not in row["options"]:
            reasons.append("invalid_answer")
        if not row["explanation"]:
            reasons.append("missing_explanation")

        question_key = re.sub(r"\\s+", " ", row["question"]).strip()
        if question_key in seen_questions:
            reasons.append("duplicate_question_text")
        seen_questions.add(question_key)

        row["review_reasons"] = reasons
        if reasons:
            review_rows.append(row)

    (output_dir / "questions.json").write_text(
        json.dumps(all_rows, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    fields = [
        "source_file", "number", "exam", "chapter", "chapter_no",
        "topic", "topic_no", "topic_name", "topic_question_count",
        "question", "ক", "খ", "গ", "ঘ", "answer", "explanation",
        "review_reasons",
    ]
    for filename, rows in (
        ("questions.csv", all_rows),
        ("review-required.csv", review_rows),
    ):
        with (output_dir / filename).open(
            "w", encoding="utf-8-sig", newline=""
        ) as output_file:
            writer = csv.DictWriter(output_file, fieldnames=fields)
            writer.writeheader()
            for row in rows:
                csv_row = {field: row.get(field, "") for field in fields}
                csv_row.update(row["options"])
                csv_row["review_reasons"] = ";".join(row["review_reasons"])
                writer.writerow(csv_row)

    report = {
        "input_files": len(input_files),
        "candidates": len(all_rows),
        "review_required": len(review_rows),
        "metadata_missing": sum(
            1 for row in all_rows
            if any(row[field] is None for field in (
                "chapter_no", "topic_no", "topic_name", "topic_question_count"
            ))
        ),
        "note": (
            "Structural validation only; topic_question_count is calculated "
            "from the explicit source question range, not the canonical bank total. "
            "Verify against source PDF before import."
        ),
    }
    (output_dir / "validation-report.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    if not all_rows:
        raise SystemExit("No DOCX questions found")


if __name__ == "__main__":
    main()
