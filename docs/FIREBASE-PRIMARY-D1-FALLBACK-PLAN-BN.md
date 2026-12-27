# Firebase Primary ও D1 Fallback পরিকল্পনা

**প্রকল্প:** ChakriQ  
**রিপোজিটরি:** `MainulRu/ChakriQ`  
**শাখা:** `main`  
**নথির অবস্থা:** পরিকল্পনা ও অডিট নোট — মাইগ্রেশন সম্পন্ন হয়েছে এমন দাবি নয়।  
**সর্বশেষ অডিট নোট:** ২৭ ডিসেম্বর ২০২৬

## ১. লক্ষ্য

ChakriQ-এর প্রশ্ন ব্যবস্থাপনায় Firebase হবে প্রধান ডেটাবেস (Primary Database)। Firebase-এর Firestore কোটা শেষ হলে কেবল তখনই Cloudflare D1 সাময়িক বিকল্প (Fallback) হিসেবে কাজ করবে। Firebase-এর কোটা আবার চালু হলে পরবর্তী অনুরোধগুলো স্বয়ংক্রিয়ভাবে Firebase-এ ফিরে যাবে।

পুরো ব্যবস্থায় একই প্রশ্নের জন্য একই পরিচয়/ID থাকবে। Draft, Review ও Published-এর জন্য আলাদা প্রশ্ন বা আলাদা Question Identity তৈরি করা যাবে না।

## ২. বর্তমান অডিটে যা পাওয়া গেছে

বর্তমান কোড ও ডেটাবেস অডিট অনুযায়ী:

- Universal প্রশ্নের মূল payload এবং Draft/Review/Published status বর্তমানে Cloudflare D1-এ লেখা হয়।
- Durable Object-এ প্রশ্নের status ও version-সংক্রান্ত তথ্যও রাখা হয়।
- Published প্রশ্নের একটি অংশ Firebase-এ mirror/sync করা হয়।
- Student-side read path-এ D1, GitHub-এর canonical JSON এবং Firebase-এর প্রকাশিত/অনুমোদিত ডেটা ব্যবহারের ব্যবস্থা আছে।
- তাই বর্তমান ব্যবস্থা Firebase-primary নয়; D1-কেন্দ্রিক এবং Firebase আংশিক mirror হিসেবে ব্যবহৃত হচ্ছে।

### D1-এ সর্বশেষ সফল status count

| Status | প্রশ্নের সংখ্যা |
|---|---:|
| Draft | ৫,২০৫ |
| Review | ২ |
| Published | ১০৮ |
| **মোট** | **৫,৩১৫** |

এই সংখ্যা ২৭ ডিসেম্বর ২০২৬-এ সফল হওয়া read-only SQL গণনার ফল। পরবর্তী পরিবর্তনে সংখ্যা বদলাতে পারে।

## ৩. D1 Read Limit সংক্রান্ত বাধা

বিস্তারিত ডেটা যাচাইয়ের সময় Cloudflare D1 Free Tier-এর দৈনিক row-read limit শেষ হয়ে যায়। Cloudflare-এর প্রত্যুত্তরে জানানো হয়েছিল, দৈনিক সীমা UTC রাত ১২টায় পুনরায় চালু হবে।

- বাংলাদেশ সময় অনুযায়ী রিসেট: সকাল ৬টা।
- সীমা রিসেট হওয়ার আগে বড় D1 query পুনরায় চালানো হবে না।
- শুধু এই কারণে এখনই Paid Plan-এ আপগ্রেড করার সিদ্ধান্ত নেওয়া হয়নি।
- রিসেটের পর প্রথমে read-only query দিয়ে ডেটা ও status count যাচাই করতে হবে।

## ৪. ডেটা মাইগ্রেশনের নিয়ম

D1-এর সব Draft, Review ও Published প্রশ্ন Firebase-এ স্থানান্তর করতে হবে। মাইগ্রেশনের সময়:

1. প্রতিটি প্রশ্নের বর্তমান ID অপরিবর্তিত রাখতে হবে; canonical ID হবে `q_<sha256>`।
2. Draft, Review ও Published status হুবহু সংরক্ষণ করতে হবে।
3. প্রশ্ন, অপশন, সঠিক উত্তর, ব্যাখ্যা, বিষয়/অধ্যায়, পরীক্ষার তথ্য এবং Exam History অক্ষত রাখতে হবে।
4. Verification status ও সংশ্লিষ্ট metadata সংরক্ষণ করতে হবে।
5. একই প্রশ্নের দ্বিতীয় ID বা আলাদা Draft identity তৈরি করা যাবে না।
6. মাইগ্রেশনের আগে ও পরে মোট সংখ্যা, status অনুযায়ী সংখ্যা এবং ID মিলিয়ে দেখতে হবে।
7. কোনো প্রশ্ন বাদ পড়লে বা একই ID-তে ভিন্ন payload পাওয়া গেলে Primary source পরিবর্তন করা যাবে না; আগে সমস্যা সমাধান করতে হবে।
8. Student History, ব্যবহারকারীর তথ্য বা অন্য কোনো production data পরিবর্তন করা যাবে না।

