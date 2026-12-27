# ChakriQ Database Implementation Audit — বাংলা

তারিখ: ২০২৬-১২-২৮  
কাজের Branch: `main`  
Pre-implementation backup: `backup-before-database-implementation`

## ১. অনুমোদিত চূড়ান্ত Architecture

### GitHub — MCQ Master Dataset
GitHub-এর version-controlled JSON হবে MCQ ও Academic Master Data-এর একমাত্র Read Source:
- MCQ, Options, Answer, Explanation
- Question/Explanation Image References
- Subject, Chapter, Topic, Subtopic
- Exam Metadata, Institution Information, Exam History

### Firebase — Primary Live Database
Firebase থেকে Read/Write হবে:
- Model Test
- App Configuration
- Student History
- Bookmark / দাগান
- Student Progress
- Authentication Firebase Auth-এ থাকবে।

### Cloudflare D1 — Secondary Live Database
উপরের একই পাঁচটি Live Data category-র Read/Write fallback হবে। ব্যক্তিগত Student Data public GitHub dataset-এ রাখা যাবে না।

## ২. Repository Code Audit-এর পর্যবেক্ষণ

### MCQ Master Data
- `services/api/src/index.ts`-এর `publishedQuestionsRequest` বর্তমানে Firebase-কে প্রথমে Read করে, তারপর D1, সবশেষে GitHub JSON fallback করে। এটি নতুন সিদ্ধান্তের সঙ্গে মেলে না।
- `fetchCanonicalBcsDataset()` বর্তমানে `data/bcs_db/dataset/bcs_preliminary_question_bank.json` থেকে Dataset পড়ে এবং 41টি exam, 10টি taxonomy item ও 5,350টি question-এর নির্দিষ্ট count validate করে।
- `githubUniversalIndex()` এই BCS dataset থেকে Published প্রশ্নের index তৈরি করে।
- Universal question review/status workflow-এর GitHub sync আছে; `services/api/src/universal-status.ts`-এ Durable Object outbox এবং D1/GitHub sync tracking রয়েছে।
- Repository tree-তে BCS JSON, source-paper ও CSV draft files পাওয়া গেছে; এগুলো দেখে সব live/published MCQ ইতিমধ্যে একক GitHub Master Dataset-এ আছে বলে নিশ্চিত হওয়া যায় না।
- Admin-এর legacy MCQ workflows-এ Firestore `questions` ও `questionAnswers` সরাসরি Read/Write হয়। Universal question workflows-এ GitHub/D1 status sync আলাদা পথে চলে। তাই একবারে Firebase MCQ Read বন্ধ করলে Admin ও student feature ভাঙার ঝুঁকি আছে।

### Firebase ও D1 Live Data
- Worker-এর `featurePolicy()` Firebase `appConfig/paymentSettings` পড়ে এবং D1 `mcq_policy_cache`-এ সীমিত policy cache ব্যবহার করে।
- `mcq_practice_attempts` D1 table আছে এবং Practice History API D1 থেকে পড়তে পারে। Practice answer submit path-এ Firebase write ব্যর্থ হলে D1 fallback রয়েছে।
- Model Test-এর Worker session, test definition, question ও result flow-এ সরাসরি Firestore Read/Write রয়েছে। D1-এ `dashboard_content_items` mirror table আছে, কিন্তু এটি নিজে student runtime-এর পূর্ণ Model Test fallback নয়।
- Student Web/Android code-এ Bookmark Firebase subcollection `users/{uid}/bookmarks` ব্যবহার করে; IndexedDB local pending cache আছে। D1 server-side Bookmark replica/fallback এখনো এই audit-এ পাওয়া যায়নি।
- Student Progress-এর জন্য পাঁচ-category D1 fallback-কে সম্পূর্ণ করে এমন D1 table/API এই audit-এ পাওয়া যায়নি।
- Authentication Firebase Auth-এর ওপর নির্ভরশীল থাকবে; D1 Firebase Auth-এর বিকল্প হবে না।

## ৩. Cloudflare D1-এর বাস্তব Schema পর্যবেক্ষণ

Cloudflare D1 metadata endpoint থেকে পাওয়া Database:
- `chakriq-content-db` — UUID `e3085ba2-56ad-41bc-a127-6e9c2162f606`
- `chakriq-auth-otp-db` — UUID `84cdcc63-22a7-4906-b83e-8f2d9282f8b7`

