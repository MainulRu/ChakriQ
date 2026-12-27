# চাকরিQ-এর ডেটাবেস বিকল্প ব্যবস্থা

**অবস্থা:** সম্মত স্থাপত্য ও বাস্তবায়ন নির্দেশিকা  
**রিপোজিটরি:** `MainulRu/ChakriQ`  
**সর্বশেষ নথিভুক্ত:** ২০২৬-১২-২৮

## ১. ডেটাবেস ব্যবহারের অগ্রাধিকার

চাকরিQ-তে তিন স্তরের ডেটাবেস ব্যবস্থা থাকবে। ডেটা পড়া বা লেখার সময় সবসময় প্রথমে সর্বোচ্চ অগ্রাধিকারের সচল উৎসটি ব্যবহার করতে হবে।

১. **Firebase Firestore — প্রধান ডেটাবেস**
   - স্বাভাবিক অবস্থায় সব ডেটা পড়া ও লেখার কাজ Firebase-এ হবে।
   - Firebase সচল এবং ব্যবহারের সীমা অতিক্রম না করলে এটিই সর্বোচ্চ অগ্রাধিকারের উৎস থাকবে।

২. **Cloudflare D1 — দ্বিতীয় বিকল্প**
   - Firebase অচল হলে, অথবা Firebase-এর ব্যবহারের সীমা শেষ হলে Cloudflare D1 ব্যবহার করতে হবে।
   - Firestore-এর HTTP 429 বা `RESOURCE_EXHAUSTED`-এর মতো কোটা-সংক্রান্ত ত্রুটিও এর অন্তর্ভুক্ত।
   - Firebase-এর পর D1-ই হবে পরবর্তী অগ্রাধিকার।

৩. **GitHub ডেটাবেস স্ন্যাপশট — সর্বশেষ বিকল্প**
   - Firebase এবং Cloudflare D1—দুটিই অচল হলে বা উভয়ের ব্যবহারের সীমা শেষ হলে GitHub-এ সর্বশেষ সফলভাবে সংরক্ষিত ডেটাবেস স্ন্যাপশট ব্যবহার করতে হবে।
   - GitHub স্বাভাবিক প্রধান ডেটাবেস নয়; এটি সর্বশেষ বিকল্প।

## ২. ডেটাবেস সচল হলে আগের অগ্রাধিকারে ফেরা

সবসময় যে সর্বোচ্চ অগ্রাধিকারের ডেটাবেস সচল আছে, সেটিই নির্বাচন করতে হবে।

| Firebase | Cloudflare D1 | ব্যবহৃত ডেটাবেস |
|---|---|---|
| সচল | যেকোনো অবস্থা | Firebase |
| অচল | সচল | Cloudflare D1 |
| অচল | অচল | GitHub স্ন্যাপশট |

উচ্চ অগ্রাধিকারের ডেটাবেস আবার সচল হলে স্বয়ংক্রিয়ভাবে সেটিতে ফিরে যেতে হবে:
- GitHub থেকে D1 সচল হলে D1-এ ফিরতে হবে।
- D1 থেকে Firebase সচল হলে Firebase-এ ফিরতে হবে।

উচ্চ অগ্রাধিকারের ডেটাবেস সচল ও ব্যবহারযোগ্য প্রমাণিত হওয়ার পরও নিচের স্তরের ডেটাবেস ব্যবহার চালিয়ে যাওয়া যাবে না।

## ৩. GitHub স্ন্যাপশট ও Admin সম্পাদনা