## ৫. Firebase Primary ও D1 Fallback-এর আচরণ

### স্বাভাবিক অবস্থা

- প্রশ্ন পড়া ও লেখা—দুটির প্রধান উৎস হবে Firebase।
- Admin এবং Student—উভয় অংশে একই canonical question ID ব্যবহার হবে।
- Draft, Review ও Published-এর status এবং অনুমতি একই নিয়মে কার্যকর হবে।

### Firebase quota শেষ হলে

- কেবল Firestore-এর quota-সংক্রান্ত `RESOURCE_EXHAUSTED` বা সমতুল্য নিশ্চিত quota error হলে D1 fallback চালু হবে।
- Network error, Permission Denied, Authentication error, malformed request বা অন্য সাধারণ error-কে quota exhaustion ধরে D1-এ পাঠানো যাবে না।
- Fallback-এও একই question ID, status, verification এবং metadata ব্যবহার করতে হবে।
- Fallback চালু হওয়ার কারণে প্রশ্নের নতুন identity বা আলাদা data model তৈরি করা যাবে না।

### Firebase quota ফিরে এলে

- Fallback-কে স্থায়ী mode হিসেবে ধরে রাখা যাবে না।
- পরবর্তী অনুরোধে Firebase পুনরায় পরীক্ষা করতে হবে।
- Firebase সফল হলে স্বয়ংক্রিয়ভাবে Firebase Primary-তে ফিরে যেতে হবে।
- Fallback চলাকালে D1-এ হওয়া পরিবর্তন Firebase-এ ফেরত পাঠানোর নির্ভরযোগ্য reconciliation/sync নিশ্চিত করতে হবে। Sync যাচাই না হওয়া পর্যন্ত দুই ডেটাবেসকে একই অবস্থায় আছে বলে দাবি করা যাবে না।

## ৬. Admin Filter, Pagination ও Publish

নিচের সব কাজ একই canonical data source ও একই ID/status নিয়ম অনুসরণ করবে:

- Admin Question Filter
- Pagination ও page navigation
- Draft তালিকা
- Review Queue
- Draft Update
- Publish / Unpublish এবং status পরিবর্তন
- Student-side Published question read

বিশেষভাবে নিশ্চিত করতে হবে:

- Filter পরিবর্তন করলে ফলাফল সঠিক source থেকে আসে।
- Pagination-এ duplicate বা বাদ পড়া প্রশ্ন থাকে না।
- Draft/Review প্রশ্ন Student-side Published তালিকায় দেখা যায় না।
- Publish করার আগে প্রয়োজনীয় verification ও role permission পরীক্ষা হয়।
- Publish-এর পর একই প্রশ্নের ID অপরিবর্তিত থাকে।

## ৭. বাস্তবায়ন ও যাচাইয়ের ধাপ

- [ ] বর্তমান `main` এবং backup branch-এর SHA যাচাই।
- [ ] D1 quota reset-এর পর read-only পূর্ণ ডেটা অডিট।
- [ ] Firebase collection/schema ও security rules যাচাই।
- [ ] ৫,৩১৫টি (অথবা নতুন অডিটে পাওয়া প্রকৃত সংখ্যা) প্রশ্নের ID/status/metadata dry-run reconciliation।
- [ ] ব্যাচভিত্তিক মাইগ্রেশন; প্রতিটি ব্যাচের ফলাফল যাচাই।
- [ ] Firebase-এ সব প্রশ্ন ও status সম্পূর্ণ আছে নিশ্চিত করা।
- [ ] Firebase Primary read/write path চালু করা।
- [ ] শুধু quota-specific error-এ D1 fallback পরীক্ষা।
- [ ] Firebase quota ফিরে এলে স্বয়ংক্রিয়ভাবে Primary-তে ফেরার পরীক্ষা।
- [ ] Admin Filter ও Pagination পরীক্ষা।
- [ ] Publish পরীক্ষা এবং Student-side visibility পরীক্ষা।
- [ ] চূড়ান্ত count, ID, status ও metadata reconciliation রিপোর্ট।