Read-only `sqlite_master` query-তে Content DB-তে দেখা গেছে:
- `content_questions`, `content_answers`
- `universal_questions`, `universal_review_queue`, `universal_import_batches`
- `dashboard_content_items`, `dashboard_content_sync_state`, `dashboard_question_items`
- `chapter_practice_nodes`
- `universal_firebase_sync`

Auth/OTP DB-তে দেখা গেছে:
- `mcq_practice_attempts`
- `mcq_daily_usage`, `mcq_entitlement_cache`, `mcq_policy_cache`
- Password reset OTP ও rate-limit tables

গুরুত্বপূর্ণ: `num_tables` metadata field নির্ভরযোগ্য নয়; তাই schema যাচাই করা হয়েছে `sqlite_master` দিয়ে।

## ৪. Audit চলাকালে বাধা

D1 Content DB-তে row-count/record parity যাচাইয়ের প্রথম read-only query-তেই Cloudflare API জানিয়েছে যে Account-এর D1 Free Tier দৈনিক Row Read limit শেষ। ফলে:
- D1 table-এর record count যাচাই হয়নি।
- Firebase বনাম D1 parity যাচাই হয়নি।
- D1 থেকে GitHub-এ পূর্ণ MCQ export নিরাপদে করা যায়নি।

এই সীমাবদ্ধতা এড়াতে কোনো destructive operation, schema alteration, backfill, data overwrite বা delete করা হয়নি।

## ৫. নিরাপদ বাস্তবায়নের বাধ্যতামূলক ক্রম

1. D1 quota reset হলে Content DB ও Auth DB-এর table-wise row count, sample data, schema, index ও integrity যাচাই।
2. Firebase-এর live MCQ, exam metadata, institution, subject/chapter/topic এবং Universal question status-এর inventory তৈরি।
3. সব Published MCQ ও সংশ্লিষ্ট canonical metadata GitHub-এ version-controlled Master Dataset-এ একত্র করা। Draft/Review data-র workflow ও access control আলাদা করে নথিভুক্ত করা; অনুমোদন ছাড়া প্রকাশ করা যাবে না।
4. Export-এর আগে/পরে record count, unique ID, duplicate identity, answer, explanation, image references, exam history এবং checksum মিলিয়ে parity report তৈরি।
5. GitHub Master Dataset Reader-কে Web, Android ও Worker-এ একই response contract-এ সংযুক্ত করা; সব MCQ path GitHub Master Source-এ না আসা পর্যন্ত পুরোনো path সরানো যাবে না।
6. Model Test, App Configuration, Student History, Bookmark ও Student Progress-এর জন্য D1 schema, indexes, user scoping, idempotency key, version/conflict handling ও API সম্পূর্ণ করা।
7. Firebase Primary → D1 Fallback routing শুধু availability/quota failure-এ চালু করা; Auth, Permission Denied, Validation ও Security error কখনো fallback trigger করবে না।
8. Firebase ও D1 recovery হলে pending operation idempotently reconcile করে Firebase Primary-তে ফিরতে হবে। Queue item confirmed না হওয়া পর্যন্ত delete করা যাবে না।
9. Web ও Android—দুটির integration, automated tests, quota/failure simulation, security rules, deployment ও post-deploy smoke tests সম্পন্ন করতে হবে।

## ৬. Data Safety ও UI Constraints

- কোনো existing Firebase/D1 data delete বা overwrite করা যাবে না যতক্ষণ না backup ও parity নিশ্চিত।
- Public GitHub-এ Student History, Bookmark, Student Progress, tokens, private account data বা secrets রাখা যাবে না।
- Firebase Auth-ই identity provider থাকবে।
- UI layout, color, typography, spacing, navigation বা existing features redesign করা যাবে না।
- Backup branch `backup-before-database-implementation` অক্ষত রাখতে হবে।
- Code changes কেবল verified, testable ছোট ধাপে `main`-এ commit করতে হবে।

## ৭. বাস্তবায়ন অবস্থা

এই commit-এ audit ও implementation gate নথিভুক্ত করা হয়েছে। এটি code migration, data transfer বা runtime fallback complete হওয়ার প্রমাণ নয়। D1 quota reset ও full data parity verification ছাড়া MCQ source switch বা live-data migration করা নিরাপদ নয়।
