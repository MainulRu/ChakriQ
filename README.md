# ChakriQ — চাকরি কিউ

**Prepare Smart. Achieve More.**

ChakriQ is a job-exam preparation platform for Bangladesh. The project is organized as a monorepo so the student experience, admin tools, backend services, and Android client can evolve independently while sharing one secure data layer.

## Project areas

- `apps/student-web` — student-facing web app
- `apps/admin-web` — admin and content-management panel
- `apps/android` — Android app planning and integration notes
- `services/api` — Cloudflare Workers API foundation
- `docs` — architecture, data model, security, and content workflows
- `data/templates` — question-import templates

## Planned capabilities

Question bank, subject/chapter practice, timed model tests, previous exam papers, bookmarks, exam-frequency history, results and analytics, job circulars, notifications, and subscription-ready architecture.

## Important content rule

A question is stored once. Its appearances in exams are stored as separate exam-history records. The displayed "কতটি পরীক্ষায় এসেছে" count is derived from those records, not manually typed. Imported content stays in draft/review until verified by an editor.

## Technology direction

- Web clients: HTML, CSS, JavaScript (initial lightweight foundation)
- Backend: Cloudflare Workers API
- Identity and data: Firebase Authentication, Cloud Firestore, Firebase Storage
- Notifications: Firebase Cloud Messaging
- Android: separate Android client consuming the same API

Provider credentials and secrets must be configured as environment secrets; never commit them to this repository.

## Status

Foundation stage. No production authentication, database connection, payment integration, or live exam engine is enabled yet.

## Development principles

1. Keep student, admin, and backend concerns separated.
2. Validate permissions and exam submissions on the server.
3. Never expose correct answers before a test is submitted or an answer is intentionally revealed.
4. Detect duplicate questions during import and attach verified exam history to the canonical question.
5. Preserve Bengali Unicode in all content workflows.