- GitHub-এ সর্বশেষ সফলভাবে সিঙ্ক হওয়া ডেটাবেস স্ন্যাপশট রাখতে হবে।
- স্ন্যাপশট নিজে সরাসরি পরিবর্তনযোগ্য মূল ডেটাবেস নয়; এটি পড়ার উৎস হিসেবে থাকবে।
- **Firebase ও D1 দুটোই অচল থাকলেও Admin-এর MCQ Management-এ MCQ দেখা, নতুন MCQ যোগ, Edit এবং Delete করার সুবিধা চালু রাখতে হবে।** শুধু GitHub fallback সক্রিয় বলে এই কাজগুলো বন্ধ করা যাবে না।
- GitHub fallback অবস্থায় Admin-এর প্রতিটি Add/Edit/Delete পরিবর্তন একটি নির্ভরযোগ্য, স্থায়ী **Pending Changes / Write Queue**-তে সংরক্ষণ করতে হবে। শুধু ব্রাউজারের অস্থায়ী state-এ রেখে দেওয়া যাবে না।
- Queue-তে প্রতিটি পরিবর্তনের জন্য unique operation ID, MCQ ID, পরিবর্তনের ধরন (Add/Edit/Delete), পরিবর্তিত ডেটা, সময়, Admin/actor পরিচয় এবং sync status রাখতে হবে।
- একই operation পুনরায় চালালেও যেন ডুপ্লিকেট MCQ বা ডুপ্লিকেট পরিবর্তন না হয়, সে জন্য idempotency ও conflict-check ব্যবস্থা রাখতে হবে।
- Queue-তে পরিবর্তন স্থায়ীভাবে সংরক্ষিত হওয়ার পরই Admin-কে জানাতে হবে যে পরিবর্তনটি Pending অবস্থায় সংরক্ষিত হয়েছে। স্থায়ীভাবে সংরক্ষিত না হলে সফল বলে দেখানো যাবে না।
- Queue-তে থাকা পরিবর্তনগুলো Admin-কে Pending/Syncing/Synced/Failed অবস্থা অনুযায়ী দেখাতে হবে। ব্যর্থ পরিবর্তন হারিয়ে ফেলা যাবে না; কারণসহ পুনরায় Sync করার সুযোগ রাখতে হবে।
- Queue-এর সংরক্ষণ ব্যবস্থা সার্ভার-সাইড ও নির্ভরযোগ্য হতে হবে। GitHub repository-কে queue storage হিসেবে ব্যবহার করলে নিরাপদ backend-এর মাধ্যমে authenticated write করতে হবে; GitHub token কখনো browser/client-এ রাখা যাবে না। বিকল্প durable storage ব্যবহার করলেও একই নিরাপত্তা ও স্থায়িত্ব নিশ্চিত করতে হবে।
- Firebase বা D1 আবার সচল হলে Pending Changes নির্ধারিত অগ্রাধিকার অনুযায়ী সক্রিয় ডেটাবেসে স্বয়ংক্রিয়ভাবে replay/sync করতে হবে।
- প্রতিটি operation সফলভাবে মূল ডেটাবেসে প্রয়োগ ও যাচাই হওয়ার পরেই সেটিকে Synced হিসেবে চিহ্নিত করতে হবে। ব্যর্থ হলে Pending/Failed অবস্থায় রেখে retry করতে হবে।
- Sync-এর সময় একই MCQ একাধিকবার তৈরি, পুরোনো তথ্য দিয়ে নতুন তথ্য overwrite, অথবা Delete ভুলভাবে বাতিল—এসব ঠেকাতে version/conflict resolution এবং idempotency প্রয়োগ করতে হবে।
- সব Pending Changes সফলভাবে Sync হওয়ার পর authoritative ডেটাবেস থেকে নতুন GitHub snapshot তৈরি ও হালনাগাদ করতে হবে।
- GitHub snapshot-এ প্রতিটি MCQ পরিবর্তনের জন্য আলাদা কমিট করা স্বাভাবিক ডেটা লেখার পদ্ধতি হবে না; snapshot batch আকারে প্রকাশ করতে হবে।

## ৪. ত্রুটি শনাক্তকরণ ও ডেটা সুরক্ষা

- ব্যবহারের সীমা শেষ হওয়া এবং সার্ভিস অচল হওয়ার ত্রুটি আলাদাভাবে শনাক্ত করতে হবে।
- শুধু পরিচিত কোটা বা সার্ভিস-অপ্রাপ্যতার ত্রুটিতে বিকল্প ডেটাবেস ব্যবহার করতে হবে।
- ভুল ডেটা, যাচাই-সংক্রান্ত ত্রুটি, অনুমতি বা নিরাপত্তাজনিত ত্রুটিকে কোটা-সংক্রান্ত ত্রুটি হিসেবে ধরে বিকল্প ডেটাবেসে যাওয়া যাবে না।
- কোন ডেটাবেস থেকে তথ্য এসেছে, তা প্রয়োজন অনুযায়ী রেকর্ড ও প্রদর্শন করতে হবে। উদাহরণ: `উৎস: Cloudflare D1`, `উৎস: GitHub Snapshot`।
- ডেটাবেস পরিবর্তনের সময় একই তথ্য একাধিকবার লেখা ঠেকাতে হবে।
- প্রশ্নের আইডি, পরীক্ষার ইতিহাস এবং প্রচলিত ডেটাসেটের অন্যান্য নির্ধারিত ফিল্ড অপরিবর্তিত রাখতে হবে।
- Snapshot-এর তৈরি ও সর্বশেষ হালনাগাদের সময় সংরক্ষণ করতে হবে, যাতে পুরোনো ডেটা ব্যবহৃত হচ্ছে কি না বোঝা যায়।
- Pending Changes-এর ব্যাকআপ, access control, audit log এবং retry ব্যবস্থা থাকতে হবে; অননুমোদিত ব্যবহারকারী যেন queue বা GitHub write করতে না পারে।

## ৫. বাধ্যতামূলক অগ্রাধিকার

**Firebase → Cloudflare D1 → GitHub স্ন্যাপশট**

