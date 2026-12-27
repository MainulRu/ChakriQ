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

The GitHub canonical dataset and `universal_admin_questions.json` are the master source for Admin Draft/Review lists and edits. Admin Draft/Review reads use the GitHub snapshot with a Durable Object overlay; mutations are stored in the Durable Object and replicated to GitHub through its independent outbox. These Admin question CRUD and Review paths do not read, write, or mirror Universal Admin question records through D1. Existing D1 data is retained untouched. Firebase remains the primary live student database; Cloudflare D1 remains a legacy/secondary runtime fallback only where the existing student and content services still explicitly use it.

When the app uses the Cloudflare fallback for `POST /questions/list`, the API returns both legacy published MCQs and rows from `universal_questions` whose status is exactly `published`. Universal BCS records are mapped to the existing student response shape: canonical app subject ID, taxonomy label as the chapter fallback, question/explanation images, and all BCS exam appearances. The answer field is never included in the list response.

For Universal IDs (`q_<sha256>`), `POST /questions/answer-key` and `POST /questions/check-answer` read the answer only from the protected D1 payload after verifying that the question is published. Existing legacy Firestore/D1 answer paths remain unchanged.

**Important:** Draft and Review Universal questions remain hidden from students. An Admin must complete human verification before publishing a new Draft/Review question. Editing a verified draft resets verification to pending. A question that is already `published` is treated as approved: it does not require a second human-verification step. All published Universal questions, including older published records without verification metadata, are eligible for mirroring into Firestore `questions` and the protected `questionAnswers` document using the same canonical `q_<sha256>` ID. The sync process preserves existing verification metadata and does not fabricate verification details. Published status/payload mutations enqueue a versioned Firebase outbox in the Durable Object; an independent rebuild scans existing Published Durable Object records so previously published questions are not missed. The scheduled Worker writes the public question document and protected answer document directly to Firebase, then acknowledges only the matching outbox version. Firestore quota exhaustion or transient server errors are retried from the Durable Object queue with backoff; D1 is not read or written to create, list, retry, or acknowledge this Firebase sync queue. Permanent mirror failures are recorded for an Admin retry through `POST /admin/universal-review` with `action: retryFirebaseSync`. The existing Firebase-to-D1 published-question sync remains unchanged, and existing D1 records remain available as the secondary student fallback.

## Universal Admin GitHub-only storage

The deployment workflow performs a live `/health` request and validates the canonical Admin snapshot after a successful Worker deploy.


- Master dataset: `data/bcs_db/dataset/bcs_preliminary_question_bank.json`.
- Admin snapshot: `data/bcs_db/dataset/universal_admin_questions.json`.
- Draft/Review list reads: GitHub snapshot, overlaid by newer Durable Object status records.
- Admin edits, verification, status changes and deletion: Durable Object; full-payload mutations sync back to GitHub.
- Review decisions: Durable Object review store and GitHub review outbox.
- D1 is not used for Admin Draft/Review CRUD or Review decisions. Do not backfill, truncate, or modify existing D1 rows as part of this workflow.
- Firebase remains the primary live student data store. This Admin workflow does not automatically publish Drafts; an Admin must explicitly verify and publish.
- Student-facing Published question mirroring uses the Durable Object Firebase outbox and does not depend on D1. Existing D1 Published records remain the secondary student fallback; do not treat D1 as the Master Dataset.

## Universal status mirror retry

When the Durable Object status store is configured, Admin Draft/Review edits, verification, status changes, publishing and deletes are stored in the Durable Object and replicated to the GitHub Admin snapshot through the GitHub outbox. These Admin mutations set `syncD1:false`; they do not create D1 question-status mirror records. Deletes use a versioned tombstone so a delayed GitHub retry cannot resurrect the removed question. The scheduled Worker retries due GitHub snapshot writes every 15 minutes and acknowledges only matching versions. Failed items use capped exponential backoff; a newer mutation replaces an older pending version for the same question. The Published-question Firebase replica workflow is driven by the Durable Object outbox and is independent of D1; existing D1 Published records remain available as the secondary student fallback.

If the Durable Object binding is absent, the API continues using the existing D1 fallback. This retry queue does not make D1 and Durable Objects a distributed atomic transaction; failed mirrors remain queued for a later scheduled retry. Firebase continues to receive Published questions only.

## BCS quota fallback and Universal database reads

The single runtime GitHub source is `data/bcs_db/dataset/bcs_preliminary_question_bank.json`; no other dataset folder is read. Student-facing published question reads follow this order:

1. Firebase Firestore is the primary read source.
2. A confirmed Firestore quota exhaustion (`429` / `RESOURCE_EXHAUSTED`) switches the request to Cloudflare D1.
3. If D1 is also unavailable or its daily row-read quota is exhausted, Universal BCS reads use the canonical GitHub JSON directly. The GitHub fallback makes no Firestore query.

