#!/usr/bin/env python3
"""Conservative OCR extraction for ChakriQ Bangla QBank PDF.
Creates review candidates only; never edits canonical JSON/CSV.
"""
import argparse, csv, json, re, sys, unicodedata
from pathlib import Path
import fitz
from PIL import Image
import pytesseract

ROOT = Path(__file__).resolve().parents[1]
DEFAULT_PDF = ROOT / "data/chapterSubjects/pdf-input/BCS_QBank_02_Bangla.pdf"
BASELINE_JSON = ROOT / "data/chapterSubjects/BCS_QBank_02_Bangla_Full.json"
OUT = ROOT / "output/bangla-qbank-pdf"

BN_DIGITS = str.maketrans("০১২৩৪৫৬৭৮৯", "0123456789")
# A question number must be followed by a separator AND whitespace.
# This deliberately rejects decimal/topic labels such as ১.১ and ২.৩.
QUESTION_NO_RE = re.compile(r"^\s*([০-৯0-9]{1,4})[.)]\s+(\S.*)$")
OPTION_MARK_RE = re.compile(r"(?<!\S)([কখগঘ])\s*[)）.ঃ:]\s*")
ANSWER_RE = re.compile(r"(?:উত্তর|সঠিক\s*উত্তর)\s*[:：\-]?\s*([কখগঘ])")
EXPLANATION_RE = re.compile(r"ব্যাখ্যা|সমাধান|বিশ্লেষণ")

