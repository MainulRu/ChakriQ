# Firebase Setup

Create a **separate Firebase project for ChakriQ**. Do not reuse the E24 Hisab Firebase project.

Planned services:
- Firebase Authentication
- Cloud Firestore
- Firebase Storage
- Firebase Cloud Messaging

The checked-in `firestore.rules` is a deny-by-default baseline. It intentionally blocks browser reads and writes until collection-specific ownership, validation, and server-authority rules are reviewed and added.

Never commit service-account JSON, private keys, or production credentials. Keep privileged operations behind the Cloudflare API Worker.
