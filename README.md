# ChakriQ — চাকরি কিউ

**Prepare Smart. Achieve More.**

বাংলাদেশের চাকরির পরীক্ষার প্রস্তুতি প্ল্যাটফর্ম। Student ও Admin-এর Web এবং Android source আলাদা রাখা হয়েছে।

## Repository structure

- `student/web/` — Student Web (HTML, CSS, JavaScript)
- `student/android/app/` — Student Android APK (স্বতন্ত্র HTML, CSS, JavaScript assets এবং Java WebView shell)
- `admin/web/` — Admin Dashboard Web
- `admin/android/app/` — স্বতন্ত্র Admin Android APK (Admin WebView shell; Admin Web Dashboard অপরিবর্তিত)
- `services/api/` — Cloudflare Workers API
- `firebase/` — Firestore rules ও index
- `shared/` — reusable shared code
- `tests/` — API ও regression tests
- `docs/` — architecture, data model ও development notes
- `.github/workflows/` — CI, APK build, Pages deployment ও Worker deployment

## Build

Student Android debug APK: `gradle :student:android:app:assembleDebug`

Admin Android debug APK: `gradle :admin:android:app:assembleDebug`

Both APKs: `gradle assembleDebug`

API tests: `node --experimental-strip-types --test tests/*.test.mjs`

Student Web is deployed from `student/web/`. Admin Web is kept separate and is loaded by the Admin APK at `https://mainulru.github.io/ChakriQ/admin/web/`. The Admin APK provides native text-selection filtering (Copy remains available; Google Search actions are removed) and file picking for admin imports.

The current Student Web and APK UI are starter/demo implementations; production authentication, question delivery, timed exams, result calculation and Admin operations are not yet connected.

Never commit API keys, Firebase service-account files, signing keys or private credentials.
