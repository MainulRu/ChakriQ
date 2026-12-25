# Development and CI Setup

## Repository layout

- `student/web/`: student web client.
- `student/android/app/`: standalone Student Android WebView APK.
- `admin/web/`: Admin Dashboard Web source.
- `admin/android/app/`: standalone Admin Android WebView APK; loads the deployed Admin Dashboard at `https://mainulru.github.io/ChakriQ/admin/web/`.
- `services/api/`: Cloudflare Workers API.
- `firebase/`: Firestore rules and index configuration.
- `shared/`: reusable client utilities.
- `tests/`: API and security regression tests.
- `.github/workflows/`: Android build, Pages deployment, API deployment, and checks.

## Android apps

Build both debug APKs:

```sh
gradle --no-daemon assembleDebug
```

Build only one:

```sh
gradle --no-daemon :student:android:app:assembleDebug
gradle --no-daemon :admin:android:app:assembleDebug
```

The Admin APK uses a separate application ID (`bd.chakriq.admin`) and WebView shell. It preserves native Copy/Select all while filtering Android Search actions, supports the Admin Dashboard file picker, and does not modify the Admin Web UI.

## GitHub Actions

- **ChakriQ Checks** runs on pushes and pull requests.
- **Build ChakriQ Android APK** builds Student and Admin debug/release APKs and uploads separate debug artifacts.
- **Deploy ChakriQ Student Web** publishes the Student Web client to GitHub Pages.
- **Deploy ChakriQ API Worker** deploys the Worker after validating credentials.

Cloudflare deployment requires repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. Android release signing requires the configured Android keystore secrets. Do not add service-account JSON, signing keys, API tokens, or private credentials to Git.
