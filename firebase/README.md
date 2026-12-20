# Firebase Setup

Firebase is planned for Authentication, Firestore, and Storage. Create a separate Firebase project for ChakriQ; do not reuse the E24 Hisab Firebase project.

Before enabling clients:
1. Create Firebase project and register web/Android apps.
2. Configure Authentication providers.
3. Add Firestore rules and Storage rules with deny-by-default access.
4. Keep privileged service credentials only in server-side secrets.
5. Test rules with the Firebase Emulator Suite.

No Firebase project identifiers or secrets are committed here.
