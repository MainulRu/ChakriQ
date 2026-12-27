# ChakriQ: GitHub + Firebase + Cloudflare Hybrid Database Architecture

## ১. উদ্দেশ্য

ChakriQ-এর MCQ ও সংশ্লিষ্ট ডেটা নিরাপদে সংরক্ষণ, দ্রুত পরিবেশন এবং কোনো একটি সার্ভিস সাময়িকভাবে বন্ধ বা quota শেষ হলেও অ্যাপ সচল রাখার জন্য GitHub, Firebase ও Cloudflare D1 একসঙ্গে ব্যবহার করা হবে।

এই নথিটি আগের `DATABASE_FALLBACK_ARCHITECTURE.md`-এর বিকল্প নয়। এটি তিনটি প্ল্যাটফর্মের সামগ্রিক দায়িত্ব ও ডেটার কর্তৃত্ব (source of truth) ব্যাখ্যা করে।

## ২. প্রস্তাবিত দায়িত্ব

### GitHub — Master Dataset, Version History ও Backup

- Canonical MCQ dataset, JSON/ডেটাসেট ফাইল, schema ও version history সংরক্ষণ করবে।
- অনুমোদিত ও যাচাইকৃত ডেটার দীর্ঘমেয়াদি রেকর্ড এবং পুনরুদ্ধারের উৎস হবে।
- নির্দিষ্ট বিরতিতে বা নির্ধারিত প্রকাশ প্রক্রিয়ায় Firebase/D1-এর authoritative ডেটা থেকে snapshot প্রকাশ করা যাবে।
- GitHub-কে সরাসরি high-traffic live database হিসেবে ব্যবহার করা হবে না।
- GitHub snapshot fallback-এ পড়ার জন্য ব্যবহার করা যাবে; তবে Admin-এর পরিবর্তন হারিয়ে না যেতে আলাদা durable change log/write queue প্রয়োজন।

### Firebase — Primary Live Database

- স্বাভাবিক অবস্থায় অ্যাপের প্রথম Read/Write database হবে।
- Admin-এর MCQ Add/Edit/Delete, শিক্ষার্থীর প্রয়োজনীয় live data এবং সমর্থিত application data পরিচালনা করবে।
- Firebase সচল থাকলে স্বাভাবিকভাবে এটিই ব্যবহার হবে।

### Cloudflare D1 — Secondary Live Database

- Firebase quota শেষ, service unavailable বা নির্ধারিত transient availability error হলে fallback হিসেবে Read/Write পরিচালনা করবে।
- Firebase-এর সঙ্গে প্রয়োজনীয় ডেটা parity, ID ও schema বজায় রাখতে হবে।
- D1 সচল হলে GitHub snapshot-এর চেয়ে D1-কে অগ্রাধিকার দিতে হবে।

## ৩. Runtime Read/Write অগ্রাধিকার

স্বাভাবিক অগ্রাধিকার:

1. Firebase — Primary live Read/Write
2. Cloudflare D1 — Secondary live Read/Write
3. GitHub snapshot — Final read fallback

Firebase ও D1 দুটোই unavailable হলে GitHub snapshot থেকে প্রশ্ন পড়া যাবে। Admin-এর Add/Edit/Delete কাজ তখনও গ্রহণ করা যেতে পারে, কিন্তু পরিবর্তনগুলো অবশ্যই আলাদা durable Pending Changes / Write Queue-তে সংরক্ষণ করতে হবে। Queue-তে নির্ভরযোগ্যভাবে সংরক্ষণ নিশ্চিত না হলে পরিবর্তন সফল হয়েছে বলে দেখানো যাবে না।

## ৪. GitHub fallback অবস্থায় Admin পরিবর্তন

- Admin MCQ Add, Edit ও Delete করতে পারবে।
- প্রতিটি পরিবর্তনকে একটি অনন্য operation/change ID দিতে হবে।
- Change log-এ target question ID, operation type, পরিবর্তিত field/patch, base version, সময়, actor/audit তথ্য এবং sync status রাখতে হবে।
- একই operation পুনরায় পাঠানো হলে duplicate write যেন না হয়—idempotency নিশ্চিত করতে হবে।
- Queue append-only বা সমমানের conflict-safe পদ্ধতিতে রাখতে হবে; পুরোনো পরিবর্তন নীরবে overwrite করা যাবে না।
- Firebase বা D1 ফিরে এলে pending changes নির্ধারিত নিয়মে replay/sync করতে হবে।
- Sync সফল ও যাচাই হওয়ার আগে change-কে completed বলা যাবে না।
- Sync ব্যর্থ হলে pending অবস্থায় রেখে retry করতে হবে এবং Admin-কে স্পষ্ট status দেখাতে হবে।
- একই MCQ অন্য উৎসে পরিবর্তিত হয়ে থাকলে base version/updatedAt মিলিয়ে conflict শনাক্ত করতে হবে। স্বয়ংক্রিয়ভাবে নতুন ডেটা overwrite না করে conflict review করতে হবে।

