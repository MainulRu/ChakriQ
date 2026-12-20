# ChakriQ Architecture

## Applications

- Student Web: student-facing learning and exam experience.
- Admin Web: content operations and platform administration.
- Android: independent client; shares identity and API contracts.
- API: Cloudflare Workers is the trusted application boundary.

## Data services

- Firebase Authentication: student and admin identity.
- Cloud Firestore: users, questions, exams, attempts, results, and settings.
- Firebase Storage: question images, source scans, and permitted attachments.
- Firebase Cloud Messaging: push notifications.

The initial foundation contains no live Firebase credentials or connected services.

## Security boundaries

- The client must never be trusted to calculate scores or authorize admin actions.
- Correct answers and explanations must be withheld from timed-test payloads until permitted.
- Test submission must be idempotent and verified server-side.
- Every admin mutation must check role and permission on the server and write an audit event.
- Rate-limit authentication, imports, and test submissions.
