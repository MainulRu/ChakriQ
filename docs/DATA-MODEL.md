# Initial Data Model

## Chapter Practice catalog

The Cloudflare D1 chapter_practice_nodes table stores the published navigation hierarchy:

- id, parent_id
- type: subject | chapter | topic | subtopic
- subject_id, title
- sort_order, status: draft | published
- updated_at

Parent levels are validated by the Worker. Student catalog reads return published nodes only. Existing subject/chapter pairs are seeded from published question records; topic/subtopic nodes are seeded when those fields are present.

## questions

One canonical record per unique question:
- id
- subjectId, chapter, optional topicId/topic and subtopicId/subtopic
- questionText
- options: keyed options (A-D or configurable)
- correctOptionKey (stored separately in the admin-only answer record)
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

Practice attempts store subject, chapter, optional topic/subtopic, selected answer, correct answer, correctness, and timestamp. Store test session state and final server-calculated result separately. Submission IDs must be idempotent to prevent duplicate result creation.