## ৫. Recovery ও Sync

- Firebase ও D1-এর availability পুনরায় যাচাই করতে হবে।
- প্রথমে pending change নিরাপদে sync করে যাচাই করতে হবে; তারপর authoritative live database ও GitHub master dataset/snapshot-এর মধ্যে reconciliation করতে হবে।
- Recovery অগ্রাধিকার: Firebase → D1 → GitHub snapshot; অর্থাৎ Firebase ফিরে এলে সেটি আবার primary হবে, Firebase অনুপলব্ধ থাকলে D1, আর দুটোই অনুপলব্ধ থাকলে GitHub snapshot।
- GitHub master dataset-এ snapshot প্রকাশের আগে schema validation, duplicate check, question ID ও exam history preservation করতে হবে।
- Snapshot-এর generated time, source version/commit এবং freshness status সংরক্ষণ করতে হবে।

## ৬. Error handling ও নিরাপত্তা

- Quota/availability error (যেমন HTTP 429, RESOURCE_EXHAUSTED, সাময়িক service unavailable) এবং permission, authentication, validation বা security error আলাদা করে শনাক্ত করতে হবে।
- Permission/security/validation error-কে quota fallback ধরে অন্য database-এ অন্ধভাবে retry করা যাবে না।
- GitHub token, Firebase credentials ও Cloudflare secrets কখনো public dataset, client-side code বা log-এ রাখা যাবে না; server-side secret storage ব্যবহার করতে হবে।
- ব্যক্তিগত তথ্য, authentication data বা গোপন user data public GitHub repository-তে প্রকাশ করা যাবে না।
- Audit log, retry limit, backoff, monitoring এবং failure alert রাখতে হবে।

## ৭. গুরুত্বপূর্ণ নীতি

GitHub হলো version-controlled master dataset ও backup/final snapshot source; Firebase হলো primary live database; Cloudflare D1 হলো secondary live database। GitHub-কে live database হিসেবে ধরে সরাসরি প্রতিটি MCQ request বা edit GitHub API-তে চালানো হবে না।

কোনো database-কে authoritative বলা বা snapshot-কে fresh বলা যাবে কেবল verified sync/version metadata থাকলে। সব উৎসের মধ্যে question ID, canonical schema, answer, explanation, image references এবং exam history অক্ষুণ্ণ রাখতে হবে।

## ৮. বাস্তবায়নের আগে যাচাই

- বর্তমান Firebase, D1 ও GitHub dataset-এর schema ও data parity যাচাই।
- GitHub snapshot-এর আকার, প্রকাশ পদ্ধতি ও freshness policy নির্ধারণ।
- Durable Pending Changes store এবং replay mechanism বাস্তবায়ন ও failure test।
- Concurrent edit, duplicate operation, conflict, partial sync ও recovery test।
- Firebase quota exhaustion, D1 outage এবং উভয় live database outage—প্রতিটি পরিস্থিতির end-to-end test।
- Backup/restore test সফল না হওয়া পর্যন্ত পুরোনো ডেটা বা database মুছে ফেলা যাবে না।

**বাস্তবায়ন অবস্থা:** এই নথি স্থাপত্যের প্রস্তাব ও নির্দেশিকা। এতে বর্ণিত সব ব্যবস্থা কোডে ইতিমধ্যে বাস্তবায়িত হয়েছে—এমন দাবি করা হচ্ছে না।



১. GitHub - সম্পূর্ণ MCQ Dataset, JSON, Version History, Backup এবং পরিবর্তনের রেকর্ড।

২. Firebase — Primary Live Database
দ্রুত MCQ Read/Write, Admin Edit, Student History, Authentication এবং Live Data।

৩. Cloudflare D1 — Secondary Live Database Firebase unavailable বা quota শেষ হলে MCQ Read/Write চালু রাখবে।


## ৯. চূড়ান্ত Data Ownership ও Read Matrix (২০২৬-১২-২৮)

