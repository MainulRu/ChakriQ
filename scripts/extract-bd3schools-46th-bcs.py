from __future__ import annotations

import csv
import json
import re
from pathlib import Path

import requests
from bs4 import BeautifulSoup

URL = "https://bd3schools.com/bcs/46th-bcs-question-solution"
OUT = Path("data/source-papers/46th-bcs-2024")
CSV_PATH = OUT / "46th-bcs-2024-draft.csv"
JSON_PATH = OUT / "46th-bcs-2024-source-metadata.json"

DIGITS = "০১২৩৪৫৬৭৮৯"
NUMBER = re.compile(r"^\s*([০-৯0-9]{1,3})[.)।]\s*(.*?)\s*$")
OPTION = re.compile(r"^\s*([কখগঘABCD])\)\s*(.*?)\s*$", re.I)
ANSWER = re.compile(r"সঠিক\s*উত্তর\s*[:：]\s*([কখগঘABCD])\)\s*(.*)", re.I)
OPTION_MAP = {"ক": "A", "খ": "B", "গ": "C", "ঘ": "D",
              "a": "A", "b": "B", "c": "C", "d": "D"}

response = requests.get(URL, timeout=45, headers={"User-Agent": "ChakriQ source transcription/1.0"})
response.raise_for_status()
soup = BeautifulSoup(response.text, "html.parser")

records = []
seen = set()
for heading in soup.find_all(["h2", "h3", "h4"]):
    heading_text = heading.get_text(" ", strip=True)
    match = NUMBER.match(heading_text)
    if not match:
        continue

    container = heading
    while container and container.name != "li":
        container = container.parent
    if not container:
        continue

    text_lines = [x.strip() for x in container.get_text("\n", strip=True).splitlines() if x.strip()]
    q_match = NUMBER.match(heading_text)
    question_text = q_match.group(2).strip()
    options = {}
    answer_key = ""
    explanation = ""
    answer_index = None

    for index, line in enumerate(text_lines):
        opt = OPTION.match(line)
        if opt:
            key = OPTION_MAP.get(opt.group(1).lower(), OPTION_MAP.get(opt.group(1)))
            if key:
                options[key] = opt.group(2).strip()
        ans = ANSWER.search(line)
        if ans:
            answer_key = OPTION_MAP.get(ans.group(1).lower(), OPTION_MAP.get(ans.group(1), ""))
            answer_index = index
        if line.strip() == "ব্যাখ্যা":
            explanation = "\n".join(text_lines[index + 1:]).strip()

    if not question_text or len(options) != 4:
        continue

    number = match.group(1)
    if number in seen:
        continue
    seen.add(number)

    # The source page appends the subject/category link at the end of each question block.
    category = "বিসিএস প্রিলিমিনারি"
    category_names = ("ইংরেজি", "বাংলা", "বাংলাদেশ বিষয়াবলি", "ভূগোল ও পরিবেশ",
                      "গাণিতিক যুক্তি ও গণিত", "সাধারণ বিজ্ঞান", "কম্পিউটার ও আইসিটি",
                      "নৈতিকতা ও সুশাসন", "আন্তর্জাতিক বিষয়াবলি",
                      "মানসিক দক্ষতা ও অ্যানালিটিক্যাল")
    for label in reversed(text_lines):
        if label in category_names:
            category = label
            break
    explanation = re.sub(r"\n(?:ইংরেজি|বাংলা|বাংলাদেশ বিষয়াবলি|ভূগোল ও পরিবেশ|গাণিতিক যুক্তি ও গণিত|সাধারণ বিজ্ঞান|কম্পিউটার ও আইসিটি|নৈতিকতা ও সুশাসন|আন্তর্জাতিক বিষয়াবলি|মানসিক দক্ষতা ও অ্যানালিটিক্যাল)\n·[\s\S]*?ভুল উত্তর জানান\s*$", "", explanation).strip()

    records.append({
        "subject": category,
        "chapter": "৪৬তম বিসিএস প্রিলিমিনারি ২০২৪",
        "question": question_text,
        "option_a": options.get("A", ""),
        "option_b": options.get("B", ""),
        "option_c": options.get("C", ""),
        "option_d": options.get("D", ""),
        "correct_option": answer_key,
        "explanation": explanation,
        "difficulty": "medium",
        "question_number": number,
    })

if len(records) < 190:
    raise SystemExit(f"Extraction incomplete: only {len(records)} questions parsed; expected at least 190.")
if any(not row["correct_option"] for row in records):
    raise SystemExit("Some extracted questions have no answer key; refusing to write incomplete CSV.")

OUT.mkdir(parents=True, exist_ok=True)
fields = ["subject", "chapter", "question", "option_a", "option_b", "option_c", "option_d",
          "correct_option", "explanation", "difficulty", "question_number"]
with CSV_PATH.open("w", newline="", encoding="utf-8-sig") as f:
    writer = csv.DictWriter(f, fieldnames=fields)
    writer.writeheader()
    writer.writerows(records)

bn_to_ascii = str.maketrans("০১২৩৪৫৬৭৮৯", "0123456789")
missing_question_numbers = sorted(set(range(1, 201)) - {
    int(row["question_number"].translate(bn_to_ascii)) for row in records
})

metadata = {
    "exam": "46th BCS Preliminary",
    "year": 2024,
    "source_title": "৪৬তম বিসিএস প্রশ্ন সমাধান (ব্যাখ্যাসহ)",
    "source_url": URL,
    "source_type": "third_party_reference",
    "rights_status": "pending",
    "verification_status": "pending",
    "publication_status": "draft_only",
    "source_question_count_reported": 196,
    "extracted_question_count": len(records),
    "missing_question_numbers": missing_question_numbers,
    "answer_key_source": "bd3schools; not an official BPSC answer key",
    "notice": "Do not publish or redistribute until reuse permission is confirmed and every question/options/answer is human-verified.",
}
JSON_PATH.write_text(json.dumps(metadata, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"Extracted {len(records)} question records to {CSV_PATH}")
print(f"Metadata written to {JSON_PATH}")
