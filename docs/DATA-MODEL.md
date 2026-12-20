# Initial Data Model

## questions

One canonical record per unique question:
- id
- subjectId, chapterId
- questionText
- options: keyed options (A-D or configurable)
- correctOptionKey
- explanation
- difficulty
- status: draft | review | published | archived
- createdAt, updatedAt, createdBy

## exams

- id, title, examType, organization
- year, stage (preliminary | written | other)
- setName, examDate

## question_exam_history

One record for each verified appearance:
- id, questionId, examId
- questionNumber
- sourceReference
- verifiedAt, verifiedBy

The exam-frequency badge is the count of unique verified exam appearances. If an imported question matches an existing canonical question, link the new exam appearance to that question instead of creating a duplicate question.

## attempts and results

Store test session state and final server-calculated result separately. Submission IDs must be idempotent to prevent duplicate result creation.