এই অংশটি আগের সাধারণ/বিস্তৃত Live Data বর্ণনাকে নির্দিষ্ট করে এবং Data Read-এর ক্ষেত্রে অগ্রাধিকার পাবে।

### GitHub — MCQ Master Dataset-এর একমাত্র Read Source

নিচের সব MCQ ও academic/master content GitHub-এর version-controlled JSON/dataset থেকে Read হবে:

- MCQ question, options, correct answer ও explanation
- Question ও explanation image references/metadata
- Subject, Chapter, Topic ও Subtopic
- Exam Metadata ও Institution Information
- Exam History / প্রশ্নটি কোন কোন পরীক্ষায় এসেছে

এই তালিকার তথ্য Firebase বা Cloudflare D1 থেকে Student/Admin app-এর সাধারণ Read path-এ পড়া হবে না। GitHub dataset-ই এই তথ্যের Master Source। GitHub snapshot/JSON-এর version, commit এবং generatedAt/freshness metadata যাচাই করতে হবে। GitHub সাময়িকভাবে unavailable হলে আগে থেকে cache করা সর্বশেষ যাচাইকৃত snapshot ব্যবহার করা যেতে পারে; stale data-এর অবস্থা স্পষ্ট রাখতে হবে।

### Firebase — Primary Live Data Source

Firebase থেকে Read হবে কেবল নিচের পাঁচটি Live Data category:

1. Model Test
2. App Configuration
3. Student History
4. Bookmark / দাগান
5. Student Progress

Firebase Authentication আলাদা পরিচয়-যাচাই সেবা হিসেবে Firebase Auth-এ থাকবে; এটি Cloudflare D1-এ কপি করে Authentication প্রতিস্থাপন করা হবে না।

### Cloudflare D1 — Secondary Live Data Source

উপরের একই পাঁচটি Live Data category Cloudflare D1-এও রাখা হবে এবং Firebase unavailable/quota exhausted হলে সেখান থেকে Read/Write হবে। D1-এর Student-specific record অবশ্যই authenticated user ID-এর সঙ্গে যুক্ত ও server-side authorization দ্বারা সুরক্ষিত থাকবে। ব্যক্তিগত Student Data কখনো public GitHub dataset-এ প্রকাশ করা যাবে না।

### চূড়ান্ত Read Matrix

| Data Category | GitHub | Firebase | Cloudflare D1 |
|---|---|---|---|
| MCQ, Options, Answer, Explanation | Read (Master) | — | — |
| Question/Explanation Image References | Read (Master) | — | — |
| Subject, Chapter, Topic, Subtopic | Read (Master) | — | — |
| Exam Metadata, Institution, Exam History | Read (Master) | — | — |
| Model Test | — | Read/Write (Primary) | Read/Write (Fallback) |
| App Configuration | — | Read/Write (Primary) | Read/Write (Fallback) |
| Student History | — | Read/Write (Primary) | Read/Write (Fallback) |
| Bookmark / দাগান | — | Read/Write (Primary) | Read/Write (Fallback) |
| Student Progress | — | Read/Write (Primary) | Read/Write (Fallback) |
| Authentication | — | Firebase Auth | Firebase Auth যাচাইয়ের পর অনুমোদিত ডেটা অ্যাক্সেস; D1 নিজে Auth provider নয় |

### Runtime routing rules

- MCQ/master-content request সরাসরি GitHub dataset/snapshot reader ব্যবহার করবে; Firebase/D1 fallback-এ যাবে না।
- পাঁচটি Live Data category-র request প্রথমে Firebase-এ যাবে; quota/availability failure হলে D1-এ fallback করবে।
- Permission, authentication, validation বা security error-এ fallback করা যাবে না।
- Firebase পুনরায় সচল হলে পাঁচটি Live Data category-র পরবর্তী request Firebase-এ ফিরবে; D1-এ হওয়া unsynced write আগে idempotent/version-aware reconciliation করতে হবে।
- এই Data Read বিভাজনের কারণে UI, question schema বা বিদ্যমান feature redesign করা যাবে না।

**বাস্তবায়ন অবস্থা:** এই section-এ সম্মত Data Ownership ও routing specification নথিভুক্ত করা হয়েছে। Application code, Firebase/D1 schema, data parity, security rules এবং runtime behavior audit/test না করা পর্যন্ত এটি implementation complete হওয়ার প্রমাণ নয়।