def norm(value):
    value = unicodedata.normalize("NFKC", value or "").lower().translate(BN_DIGITS)
    return re.sub(r"[\W_]+", "", value, flags=re.UNICODE)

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
            end = matches[i+1].start() if i+1 < len(matches) else len(line)
            value = line[start:end].strip(" \t|")
            if value:
                opts[label] = (opts.get(label, "") + " " + value).strip()
    return opts, first_option_line

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--pdf", default=str(DEFAULT_PDF))
    ap.add_argument("--baseline", default=str(BASELINE_JSON))
    ap.add_argument("--out", default=str(OUT))
    args = ap.parse_args()
    pdf_path, out_dir = Path(args.pdf), Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)
    if not pdf_path.exists():
        print(f"ERROR: PDF not found: {pdf_path}", file=sys.stderr)
        return 2

    doc = fitz.open(pdf_path)
    pages = []
    for idx, page in enumerate(doc):
        # Keep OCR as the consistent extraction source for this PDF; its embedded
        # text layer has a custom reading order and is not reliable for parsing.
        pix = page.get_pixmap(matrix=fitz.Matrix(300/72, 300/72), alpha=False)
        image = Image.frombytes("RGB", [pix.width, pix.height], pix.samples)
        text = pytesseract.image_to_string(image, lang="ben+eng", config="--oem 1 --psm 6")
        text = text.replace("\x0c", "").strip()
        bn_count = len(re.findall(r"[\u0980-\u09FF]", text))
        pages.append({"page": idx+1, "text": text,
                      "bengali_character_count": bn_count,
                      "needs_review": bn_count < 40 or len(text) < 100})
        print(f"OCR page {idx+1}/{len(doc)}: {len(text)} chars", flush=True)

    candidates = []
    for page in pages:
        # The contents page and opening overview pages are not question pages.
        if page["page"] < 7:
            continue
        lines = [x.strip() for x in page["text"].splitlines() if x.strip()]
        starts = []
        for i, line in enumerate(lines):
            m = QUESTION_NO_RE.match(line)
            if not m:
                continue
            n = int(m.group(1).translate(BN_DIGITS))
            tail = m.group(2).strip()
            if 1 <= n <= 1100 and len(re.findall(r"[\u0980-\u09FF]", tail)) >= 2:
                starts.append((i, n, tail))
        for j, (start, qno, first_line) in enumerate(starts):
            end = starts[j+1][0] if j+1 < len(starts) else len(lines)
            block_lines = lines[start:end]
            raw = "\n".join(block_lines)
            opts, first_option_line = split_options(block_lines)
            am = ANSWER_RE.search(raw)
            qlines = [first_line]
            if first_option_line is not None:
                qlines = [first_line] + block_lines[1:first_option_line]
            else:
                qlines = [first_line] + block_lines[1:]
            question = " ".join(qlines).strip()
            question = re.sub(r"^\s*[০-৯0-9]{1,4}[.)]\s*", "", question)
            option_count = sum(bool(opts.get(k)) for k in "কখগঘ")
            # Exclude headings/stray numbered lines: a candidate needs a
            # plausible stem plus at least two detected options.
            if len(re.findall(r"[\u0980-\u09FF]", question)) < 5 or option_count < 2:
                continue
            complete = option_count == 4 and bool(am)
            reasons = []
            if not question: reasons.append("question_text_not_detected")
            if option_count < 4: reasons.append("some_options_not_detected")
            if not am: reasons.append("answer_not_detected")
            candidates.append({
                "page": page["page"], "question_number": qno, "question": question,
                "option_a": opts.get("ক",""), "option_b": opts.get("খ",""),
                "option_c": opts.get("গ",""), "option_d": opts.get("ঘ",""),
                "answer": am.group(1) if am else "", "explanation": "",
                "raw_block": raw,
                "extraction_status": "needs_human_verification" if complete else "incomplete_or_ambiguous",
                "review_reasons": reasons
            })

    baseline_questions, baseline_count = set(), 0
    bp = Path(args.baseline)
    if bp.exists():
        try:
            baseline = json.loads(bp.read_text(encoding="utf-8-sig"))
            baseline_count = len(baseline) if isinstance(baseline, list) else 0
            baseline_questions = {norm(x.get("question","")) for x in baseline
                                  if isinstance(x,dict) and x.get("question")}
        except Exception as exc:
            print(f"WARNING: baseline read failed: {exc}", file=sys.stderr)
    for c in candidates:
        q = norm(c["question"])
        c["matches_existing_question_text"] = bool(q and q in baseline_questions)

    (out_dir/"BCS_QBank_02_Bangla_OCR_Pages.json").write_text(
        json.dumps(pages,ensure_ascii=False,indent=2),encoding="utf-8")
    with (out_dir/"BCS_QBank_02_Bangla_OCR_Pages.csv").open("w",encoding="utf-8-sig",newline="") as f:
        w=csv.DictWriter(f,fieldnames=["page","bengali_character_count","needs_review","text"])
        w.writeheader()
        for p in pages: w.writerow(p)

    (out_dir/"BCS_QBank_02_Bangla_Extracted_Candidates.json").write_text(
        json.dumps(candidates,ensure_ascii=False,indent=2),encoding="utf-8")
    fields=["page","question_number","question","option_a","option_b","option_c","option_d",
            "answer","explanation","extraction_status","review_reasons",
            "matches_existing_question_text","raw_block"]
    with (out_dir/"BCS_QBank_02_Bangla_Extracted_Candidates.csv").open("w",encoding="utf-8-sig",newline="") as f:
        w=csv.DictWriter(f,fieldnames=fields); w.writeheader()
        for c in candidates:
            row=dict(c); row["review_reasons"]="; ".join(c["review_reasons"])
            w.writerow({k:row.get(k,"") for k in fields})

    report={
        "source_pdf":pdf_path.name,"total_pdf_pages":len(pages),
        "pages_needing_ocr_review":sum(p["needs_review"] for p in pages),
        "question_candidates_detected":len(candidates),
        "candidate_complete_shape_but_unverified":sum(c["extraction_status"]=="needs_human_verification" for c in candidates),
        "incomplete_or_ambiguous_candidates":sum(c["extraction_status"]!="needs_human_verification" for c in candidates),
        "candidate_text_matches_in_existing_bank":sum(c["matches_existing_question_text"] for c in candidates),
        "existing_bank_rows":baseline_count,"canonical_json_or_csv_modified":False,
        "important":"OCR output is unverified. Check every candidate against the exact PDF page before importing."
    }
    (out_dir/"BCS_QBank_02_Bangla_Validation_Report.json").write_text(
        json.dumps(report,ensure_ascii=False,indent=2),encoding="utf-8")
    print(json.dumps(report,ensure_ascii=False,indent=2))
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
