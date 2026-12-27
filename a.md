# ChakriQ — পূর্ণাঙ্গ কোড অডিট প্রতিবেদন

**অডিটের তারিখ:** ২৭ ডিসেম্বর ২০২৬  
**পর্যালোচিত রিপোজিটরি:** [MainulRu/ChakriQ](https://github.com/MainulRu/ChakriQ)  
**পর্যালোচিত ব্রাঞ্চ:** `main`  
**সর্বশেষ পর্যালোচিত কমিট:** `9d9ad00e005bdc95ae202a6efad7c6c1968fa9ef`

> **গুরুত্বপূর্ণ নোট:** এটি কোড ও কনফিগারেশনভিত্তিক স্ট্যাটিক অডিট। লাইভ প্রোডাকশন পরিবেশ, বাস্তব ডিভাইস, Firebase Rules-এর কার্যকর অনুমতি, এবং সম্পূর্ণ ইন্টিগ্রেশন টেস্ট চালিয়ে যাচাই করা হয়নি। তাই এটিকে আনুষ্ঠানিক নিরাপত্তা সার্টিফিকেশন হিসেবে গণ্য করা যাবে না।

---

## ১. সারসংক্ষেপ

ChakriQ একটি বহু-অংশের চাকরি/পরীক্ষা প্রস্তুতি প্ল্যাটফর্ম। রিপোজিটরিতে শিক্ষার্থীদের ওয়েব অ্যাপ, Android WebView অ্যাপ, অ্যাডমিন ওয়েব অ্যাপ, Android-সংক্রান্ত ফাইল, Cloudflare Workers-ভিত্তিক TypeScript API, Firebase/Firestore কনফিগারেশন এবং GitHub Actions workflow রয়েছে।

কোডে বেশ কিছু গুরুত্বপূর্ণ ফিচার আছে—প্রশ্ন ব্যবস্থাপনা, প্রশ্ন আমদানি, AI-সহায়ক রিভিউ, মডেল টেস্ট, পেমেন্ট ও নোটিফিকেশন ব্যবস্থাপনা। তবে অডিটে তিনটি উচ্চ-অগ্রাধিকারের ব্যাকএন্ড সমস্যা পাওয়া গেছে:

1. প্রশ্ন প্রকাশের সময় সার্ভার-সাইডে যাচাইকৃত হওয়ার শর্ত বাধ্যতামূলক নয়।
2. Universal Review API-তে ভূমিকা-ভিত্তিক অনুমতির বদলে শুধু `admin === true` যাচাই করা হচ্ছে।
3. Answer Key API-তে দৈনিক ব্যবহারসীমা/এনটাইটেলমেন্ট যাচাই অনুপস্থিত, যদিও অন্য উত্তর-যাচাই API-তে সীমা আছে।

এ ছাড়া CI-তে API bundle ধাপ ব্যর্থ হয়েছে, Student Web ও Android-এর ওয়েব অ্যাসেট এক নয়, এবং ডকুমেন্টেশনের কিছু অংশ বর্তমান বাস্তবায়নের সঙ্গে মেলে না।

## ২. উচ্চ-অগ্রাধিকারের নিরাপত্তা ও কার্যকারিতা সমস্যা

### ২.১ যাচাই না হওয়া প্রশ্ন প্রকাশের ঝুঁকি

**অবস্থান:** `services/api/src/index.ts` — Universal Review-এর `publishDraft` অ্যাকশন।

**পর্যবেক্ষণ:**
- প্রকাশের আগে প্রশ্নের কিছু প্রয়োজনীয় তথ্য—যেমন ম্যাপ করা প্রশ্ন/বিষয়/অপশন—যাচাই করা হয়।
- কিন্তু সার্ভার-সাইডে `verificationStatus === "verified"` হওয়া বাধ্যতামূলক করা হয়নি।
- ডকুমেন্টেশনে মানব-যাচাইয়ের পর প্রকাশের কথা বলা আছে।
- শিক্ষার্থীদের প্রকাশিত প্রশ্নের তালিকা D1-এর published রেকর্ড থেকে পড়া হয়। ফলে যাচাই-সম্পন্ন নয় এমন ড্রাফট প্রকাশিত হলে সেটি শিক্ষার্থীদের API-তে দেখা যেতে পারে।
- অন্যদিকে Firestore Rules প্রকাশিত প্রশ্ন লেখার সময় verified অবস্থা চায়। ফলে D1-এ প্রকাশ হলেও Firestore-এ মিরর/সিঙ্ক ব্যর্থ হওয়ার সম্ভাবনা থাকে।

**প্রভাব:**
- অসম্পূর্ণ বা মানব-যাচাই না করা প্রশ্ন শিক্ষার্থীদের সামনে চলে যেতে পারে।
- D1 ও Firestore-এর ডেটায় অমিল তৈরি হতে পারে।

**সুপারিশ:**
- Publish endpoint-এ সার্ভার-সাইডে verified অবস্থা বাধ্যতামূলক করতে হবে।
- যাচাইকারী, যাচাইয়ের সময়, এবং যাচাই-সংক্রান্ত প্রয়োজনীয় তথ্য সার্ভারে যাচাই করতে হবে।
- D1 ও Firestore সিঙ্ক ব্যর্থ হলে স্পষ্ট failure state, retry এবং reconciliation ব্যবস্থা রাখতে হবে।
- শুধু UI-তে Publish বাটন লুকিয়ে রাখা যথেষ্ট নয়; API-তেই নিয়ম কার্যকর করতে হবে।

**অগ্রাধিকার:** Critical / P0

### ২.২ Universal Review API-তে সূক্ষ্ম ভূমিকা-ভিত্তিক অনুমতি নেই

**অবস্থান:** `services/api/src/index.ts` — Universal Review অ্যাকশনসমূহ।

**পর্যবেক্ষণ:**
- API-তে অনুমতির জন্য মূলত `actor.admin === true` পরীক্ষা করা হয়।
- প্রকল্পে Super Admin, Admin, Question Editor এবং Moderator-এর মতো আলাদা ভূমিকা আছে।
- `adminRoleRequest`/workflow থেকে custom claims-এ `admin:true` এবং role সেট করা হয়।
- কিন্তু Universal Review API প্রতিটি অ্যাকশনের ক্ষেত্রে নির্দিষ্ট role যাচাই না করে শুধু admin boolean-এর ওপর নির্ভর করে।

**প্রভাব:**
- Question Editor বা Moderator-এর মতো সীমিত ভূমিকার ব্যবহারকারী সরাসরি API কল করে নিজের দায়িত্বের বাইরের কাজ করতে পারার ঝুঁকি আছে।
- UI-তে কোনো বাটন লুকানো থাকলেও সরাসরি HTTP/API অনুরোধে সেই সীমাবদ্ধতা এড়ানো যেতে পারে।

**সুপারিশ:**
- প্রতিটি API action-এর জন্য server-side permission matrix তৈরি করতে হবে।
- উদাহরণ: কে draft দেখতে পারবে, কে edit করতে পারবে, কে verify করতে পারবে, কে publish/delete করতে পারবে—এসব আলাদা করে নির্ধারণ করতে হবে।
- Super Admin-এর জন্য আলাদা privileged permission রাখতে হবে।
- শুধু client-side role check-এর ওপর নির্ভর করা যাবে না।
- প্রতিটি role দিয়ে অনুমোদিত ও অননুমোদিত API call-এর automated test যোগ করতে হবে।

**অগ্রাধিকার:** Critical / P0

### ২.৩ Answer Key API-তে দৈনিক সীমা যাচাইয়ের ঘাটতি

**অবস্থান:** `services/api/src/index.ts` — `questionAnswerKeyRequest` (প্রায় ৩৮০–৪০৬ নম্বর লাইনের অংশ)।

**পর্যবেক্ষণ:**
- Answer Key endpoint-এ authenticated user যাচাই করা হয়।
- কিন্তু এখানে entitlement, দৈনিক quota বা পূর্ববর্তী attempt-সংক্রান্ত নীতি প্রয়োগ করা হচ্ছে না।
- অন্যদিকে `/questions/check-answer` endpoint-এ ফ্রি ব্যবহারকারীর দৈনিক ব্যবহারের সীমা প্রয়োগ করা হয়।
- Student client-এর `loadQuestionAnswerKey` → `fetchQuestionAnswerKey` ফ্লো Answer Key endpoint ব্যবহার করে।
- API-তে IP rate limiting আছে; তাই এটিকে সীমাহীন গতিতে ব্যবহারের সুযোগ বলা হচ্ছে না। মূল সমস্যা হলো endpoint-এ একই entitlement/quota নীতি প্রয়োগ না হওয়া।

**প্রভাব:**
- ফ্রি ব্যবহারকারী অন্য endpoint-এর দৈনিক MCQ সীমা পাশ কাটিয়ে সরাসরি Answer Key endpoint থেকে উত্তর পেতে পারে।
- সাবস্ক্রিপশন/ফ্রি প্ল্যানের নীতির মধ্যে অসামঞ্জস্য তৈরি হয়।

**সুপারিশ:**
- Answer Key endpoint-এও একই entitlement ও daily quota policy প্রয়োগ করতে হবে।
- প্রশ্নের attempt/উত্তর জমা দেওয়ার নিয়মের সঙ্গে Answer Key access সামঞ্জস্যপূর্ণ করতে হবে।
- quota পরীক্ষা সার্ভার-সাইডে করতে হবে; ক্লায়েন্টের হিসাব বিশ্বাস করা যাবে না।
- ফ্রি, প্রিমিয়াম, এবং মেয়াদোত্তীর্ণ subscription—প্রতিটি অবস্থার automated test যোগ করতে হবে।

**অগ্রাধিকার:** High / P1

## ৩. Firebase ও ডেটা নিরাপত্তা

### ইতিবাচক পর্যবেক্ষণ

স্ট্যাটিক কোড পর্যালোচনায় কয়েকটি ভালো নিরাপত্তা ব্যবস্থা দেখা গেছে:

- শিক্ষার্থী সরাসরি Firestore থেকে সঠিক উত্তর/answer key পড়তে পারে না।
- Practice attempt ক্লায়েন্ট থেকে সরাসরি লেখার অনুমতি দেওয়া হয়নি।
- Payment record পরিবর্তন trusted Worker-এর মাধ্যমে নিয়ন্ত্রিত।
- Subscription-সংক্রান্ত write সুরক্ষিত।
- অজানা Firestore collection-এর জন্য default-deny নীতি রয়েছে।
- Storage-এ profile image-এর ধরন ও ফাইল সাইজ-সংক্রান্ত সীমাবদ্ধতা আছে।

### সীমাবদ্ধতা

এগুলো কোড/Rules-এর স্ট্যাটিক পর্যবেক্ষণ। বাস্তব Firebase project-এ Emulator বা test account দিয়ে অনুমতি পরীক্ষা করা হয়নি। তাই production-এ প্রতিটি rule কার্যকর আছে—এমন নিশ্চয়তা দেওয়া যাচ্ছে না।

**সুপারিশ:**
- Firebase Emulator Suite দিয়ে unauthenticated, student, premium student, moderator, editor, admin এবং super admin—প্রতিটি পরিচয়ে read/write test চালাতে হবে।
- Firestore ও Storage Rules-এর regression test CI-তে যুক্ত করতে হবে।
- D1 এবং Firestore-এর মধ্যে sync consistency পরীক্ষা করতে হবে।

## ৪. Student Web ও Android অ্যাসেটের পার্থক্য

**পর্যালোচিত ফাইল:**
- `student/web/js/app.js`
- Android-এর WebView asset-এর JavaScript
- `student/web/css/style.css`
- Android-এর WebView asset-এর CSS
- Student Web ও Android-এর HTML entry file

**পর্যবেক্ষণ:**
- Student Web-এর `app.js` প্রায় ১৫১ KB; Android asset-এর JavaScript প্রায় ১১৩ KB।
- Student Web-এর CSS প্রায় ৭৪ KB; Android asset-এর CSS প্রায় ৫৬ KB।
- HTML ফাইলের আকার কাছাকাছি হলেও তিনটি সংশ্লিষ্ট ফাইলের blob SHA এক নয়; অর্থাৎ ফাইলগুলো byte-for-byte একই নয়।

**ব্যাখ্যা:**
এটি নিজে থেকেই bug প্রমাণ করে না। Android-এর জন্য আলাদা UI বা WebView-specific আচরণ ইচ্ছাকৃত হতে পারে। তবে একই feature দুই জায়গায় আলাদাভাবে রক্ষণাবেক্ষণ করতে হলে পরিবর্তন এক জায়গায় হয়ে অন্য জায়গায় বাদ পড়ার ঝুঁকি থাকে।

**সুপারিশ:**
- কোন ফাইলগুলো shared source এবং কোনগুলো platform-specific—তা পরিষ্কারভাবে নথিভুক্ত করতে হবে।
- সম্ভব হলে common JavaScript/CSS source থেকে Web ও Android asset তৈরি করার build process রাখতে হবে।
- Feature parity checklist ও automated smoke test যোগ করতে হবে।
- বিশেষভাবে পরীক্ষা করতে হবে: offline আচরণ, login/session restore, Android Back button, Model Test timer, submission recovery এবং ছোট স্ক্রিনের navigation।

**অগ্রাধিকার:** Medium / P2

## ৫. Admin Web-এর ফিচার ও পর্যালোচনা

Admin Web-এ নিচের কার্যক্রম/ফিচারের কোড পাওয়া গেছে:

- Manual Question Entry
- CSV/XLSX import
- PDF/OCR import
- AI-assisted review
- Duplicate detection
- Exam history
- Universal DB review
- Model Test Management
- Payment management
- Notification management

ডাইনামিক HTML তৈরির কিছু জায়গায় `esc()` বা escaping helper ব্যবহার করা হয়েছে। Smart Import-এও আলাদা HTML escaping দেখা গেছে। এই অডিটে নিশ্চিতভাবে exploitable XSS দুর্বলতা প্রমাণিত হয়নি; তাই XSS আছে বলে দাবি করা হচ্ছে না।

তবে Admin API-র role enforcement দুর্বলতা (ধারা ২.২) Admin Web-এর জন্যও গুরুত্বপূর্ণ। UI-তে role অনুযায়ী অপশন দেখানো হলেও API-তে একই অনুমতি কার্যকর না হলে নিরাপত্তা নিশ্চিত হয় না।

**সুপারিশ:**
- Admin UI-র প্রতিটি privileged action-এর server-side authorization যাচাই করতে হবে।
- Import করা HTML/text-কে অবিশ্বস্ত ইনপুট হিসেবে ধরতে হবে।
- PDF/OCR/AI import-এর পর publish করার আগে মানব-যাচাই বাধ্যতামূলক করতে হবে।

## ৬. প্রশ্ন আমদানি ও যাচাইয়ের কার্যগত অসামঞ্জস্য

**পর্যবেক্ষণ:**
- Mapper image-only question সমর্থন করার কথা বলে।
- কিন্তু `publishDraft`/ `verifyDraft` ফ্লোতে mapped question text আবশ্যক।
- ফলে শুধু ছবিতে থাকা প্রশ্ন Mapper-এ গ্রহণ করা গেলেও পরবর্তী verify/publish ধাপে আটকে যেতে পারে।

**প্রভাব:** image-only প্রশ্ন আমদানির ফিচার আংশিকভাবে কাজ করতে পারে; UI-তে সমর্থন থাকলেও backend validation-এর কারণে শেষ ধাপে ব্যর্থ হতে পারে।

**সুপারিশ:**
- Image-only প্রশ্ন সত্যিই সমর্থন করতে হলে backend schema ও validation-এ image reference-কে বৈধ question content হিসেবে বিবেচনা করতে হবে।
- সমর্থন না করলে Mapper UI ও documentation থেকে image-only সমর্থনের দাবি সরাতে হবে।
- Image-only, text-only এবং mixed question—তিন ধরনের fixture দিয়ে test করতে হবে।

**অগ্রাধিকার:** Medium / P2

## ৭. CI/CD ও GitHub Actions

### ৭.১ সর্বশেষ Checks workflow ব্যর্থ

সর্বশেষ পর্যালোচিত `ChakriQ Checks` রান (২৭ ডিসেম্বর ২০২৬)-এ:

| ধাপ | ফলাফল |
|---|---|
| Student JavaScript check | সফল |
| Admin JavaScript check | সফল |
| Android WebView JavaScript check | সফল |
| API TypeScript Bundle | ব্যর্থ |
| API Tests | চালানো হয়নি / skipped |
| Python Tests | চালানো হয়নি / skipped |

**গুরুত্বপূর্ণ:** TypeScript bundle ব্যর্থ হওয়ার সুনির্দিষ্ট compiler/error log এই অডিটে নিশ্চিতভাবে উদ্ধার করা যায়নি। তাই ব্যর্থতার কারণ অনুমান করে লেখা হয়নি।

- Checks workflow: https://github.com/MainulRu/ChakriQ/actions/runs/52098383556

### ৭.২ Web deployment workflow সফল

সর্বশেষ Student/Admin Web deployment workflow সফল হিসেবে দেখা গেছে।

- Deployment run: https://github.com/MainulRu/ChakriQ/actions/runs/52098383623

এটি লক্ষণীয় যে Checks workflow-তে API bundle ব্যর্থ হলেও Web deployment সফল হয়েছে। অর্থাৎ API checks এবং web deploy-এর মধ্যে বাধ্যতামূলক gate নাও থাকতে পারে।

### ৭.৩ Main branch protection নেই

পর্যালোচিত branch metadata অনুযায়ী `main` branch protected ছিল না এবং required status checks সেট করা ছিল না।

**প্রভাব:**
- ব্যর্থ CI checks থাকা সত্ত্বেও main branch-এ পরিবর্তন পৌঁছাতে পারে।
- workflow-তে বাধ্যতামূলক gate না থাকলে deployment-ও ব্যর্থ API build-এর পর চলতে পারে।

**সুপারিশ:**
- `main` branch protection/ruleset চালু করতে হবে।
- Merge-এর আগে প্রয়োজনীয় checks সফল হওয়া বাধ্যতামূলক করতে হবে।
- API bundle, API tests, Student/Admin lint বা syntax checks, Android asset checks এবং প্রয়োজনীয় security tests required status check হিসেবে যুক্ত করতে হবে।
- Deploy workflow-কে successful build/test-এর ওপর নির্ভরশীল করতে হবে।

### ৭.৪ Optional secrets-এর কারণে আংশিকভাবে কার্যকর deployment-এর ঝুঁকি

কিছু deployment workflow secret অনুপস্থিত থাকলে warning দিয়ে এগিয়ে যেতে পারে। উদাহরণ হিসেবে `FIREBASE_SERVICE_ACCOUNT` বা `BREVO_API_KEY`-এর মতো secret উল্লেখযোগ্য।

এই অডিটে GitHub secret-এর আসল মান বা runtime availability দেখা হয়নি। তাই কোনো secret বর্তমানে অনুপস্থিত—এমন দাবি করা হচ্ছে না।

**সুপারিশ:**
- Production deployment-এর জন্য আবশ্যক secret অনুপস্থিত থাকলে workflow fail করাতে হবে।
- ঐচ্ছিক secret ও আবশ্যিক secret আলাদা করে নথিভুক্ত করতে হবে।
- Deployment শেষে health check চালাতে হবে।

**অগ্রাধিকার:** High / P1

## ৮. Documentation-এর অসামঞ্জস্য

Root, Admin এবং Android README-র কিছু অংশে starter/demo অবস্থা, production data সংযুক্ত নয়, APK তৈরি হয়নি—এ ধরনের বক্তব্য রয়েছে। কিন্তু বর্তমান কোডে Firebase, backend API, payment, Model Test এবং Android build workflow-এর মতো বাস্তবায়ন দেখা যায়।

**প্রভাব:**
- নতুন developer ভুল ধারণা পেতে পারে।
- কোন ফিচার বাস্তবে চালু, কোনটি demo, কোনটি অসম্পূর্ণ—তা বোঝা কঠিন হয়।

**সুপারিশ:**
- README-গুলো বর্তমান architecture অনুযায়ী আপডেট করতে হবে।
- প্রতিটি ফিচারের অবস্থা—Implemented, Partial, Planned—স্পষ্টভাবে লিখতে হবে।
- Local setup, environment variables/secrets, deployment, Firebase setup এবং test চালানোর নির্দেশনা হালনাগাদ করতে হবে।

**অগ্রাধিকার:** Medium / P2

## ৯. অগ্রাধিকারভিত্তিক করণীয় তালিকা

| অগ্রাধিকার | কাজ | কারণ |
|---|---|---|
| P0 | Publish API-তে verified status বাধ্যতামূলক | যাচাইহীন প্রশ্ন প্রকাশ ঠেকানো |
| P0 | Universal Review API-তে role/action অনুযায়ী permission | সীমিত role-এর অননুমোদিত কাজ ঠেকানো |
| P1 | Answer Key API-তে entitlement ও quota প্রয়োগ | ফ্রি/প্রিমিয়াম নীতির সামঞ্জস্য |
| P1 | API TypeScript bundle failure-এর log উদ্ধার ও সমাধান | API build নির্ভরযোগ্য করা |
| P1 | Main branch protection ও required checks | ব্যর্থ build merge/deploy ঠেকানো |
| P1 | আবশ্যিক deployment secrets যাচাই | আংশিক broken deployment ঠেকানো |
| P2 | D1-Firestore sync failure handling ও reconciliation | দুই ডেটা স্টোরের অমিল কমানো |
| P2 | Image-only question validation সামঞ্জস্য | Import workflow সম্পূর্ণ করা |
| P2 | Web/Android feature parity tests | দুই প্ল্যাটফর্মে ফিচারের সামঞ্জস্য |
| P2 | README ও architecture docs হালনাগাদ | রক্ষণাবেক্ষণ সহজ করা |

## ১০. প্রস্তাবিত পরীক্ষার পরিকল্পনা

পরিবর্তন করার আগে ও পরে নিচের পরীক্ষা চালানো উচিত:

1. **Publish authorization:** verified ও unverified draft দিয়ে API পরীক্ষা।
2. **Role authorization:** Super Admin, Admin, Question Editor, Moderator—প্রতিটি role দিয়ে অনুমোদিত/অননুমোদিত action পরীক্ষা।
3. **Quota:** Free, Premium, expired subscription এবং দৈনিক সীমা শেষ—প্রতিটি অবস্থায় Answer Key ও Check Answer পরীক্ষা।
4. **Database consistency:** D1 write সফল কিন্তু Firestore mirror ব্যর্থ—এমন পরিস্থিতিতে retry/reconciliation পরীক্ষা।
5. **Firebase Rules:** student/admin/unauthenticated পরিচয়ে read/write permission পরীক্ষা।
6. **Import:** text-only, image-only, mixed question এবং duplicate question দিয়ে পরীক্ষা।
7. **Android:** login restore, offline mode, Back button, timer, submission recovery এবং ছোট স্ক্রিন পরীক্ষা।
8. **CI/CD:** API bundle failure ঘটলে deploy যেন বন্ধ থাকে—এটি নিশ্চিত করা।
9. **Admin security:** UI ছাড়াই সরাসরি API call করে প্রতিটি privileged action-এর permission পরীক্ষা।

## ১১. অডিটের সীমাবদ্ধতা

এই অডিটে:
- রিপোজিটরির recursive tree-তে ১,০৫৯টি blob/file entry পাওয়া গেলেও প্রতিটি ফাইল এবং প্রতিটি প্রশ্ন-ব্যাংক রেকর্ডের পূর্ণাঙ্গ ম্যানুয়াল রিভিউ করা হয়নি।
- মূল app/backend/security/workflow অংশে বেশি গুরুত্ব দেওয়া হয়েছে।
- বাস্তব Android ডিভাইসে পরীক্ষা করা হয়নি।
- Live Firebase permission test চালানো হয়নি।
- পূর্ণ production build ও end-to-end integration test সম্পন্ন করা হয়নি।
- API bundle failure-এর নির্দিষ্ট error message নিশ্চিত করা যায়নি।
- GitHub Secrets-এর গোপন মান বা runtime availability যাচাই করা হয়নি।

অতএব, এই নথি হলো স্ট্যাটিক কোড অডিটের ফলাফল ও পরবর্তী কাজের তালিকা—সম্পূর্ণ penetration test বা security certification নয়।

## ১২. গুরুত্বপূর্ণ সোর্স ফোল্ডার

- Student Web: https://github.com/MainulRu/ChakriQ/tree/main/student/web
- Admin Web: https://github.com/MainulRu/ChakriQ/tree/main/admin/web
- Backend API: https://github.com/MainulRu/ChakriQ/tree/main/services/api
- Firebase configuration: https://github.com/MainulRu/ChakriQ/tree/main/firebase
- GitHub Actions workflows: https://github.com/MainulRu/ChakriQ/tree/main/.github/workflows

---

**পরিবর্তনের অবস্থা:** এই অডিট নথি তৈরির সময় অ্যাপ্লিকেশনের source code, UI design বা configuration-এ কোনো পরিবর্তন করা হয়নি। শুধু অডিট প্রতিবেদনটি রিপোজিটরিতে সংরক্ষণ করার জন্য এই Markdown ফাইল তৈরি/আপডেট করা হচ্ছে।
