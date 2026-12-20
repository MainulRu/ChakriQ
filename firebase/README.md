# Firebase Setup

ChakriQ uses the dedicated Firebase project `chakriq` (do not reuse E24 Hisab).

## Current client integration
- Firebase JavaScript SDK 10.14.1 (compat) initializes in Student Web and the Android WebView assets independently.
- Firebase Authentication uses Email/Password. Tap the profile avatar to create an account or sign in; tap it again to sign out.
- Signed-in users' MCQ attempts are saved at `users/{uid}/practiceAttempts/{attemptId}`.
- Firestore rules permit users to read and create only their own validated practice-attempt records. Updates/deletes and all other collections remain denied.
- Firebase client config is public app configuration, not a service-account credential. Restrict the API key in Google Cloud to the required Firebase APIs and approved app origins where practical.

## Required Firebase Console setup
1. In Authentication → Sign-in method, enable **Email/Password**.
2. Create the Cloud Firestore database in the intended production region.
3. Publish `firebase/firestore.rules` to the `(default)` Firestore database.
4. Add the deployed Student Web origin to Authentication → Settings → Authorized domains (if it is not already listed).

## Security notes
- Never commit service-account JSON, private keys, or production credentials.
- Never replace Firestore rules with public read/write access.
- The Android app uses the same web client SDK inside its WebView; no native Google Services Gradle plugin or `google-services.json` is needed for this implementation.
- Practice history is not synced until a student creates/signs into an account. Offline attempts are not queued for later upload yet.
