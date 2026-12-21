# ChakriQ Question Bank — Source & Collection Plan

## Goal
Build a verified Bangladesh job-exam question bank, beginning with BCS, Primary Teacher Recruitment, NTRCA, Bank Recruitment, and Ministry/Directorate recruitment exams.

This plan does not treat third-party answer keys or AI-generated answers as authoritative. Every historical question must retain its exam/year/source provenance and pass human review before publication.

## Collection priorities
1. BCS (Preliminary first; then other stages where objective questions exist)
2. Primary Teacher Recruitment
3. NTRCA
4. Bank Recruitment (Bangladesh Bank and individual bank recruitment exams)
5. Ministry, department and directorate recruitment exams

## Recommended initial target
The following is a planning allocation, not a claim that these questions have already been collected.

| Exam group | Initial target |
|---|---:|
| BCS | 2,500 |
| Primary Teacher Recruitment | 1,800 |
| NTRCA | 1,500 |
| Bank Recruitment | 2,000 |
| Ministry/Directorate | 2,200 |
| **Total** | **10,000** |

Targets can be rebalanced based on the availability of lawful source material and verified question papers.

## Source hierarchy
- **Tier 1 — Official:** BPSC, DPE, NTRCA, Bangladesh Bank, individual bank and recruiting-agency websites, ministry/directorate websites. Use official question papers, answer keys, syllabi, notices and exam metadata when published.
- **Tier 2 — Licensed:** Publishers, coaching providers, teachers or question-bank owners who grant written permission or a suitable licence for digitization and in-app distribution.
- **Tier 3 — Reference only:** Public discussion sites and third-party archives. Use them to locate leads and cross-check metadata; do not assume that public accessibility grants republication rights.
- **Original content:** ChakriQ-authored questions may be added with a named author/reviewer and supporting factual references.

## Required record fields
Each question should include:
- subject, chapter and topic
- questionText and options A–D
- correctOptionKey and explanation
- exam group, exam name, year, stage and set
- source title, source URL or document reference, page/question number
- rights status / permission reference
- verification status, reviewer and review date
- difficulty and publication status

## Import and review rules
1. Import all source material as draft.
2. Preserve the original question wording and source reference during transcription; record editorial corrections separately.
3. Never publish a question with a missing/uncertain answer.
4. AI/OCR may assist transcription and formatting only. AI-inferred answers must be marked for mandatory human verification.
5. Detect duplicates within a subject and across exam appearances. A repeated question should retain multiple exam/year appearances rather than create needless copies.
6. Keep answer keys separate from student-readable question documents, following the existing questionAnswers pattern.
7. Publish only after checking question, four options, answer, explanation, source and reuse permission.
8. Do not delete or overwrite existing questions or student data during imports.

## Initial collection checklist
- [ ] BCS Preliminary: collect official/publicly released papers and licensed compilations; record BCS number and year.
- [ ] Primary Teacher: record recruitment cycle, year and exam stage.
- [ ] NTRCA: record registration exam cycle, level and subject.
- [ ] Bank: record institution, post, year and exam stage.
- [ ] Ministry/Directorate: record recruiting authority, post, year and stage.
- [ ] Obtain permission/licence for any publisher-owned compilation intended for redistribution.
- [ ] Verify answers against official keys where available; otherwise use two independent subject reviewers.
- [ ] Import in small batches, inspect the admin preview/report, then publish reviewed batches.

## Official starting points
- BPSC: https://bpsc.gov.bd/
- Directorate of Primary Education: https://dpe.gov.bd/
- NTRCA: https://ntrca.gov.bd/
- Bangladesh Bank e-Recruitment: https://erecruitment.bb.org.bd/
- Bangladesh National Portal: https://bangladesh.gov.bd/
- Teletalk All Jobs: https://alljobs.teletalk.com.bd/

Official portals may publish notices and syllabi without publishing historical question papers. Record the exact document used for each imported batch; do not infer that a question came from an official source just because the exam authority is named.

## Existing ChakriQ import support
The current admin panel already supports manual entry, Excel/CSV import, PDF/image OCR, exam-wise metadata, draft review and publication. Use the existing workflow; do not bypass it with direct unreviewed Firestore writes.

Template: data/templates/questions.csv
Import guide: docs/QUESTION-IMPORT.md
