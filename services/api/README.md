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

## Universal status mirror retry

When the Durable Object status store is configured, status changes and payload edits enqueue versioned D1 mirror records. Draft edits, verification metadata, review approvals, publishing, status changes, and deletes are mirrored; deletes use a versioned tombstone so a delayed retry cannot resurrect the removed question. The scheduled Worker retries due D1 mirrors every 15 minutes and acknowledges an item only after the D1 write/delete and replica-version record succeed. Outbox reads scan beyond deferred items so a large retry backlog cannot starve later due records. Failed items use capped exponential backoff; a newer mutation replaces an older pending version for the same question. Admins can inspect the Firebase sync counts and a bounded sample of pending status mirrors through the existing Universal Review sync status action, or request an immediate status-mirror retry with `action: retryStatusMirror`.

If the Durable Object binding is absent, the API continues using the existing D1 fallback. This retry queue does not make D1 and Durable Objects a distributed atomic transaction; failed mirrors remain queued for a later scheduled retry. Firebase continues to receive Published questions only.

## BCS GitHub fallback and database writes

The single runtime GitHub source is `data/bcs_db/dataset/bcs_preliminary_question_bank.json`; no other dataset folder is read. Universal student question reads use Cloudflare D1 first. If D1 reads fail, including the daily row-read quota limit, the Worker reads this canonical JSON directly. The GitHub fallback does not make a Firestore query, so it remains available while the Firebase Firestore quota is exhausted.

Only dataset rows whose synchronized `status` is exactly `published` are exposed. Draft, Review, missing-status, and deleted rows remain hidden. Canonical `q_<sha256>` IDs are derived from the same normalized question/options identity used by the Universal importer, so IDs remain stable without a D1 lookup. Repeated exam appearances are grouped under one canonical question ID and preserve their exam history. Question-list responses never include answer keys.

For Universal BCS answer-key lookup and answer checking, the Worker tries the published D1 payload first and then the published GitHub JSON row. The answer is returned only when the canonical JSON status is `published` and the correct option is valid. Existing Firebase answer fallback remains available after the GitHub path for compatibility. Admin edits, Review decisions, and Publish actions remain writes to D1 `universal_*` tables. The scheduled Worker continues syncing status changes from D1 to the canonical GitHub JSON with versioned retries; published Universal records are also mirrored to Firebase every 15 minutes.

When D1 is unavailable, Dashboard fallback reports the Published Universal question count and canonical subject count from GitHub JSON. D1-only Draft/Review, model-test, notice, and circular counts are explicitly marked unavailable rather than guessed. The only GitHub write-back is a versioned, retryable update of the `status` field; question text, options, answers, explanations, images, exam history, and taxonomy are never changed by status synchronization.
