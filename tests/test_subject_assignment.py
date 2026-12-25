"""Regression tests for question-level subject assignment in PDF extraction."""
import importlib.util
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "scripts" / "extract-exam-pdf.py"
SPEC = importlib.util.spec_from_file_location("extract_exam_pdf", SCRIPT)
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)


class SubjectAssignmentTests(unittest.TestCase):
    def test_subject_summary_order_is_never_used_as_question_order(self):
        questions = [
            {"question_number": 1, "question": "পাহাড়পুরের সোমপুর মহাবিহার বাংলার কোন শাসন আমলের স্থাপত্য?"},
            {"question_number": 2, "question": "মুজিবনগর সরকারকে গার্ড অব অনার নেতৃত্ব দেন কে?"},
            {"question_number": 23, "question": "The Foreshadowing of Bangladesh গ্রন্থটির লেখক কে?"},
            {"question_number": 31, "question": "নিচের কোন ভগ্নাংশটি ২/৩ হতে বড়?"},
        ]
        raw = """বিষয় অনুযায়ী প্রশ্ন
ইংরেজি (English) ৩৪টি
বাংলা (Bangla) ৩৪টি
বাংলাদেশ বিষয়াবলি (Bangladesh Affairs) ২৭টি
প্রশ্ন ও উত্তর"""
        assigned, distribution, method = MODULE.assign_subjects(questions, raw)
        by_number = {q["question_number"]: q["subject"] for q in assigned}
        self.assertEqual(by_number[1], "বাংলাদেশ বিষয়াবলি")
        self.assertEqual(by_number[2], "বাংলাদেশ বিষয়াবলি")
        self.assertEqual(by_number[23], "ইংরেজি")
        self.assertEqual(by_number[31], "গাণিতিক যুক্তি ও গণিত")
        self.assertEqual(method, "question_level_keyword_classifier_with_manual_review")
        self.assertEqual(distribution[0][0], "ইংরেজি")

    def test_english_words_in_a_bengali_question_do_not_force_english_subject(self):
        question = {
            "question": "১৯৯১ সালের Business International-এর সমীক্ষায় জীবনযাত্রার ব্যয়ভার (Living cost) সবচেয়ে বেশি কোথায়?"
        }
        subject, confidence, evidence = MODULE.classify_question_subject(question)
        self.assertEqual(subject, "বিষয় শনাক্ত হয়নি")
        self.assertEqual(confidence, 0.0)
        self.assertEqual(evidence, [])

    def test_laptop_is_classified_as_ict(self):
        question = {"question": "‘ল্যাপটপ’ হলো এক ধরনের-", "option_d": "ছোট কম্পিউটার"}
        subject, confidence, evidence = MODULE.classify_question_subject(question)
        self.assertEqual(subject, "কম্পিউটার ও আইসিটি")

    def test_uncertain_question_is_not_forced_into_a_subject(self):
        question = {"question": "নিচের কোনটি সঠিক?"}
        subject, confidence, evidence = MODULE.classify_question_subject(question)
        self.assertEqual(subject, "বিষয় শনাক্ত হয়নি")
        self.assertEqual(confidence, 0.0)
        self.assertEqual(evidence, [])


if __name__ == "__main__":
    unittest.main()
