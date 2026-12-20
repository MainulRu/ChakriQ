# ChakriQ Android App

The Android project now lives in the repository-root `app/` module, following the same Gradle project layout used by E24-Hisab-Move.

- Java package: `bd.chakriq.app`
- App ID: `bd.chakriq.app`
- UI source: `apps/student-web/`
- Build: GitHub Actions workflow `Build ChakriQ Android APK`

The Gradle build copies the student web files into Android assets so the web and Android clients start from one shared UI source. The current Android shell is a minimal WebView wrapper; authentication, push notifications, native integrations, and production API connection remain future work.

No E24 package identifiers, Firebase config, signing files, or app data are used.