বিকল্প ডেটাবেস নির্বাচন এবং আগের ডেটাবেসে স্বয়ংক্রিয়ভাবে ফিরে আসা—উভয় ক্ষেত্রেই এই অগ্রাধিকার মানতে হবে। এই ক্রম পরিবর্তন করা যাবে না এবং GitHub-কে সর্বশেষ বিকল্প থেকে বাদ দেওয়া যাবে না।

**বিশেষ নিয়ম:** GitHub fallback অবস্থায় Admin-এর MCQ Add/Edit/Delete বন্ধ করা যাবে না। পরিবর্তনগুলো durable Pending Changes queue-তে নিরাপদে রেখে, Firebase বা D1 ফিরে এলে যাচাইসহ Sync করতে হবে।


## ৬. নির্দিষ্ট Data Read Scope — চূড়ান্ত সিদ্ধান্ত (২০২৬-১২-২৮)

এই অংশটি আগের সাধারণ fallback বর্ণনার Data Read scope নির্দিষ্ট করে। সব ডেটা একই fallback chain-এ যাবে না; Data Category অনুযায়ী আলাদা routing হবে।

### A. GitHub থেকে Read হবে — MCQ Master Dataset

- MCQ question, options, answer, explanation
- Question/explanation image references ও metadata
- Subject, Chapter, Topic, Subtopic
- Exam Metadata, Institution Information ও Exam History

এগুলো GitHub-এর version-controlled canonical JSON/dataset থেকে Read হবে। এই category-গুলোর সাধারণ app read path Firebase বা D1-এ যাবে না। GitHub dataset-এর commit/version, generatedAt এবং freshness যাচাই করতে হবে। প্রয়োজন হলে সর্বশেষ যাচাইকৃত local/CDN snapshot cache থেকে Read করা যাবে; cache stale হলে তা শনাক্তযোগ্য হতে হবে।

### B. Firebase থেকে Read/Write হবে — পাঁচটি Live Data Category

1. Model Test
2. App Configuration
3. Student History
4. Bookmark / দাগান
5. Student Progress

এগুলো Firebase-এর Primary Live Data। Firebase Authentication Firebase Auth-এই থাকবে।

### C. Cloudflare D1 থেকে Read/Write হবে — একই পাঁচটি Category

Cloudflare D1 কেবল উপরের পাঁচটি Live Data category-র Secondary Live Database/Fallback হবে। Firebase unavailable বা quota শেষ হলে D1 ব্যবহার হবে। Student-specific data server-side authorization ও verified Firebase identity অনুযায়ী সুরক্ষিত রাখতে হবে। Public GitHub dataset-এ কোনো ব্যক্তিগত Student Data রাখা যাবে না।

### D. চূড়ান্ত Routing Table

| Data Category | GitHub | Firebase | Cloudflare D1 |
|---|---|---|---|
| MCQ, options, answer, explanation | Read (Master) | — | — |
| Image references, subject, chapter, topic | Read (Master) | — | — |
| Exam metadata, institution, exam history | Read (Master) | — | — |
| Model Test | — | Primary Read/Write | Fallback Read/Write |
| App Configuration | — | Primary Read/Write | Fallback Read/Write |
| Student History | — | Primary Read/Write | Fallback Read/Write |
| Bookmark / দাগান | — | Primary Read/Write | Fallback Read/Write |
| Student Progress | — | Primary Read/Write | Fallback Read/Write |
| Authentication | — | Firebase Auth | Firebase Auth remains identity provider |

### E. Error ও Recovery Rules

- GitHub Master Dataset read failure-এর জন্য Firebase/D1-এ MCQ fallback করা হবে না; সর্বশেষ যাচাইকৃত cached snapshot থাকলে সেটি ব্যবহার হবে, নইলে MCQ content unavailable হিসেবে জানাতে হবে।
- পাঁচটি Live Data category-তে Firebase-এর quota/availability error হলে D1 fallback হবে। Permission Denied, Auth, validation বা security error হলে fallback হবে না।
- Firebase ফিরে এলে D1-এ জমা pending changes idempotency key, version ও conflict checks দিয়ে reconcile করার পর Firebase Primary-তে ফিরে যেতে হবে।
- কোনো Student History, Bookmark বা Progress record GitHub-এ snapshot/backup হিসেবে প্রকাশ করা যাবে না।
- পুরোনো broad fallback wording-এর সঙ্গে এই section-এর বিরোধ হলে এই নির্দিষ্ট Data Read Scope-ই প্রাধান্য পাবে।

**বাস্তবায়ন অবস্থা:** এই নথি Data Read/Write scope নির্ধারণ করে; code migration, schema parity, authorization ও end-to-end test সম্পন্ন হয়েছে—এমন দাবি নয়।
