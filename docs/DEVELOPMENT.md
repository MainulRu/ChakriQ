# Development and CI Setup

## Repository layout

- `apps/student-web`: student web client (source of truth for shared web UI).
- `apps/admin-web`: admin panel scope and future client.
- `app`: Android WebView shell; packages the student-web files during Gradle build.
- `services/api`: Cloudflare Workers API.
- `firebase`: Firestore rules and index configuration.
- `shared`: reusable client utilities.
- `tests`: API and security regression tests.
- `.github/workflows`: Android build, Pages deployment, API deployment, and checks.

## GitHub Actions

- **ChakriQ Checks** runs on pushes and pull requests.
- **Build ChakriQ Android APK** creates a debug APK artifact.
- **Deploy ChakriQ Student Web** publishes `apps/student-web` to GitHub Pages.
- **Deploy ChakriQ API Worker** deploys the Worker after validating credentials.

Cloudflare deployment requires repository secrets `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`. Do not add service-account JSON, signing keys, API tokens, or private credentials to Git.