Ordinary Firebase permission, authentication, malformed-request, or network errors are not treated as quota exhaustion and do not silently switch data sources. Firebase Auth token validation remains required for student access.

Only GitHub dataset rows whose synchronized `status` is exactly `published` are exposed. Draft, Review, missing-status, and deleted rows remain hidden. Canonical `q_<sha256>` IDs are derived from the same normalized question/options identity used by the Universal importer, so IDs remain stable without a D1 lookup. Repeated exam appearances are grouped under one canonical question ID and preserve their exam history. Question-list responses never include answer keys.

Universal BCS answer-key lookup and answer checking use the same Firebase → D1 → GitHub fallback order. The answer is returned only for a Published question with a valid correct option. Admin Draft/Review edits and decisions are stored in the Durable Object and replicated to the canonical GitHub Admin JSON; they do not depend on D1 question tables. Publishing also updates the GitHub/Durable Object status, then uses the separate Published-question replica workflow to mirror the question and protected answer to Firebase and retain D1 as the secondary live fallback.

When both Firebase and D1 are unavailable, Dashboard fallback reports the Published Universal question count and canonical subject count from GitHub JSON. D1-only Draft/Review, model-test, notice, and circular counts are explicitly marked unavailable rather than guessed. GitHub status synchronization changes only the `status` field; question text, options, answers, explanations, images, exam history, and taxonomy are not changed.

## Durable Object status diagnostics

Super Admins can make a read-only request to `GET /admin/universal-status/diagnostics` with a Firebase ID token in the Authorization Bearer header. The endpoint reads only Durable Object metadata, replica markers, and a bounded sample of the pending D1 mirror outbox; it does not query or mutate D1, Firebase Firestore, or GitHub. The response includes `backfill.complete`, the cursor and sequence, total/active/deleted record counts, Draft/Review/Published counts, replica status counts, and whether the pending outbox exceeds the 100-item sample. A completed backfill flag is reported as stored metadata and is not itself proof that the source dataset was complete when imported.

## Durable Object to GitHub full-payload Admin snapshot

Every Durable Object question mutation now creates an independent GitHub outbox item containing the complete question payload, status, version, update metadata, and deletion tombstone. This queue does not depend on D1. The scheduled Worker writes the batch to `data/bcs_db/dataset/universal_admin_questions.json` using GitHub Contents API SHA conflict retries, then acknowledges only matching versions. Failed writes remain in the Durable Object with capped exponential retry. The snapshot preserves the complete Admin question payload (including options, answer, explanation, taxonomy, image references, and exam history); it is separate from the canonical student dataset.

**Read priority for the Admin Question Management page:** GitHub's `universal_admin_questions.json` snapshot is the Master Dataset. Draft/Review lists read this snapshot first and overlay a newer Durable Object record only when its version is newer. D1 is not queried first for these lists, so an exhausted D1 read quota cannot hide the GitHub question bank. If the GitHub snapshot is temporarily unavailable or has not yet been seeded, the API falls back to the existing D1/DO recovery path.

The Super Admin `backfillStatusStore` action also uses the GitHub snapshot as its source first, then imports records additively into the Durable Object. Existing Durable Object records are not overwritten by this import. D1 remains a secondary live mirror; the canonical student dataset remains a separate source file and is never rewritten by this Admin snapshot process.

## Admin Review queue quota fallback

The Review Queue list reads the GitHub snapshot's `reviewQueue` array first and overlays newer Durable Object decisions by version. D1 is used only when the GitHub snapshot is missing or cannot be read. Approve/dismiss decisions continue through the existing protected write path; question changes are queued to the GitHub snapshot outbox and retain retry behavior. The initial snapshot is built from the one canonical 5,350-row BCS JSON source: 5,314 unique Draft questions, 24 duplicate exam appearances merged into canonical exam history, and 12 unanswered rows retained as Open Review items. Missing answers are never guessed.

### GitHub snapshot credential

The Worker needs a long-lived repository token to write the full Admin snapshot. Add a GitHub Actions repository secret named `CHAKRIQ_GITHUB_TOKEN` with Contents read/write permission for `MainulRu/ChakriQ`. The deployment workflow installs it as the Worker secret `GITHUB_TOKEN`. Without this secret, Durable Object writes still work, but the GitHub snapshot outbox remains pending and GitHub cannot serve as the final recovery replica. Do not put this token in browser code or commit it to the repository.


## GitHub-only validation (independent of D1 and Firebase)

The `Validate GitHub Data Replicas` workflow runs on a 30-minute schedule, on relevant dataset/script changes, and manually through GitHub Actions. It validates the canonical GitHub dataset and, when present, the full Admin snapshot at `data/bcs_db/dataset/universal_admin_questions.json`. It uses only checked-out GitHub files; it does not query D1 or Firebase. If the Admin snapshot has not yet been created, the workflow reports that state as a warning and does not create placeholder data. A malformed snapshot fails validation. Run it from Actions → Validate GitHub Data Replicas → Run workflow.
