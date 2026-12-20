# ChakriQ Question Import & Publishing

## Four input paths
1. Quick manual entry.
2. Excel/CSV bulk import (XLSX/XLS/CSV supported in the admin web panel).
3. PDF/Image text extraction. Text PDFs use PDF.js; scanned pages and images use Tesseract.js OCR. OCR output is untrusted and must be checked manually.
4. Exam-wise import metadata (exam, year, stage, set, date, source and notes) attached to questions imported while that exam context is active.

## Question schema
`questions/{id}`: subjectId, subject, chapter, questionText, options {A,B,C,D}, correctOptionKey, explanation, difficulty, status, exam, source, createdAt, createdBy, updatedAt.

## Review workflow
All new imports default to draft. Admins can keep a question in review or publish after checking the answer, options, source, subject, chapter and exam metadata. Students can read only published questions.

## Admin authorization
The admin panel requires Firebase Authentication custom claim `admin: true`. Do not use a client-side email allowlist or a Firestore document that users can create themselves. Set the claim only with a trusted Firebase Admin SDK environment, for example:
```js
await getAuth().setCustomUserClaims(uid, { admin: true });
```
Preserve any existing custom claims when setting this claim in a real deployment. After changing claims, the user must sign out and sign in again (or refresh their ID token).

## Import template
Columns: `subject,chapter,question,option_a,option_b,option_c,option_d,correct_option,explanation,difficulty,question_number`.

## Limitations
- OCR extraction produces editable text, not guaranteed structured MCQ records. An administrator must map and verify each question before saving.
- Duplicate detection is a best-effort normalized text comparison within the same subject.
- Exam-wise context is attached to subsequent imports in the current admin session.
