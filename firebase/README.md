# Firebase Setup

ChakriQ uses the dedicated Firebase project `chakriq` (do not reuse E24 Hisab).

## Current client integration
- Firebase JavaScript SDK 10.14.1 (compat) initializes in Student Web and the Android WebView assets independently.
- Firebase Authentication uses Email/Password. Tap the profile avatar to create an account or sign in; tap it again to sign out.
- Signed-in users' MCQ attempts are saved at `users/{uid}/practiceAttempts/{attemptId}`.
- Firestore rules permit users to read and create only their own validated practice-attempt records. Updates/deletes and all other collections remain denied.
- Firebase client config is public app configuration, not a service-account credential. Restrict the API key in Google Cloud to the required Firebase APIs and approved app origins where practical.

## GitHub Actions: Firestore Rules deployment
The workflow `.github/workflows/deploy-firestore-rules.yml` deploys the checked-in rules to Firebase project `chakriq` when the rules/config files change on `main`, or when manually started.

One-time setup by the project owner:
1. In Google Cloud Console for project `chakriq`, create a dedicated service account for GitHub Actions.
2. Grant it the least-privilege **Firebase Rules Admin** role (`roles/firebaserules.admin`). Add **Service Usage Consumer** (`roles/serviceusage.serviceUsageConsumer`) only if required by the project/API checks.
3. Create a JSON key for that service account and copy the complete JSON value.
4. In GitHub repository `MainulRu/ChakriQ`, open **Settings → Secrets and variables → Actions → New repository secret**.
5. Name the secret exactly `FIREBASE_SERVICE_ACCOUNT` and paste the JSON value as its secret value.
6. Never commit the JSON key, put it in source code, or send it in chat. If it is exposed, revoke/delete that key and create a replacement.

The workflow authenticates with Google Workload/ADC credentials and runs Firebase CLI. It deploys **Firestore Security Rules only**; it does not create the Firestore database or enable Authentication providers. The default Firestore database must already exist before the first deployment.

## Required Firebase Console setup
1. In Authentication → Sign-in method, enable **Email/Password**.
2. Create the Cloud Firestore database in the intended production region.
3. Add the deployed Student Web origin to Authentication → Settings → Authorized domains (if it is not already listed).

## Security notes
- Never commit service-account JSON, private keys, or production credentials.
- Never replace Firestore rules with public read/write access.
- The Android app uses the same web client SDK inside its WebView; no native Google Services Gradle plugin or `google-services.json` is needed for this implementation.
- Practice history is not synced until a student creates/signs into an account. Offline attempts are not queued for later upload yet.