## ৮. লাইভ টেস্টের সীমা

কোড/স্বয়ংক্রিয় পরীক্ষায় Filter, Pagination ও Publish-এর আচরণ যাচাই করা যাবে। কিন্তু বাস্তব Admin session এবং নিরাপদ disposable test question ছাড়া production Admin panel-এ live Publish test সম্পন্ন হয়েছে বলে দাবি করা যাবে না।

লাইভ পরীক্ষায় বাস্তব শিক্ষার্থীর প্রশ্ন-ইতিহাস বা অন্য production record ব্যবহার করা যাবে না। পরীক্ষার জন্য আলাদা disposable প্রশ্ন ব্যবহার করতে হবে এবং কেবল সেই পরীক্ষার তৈরি রেকর্ডই পরিষ্কার করা যাবে।

## ৯. Backup ও পরিবর্তন নীতি

- সব কোড পরিবর্তন সরাসরি `main` branch-এ হবে।
- ঝুঁকিপূর্ণ পরিবর্তনের আগে বর্তমান `main` থেকে backup branch রাখতে হবে।
- বর্তমান ChakriQ UI—layout, color, typography, spacing ও বিদ্যমান feature—অপরিবর্তিত রাখতে হবে; এই কাজের জন্য redesign করা যাবে না।
- Student History বা অন্য unrelated production data স্পর্শ করা যাবে না।
- Migration, sync, deployment বা live test সফল হয়েছে—এমন দাবি কেবল বাস্তব যাচাইয়ের পর করা যাবে।

## ১০. বর্তমান অগ্রগতি

**সম্পন্ন:** কোড/আর্কিটেকচার অডিটের প্রাথমিক ধাপ এবং D1-এর status অনুযায়ী read-only count।

**অপেক্ষমাণ:** D1 দৈনিক Read Limit রিসেট হওয়ার পর পূর্ণ ডেটা যাচাই, Firebase schema যাচাই, migration dry-run, migration, source switch এবং live Admin tests।

**Backup branch:** `backup/firebase-primary-fallback-20261227`  
**Backup-এর ভিত্তি commit:** `135d19ee15a1b9c5ee233c391ab5df2ac28f0e7b`

> **গুরুত্বপূর্ণ:** এই নথি বাস্তবায়নের লক্ষ্য, নিয়ম ও বর্তমান বাধা সংরক্ষণ করে। এটি migration বা Firebase Primary switch সম্পন্ন হওয়ার প্রমাণ নয়।


## ১১. ২০২৬-১২-২৮ তারিখের চূড়ান্ত Data Ownership সিদ্ধান্ত — পূর্বের MCQ Migration পরিকল্পনা সংশোধিত

এই নথির ৪–৭ নম্বর অংশে MCQ-কে Firebase-এ স্থানান্তর করে Firebase Primary/D1 fallback করার যে প্রস্তাব ছিল, তা পরবর্তী সম্মত Architecture অনুযায়ী আর কার্যকর নয়। নতুন সিদ্ধান্তে MCQ ও academic master content GitHub-এর canonical JSON/dataset থেকেই Read হবে; MCQ-এর সাধারণ Read path Firebase বা Cloudflare D1-এ যাবে না। তাই MCQ-কে Firebase/D1-এ স্থানান্তরের পূর্বের পরিকল্পনা অনুসরণ করা যাবে না।

Firebase ও Cloudflare D1-এ কেবল এই পাঁচটি Live Data category থাকবে:

1. Model Test
2. App Configuration
3. Student History
4. Bookmark / দাগান
5. Student Progress

এই পাঁচটির জন্য Firebase হবে Primary Live Database এবং Cloudflare D1 হবে Secondary Live Database/Fallback। Firebase Authentication Firebase Auth-এই থাকবে। ব্যক্তিগত Student Data public GitHub dataset-এ রাখা যাবে না।

MCQ Read: GitHub only (Master Dataset)।
Live Data Read/Write: Firebase → Cloudflare D1।
Authentication: Firebase Auth।

এই সংশোধিত সিদ্ধান্তই এই নথির পুরোনো MCQ migration পরিকল্পনার ওপর প্রাধান্য পাবে। বাস্তব কোড ও ডেটাবেসে পরিবর্তন আনার আগে বিদ্যমান Worker, Firebase, D1 schema/data, GitHub dataset এবং security rules অডিট করতে হবে।

**বাস্তবায়ন অবস্থা:** সিদ্ধান্ত ও পরিকল্পনা নথিভুক্ত; কোড migration বা database transfer সম্পন্ন হয়েছে—এমন দাবি নয়।
