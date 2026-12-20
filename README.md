# ChakriQ — চাকরি কিউ

**Prepare Smart. Achieve More.**

ChakriQ is a Bangladesh job-exam preparation platform. Student Web, Android, Admin Web, and backend services are maintained in one repository with a shared security and data architecture.

## Repository structure

- `apps/student-web` — student-facing web experience and shared WebView UI source.
- `apps/admin-web` — administration and question-content management.
- `app` — native Android WebView shell; packages the student-web source during build.
- `services/api` — Cloudflare Workers API.
- `firebase` — Firestore rules and index configuration.
- `shared` — reusable client utilities.
- `tests` — API and security regression tests.
- `docs` — architecture, data model, and development notes.
- `.github/workflows` — CI, Android APK build, Pages deployment, and Worker deployment.

## Current implementation status

The repository now has the same core engineering layout pattern used by the E24-Hisab-Move project: Android Gradle build, GitHub Actions, GitHub Pages deployment, Cloudflare Worker deployment, Firebase rules, and test structure.

ChakriQ remains a separate product. E24 Hisab business code, Firebase credentials, package IDs, Workers, database IDs, backups, and user data are not copied.

The Android shell and Worker health endpoint are starter implementations. Production authentication, Firestore integration, question delivery, timed exams, result calculation, and admin operations are not live yet.

## Main capabilities planned

Question bank, subject/chapter practice, timed model tests, previous exam papers, bookmarks, verified exam-frequency history, result analytics, job circulars, notifications, and subscription-ready architecture.

## Question data integrity

A canonical question is stored once. Each verified exam appearance is stored separately in `question_exam_history`. The displayed exam-frequency count is derived from verified records, never manually entered. Imports remain in draft/review until verified. Duplicate questions should link to the existing canonical record rather than create copies.

## Technology

- Student and Admin Web: HTML, CSS, JavaScript
- Android: Java + Android WebView
- API: Cloudflare Workers
- Identity/data: Firebase Authentication and Cloud Firestore (to be connected)
- File storage: Firebase Storage (to be connected)
- Notifications: Firebase Cloud Messaging (to be connected)

## GitHub Actions setup

- **ChakriQ Checks** validates web/API code and runs API tests.
- **Build ChakriQ Android APK** creates a debug APK artifact.
- **Deploy ChakriQ Student Web** publishes `apps/student-web` to GitHub Pages.
- **Deploy ChakriQ API Worker** deploys the Worker from `main`.

Configure `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` as repository Actions secrets before enabling Worker deployment. Do not commit API keys, Firebase service-account files, signing keys, or private credentials.

## Local commands

```sh
# Worker local development
cd services/api
npx wrangler dev --config wrangler.toml

# Android debug APK (with Gradle 8.9 and JDK 17)
gradle assembleDebug

# API checks (Node.js 22+)
node --experimental-strip-types --test tests/*.test.mjs
```
