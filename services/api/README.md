# ChakriQ API

Cloudflare Worker API foundation. The Worker is the trusted boundary for authentication checks, question delivery, answer validation, test submissions, admin permissions, imports, and audit logging.

## Chapter Practice backend

Chapter Practice uses the CONTENT_DB D1 database and a four-level catalog:

subject → chapter → topic → subtopic

### Read the published catalog

Authenticated students and admins can call:

POST /chapter-practice/catalog

Header: Authorization: Bearer <Firebase ID token>

Body:

    {"action":"list"}

The response contains a flat nodes list and nested tree. Student accounts receive published nodes only; admins receive both published and draft nodes. On first read, subject and chapter nodes are seeded from existing published questions. Topic/subtopic nodes are seeded when those fields exist on mirrored question records.

### Manage catalog nodes

Only a Firebase user with the trusted admin: true custom claim can write:

    {"action":"upsert","type":"subject","subjectId":"en","title":"English","status":"published","sortOrder":1}
    {"action":"upsert","type":"chapter","parentId":"<subject-node-id>","title":"Grammar"}
    {"action":"upsert","type":"topic","parentId":"<chapter-node-id>","title":"Parts of Speech"}
    {"action":"upsert","type":"subtopic","parentId":"<topic-node-id>","title":"Noun"}
    {"action":"delete","id":"<node-id>"}

Allowed parent levels are enforced by the API. Deleting a node deletes its descendants. Setting a node to draft hides it and its descendants from the student catalog. The admin UI can edit existing nodes and assign optional topic/subtopic metadata to manual and CSV-imported questions. These fields are mirrored to D1 when the question is published.

### Filter published questions

POST /questions/list accepts optional subjectId, chapter, topicId, and subtopicId. Question mirror records keep topic metadata, but answer keys remain in the separate protected answer table.

Practice attempts record topicId and subtopicId in Firestore and in the D1 fallback history store. Existing D1 attempt tables are upgraded additively when the Worker initializes.

## Local development

Install Node.js 22+ and Wrangler 4, then run:

    cd services/api
    npx wrangler dev --config wrangler.toml

Health check: GET /health.

## Deployment

The GitHub Actions workflow deploys from main when services/api/** changes. Configure repository secrets CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID before enabling deployment.


## Universal BCS student compatibility

When the app uses the Cloudflare fallback for `POST /questions/list`, the API returns both legacy published MCQs and rows from `universal_questions` whose status is exactly `published`. Universal BCS records are mapped to the existing student response shape: canonical app subject ID, taxonomy label as the chapter fallback, question/explanation images, and all BCS exam appearances. The answer field is never included in the list response.

For Universal IDs (`q_<sha256>`), `POST /questions/answer-key` and `POST /questions/check-answer` read the answer only from the protected D1 payload after verifying that the question is published. Existing legacy Firestore/D1 answer paths remain unchanged.

**Important:** Draft and Review Universal questions remain hidden from students. An Admin must complete human verification before publishing a new Draft/Review question. Editing a verified draft resets verification to pending. A question that is already `published` is treated as approved: it does not require a second human-verification step. All published Universal questions, including older published records without verification metadata, are eligible for mirroring into Firestore `questions` and the protected `questionAnswers` document using the same canonical `q_<sha256>` ID. The sync process preserves existing verification metadata and does not fabricate verification details. If Firestore returns quota exhaustion or a transient server error, a D1 sync queue retains the pending mirror and the Worker retries up to 25 questions every 15 minutes. Permanent mirror failures are recorded for an Admin retry through `POST /admin/universal-review` with `action: retryFirebaseSync`. The original Firebase-to-D1 published-question sync and legacy content tables remain unchanged.
