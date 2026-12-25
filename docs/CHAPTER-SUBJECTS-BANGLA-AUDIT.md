# ChakriQ — chapterSubjects বাংলা পূর্ণ অডিট, টেস্ট ও কাজের নোট

তারিখ: ২৬ ডিসেম্বর ২০২৬  
স্ট্যাটাস: **অডিট ও পরিকল্পনা; ইমপোর্টের জন্য অনুমোদিত নয়।**

## কাজ আবার শুরু করার নির্দেশ

“chapterSubjects বাংলা Audit থেকে কাজ শুরু করো। আগে মূল PDF থেকে ১০২১টি প্রশ্ন সঠিকভাবে বের করো, তারপর topic mapping ও duplicate matching পরীক্ষা করো। বর্তমান Home design অপরিবর্তিত থাকবে।”

এই নোটে আগের চ্যাটের পরীক্ষার ফল, সংশোধন, সীমাবদ্ধতা এবং প্রস্তাব রাখা হয়েছে। পর্যবেক্ষণ, অনুমান ও অসমাপ্ত কাজ আলাদা করা হয়েছে।

## ১. অডিটের পরিধি

- GitHub: `MainulRu/ChakriQ`, branch `main`।
- ফোল্ডার: `data/chapterSubjects/`
- `BCS_QBank_02_Bangla_Full.csv` — ১,১৮৭,৬৯২ bytes।
- `BCS_QBank_02_Bangla_Full.json` — ১,৪৪১,৫৪৪ bytes।
- মূল PDF: `BCS_QBank_02_Bangla.pdf` (ব্যবহারকারীর দেওয়া; ১,৯৯০,৪২০ bytes)।
- Home Web: `student/web/index.html`, `student/web/js/app.js`।
- Home Android: `student/android/app/src/main/assets/js/app.js`।
- লক্ষ্য: PDF → সঠিক বাংলা প্রশ্ন → অধ্যায়/টপিক → কেন্দ্রীয় প্রশ্নব্যাংক; একই প্রশ্ন যেন দ্বিতীয়বার তৈরি না হয়।

প্রথমে ফাইল দুটির নিজস্ব অডিট করা হয়েছে। পরে ব্যবহারকারী আলাদাভাবে BCS DB-এর সঙ্গে মিল রেখে সাজানোর কথা বলেছেন; সেই অংশ আলাদা ইন্টিগ্রেশন প্রস্তাব। প্রথম ফাইল অডিটকে BCS DB দিয়ে যাচাই করা হয়েছিল বলে ধরা যাবে না।

## ২. বর্তমান CSV ও JSON পরীক্ষার ফল

| পরীক্ষা | ফল |
|---|---:|
| JSON মোট সারি | ১,০১৬ |
| CSV মোট ডেটা সারি | ১,০১৬ |
| JSON subject বাংলা | ১,০১৬ |
| chapter ফাঁকা | ১,০১৬ |
| question পূর্ণ | ৩৬৬ |
| question ফাঁকা | ৬৫০ |
| চারটি option পূর্ণ | ১,০১৬ |
| answer ক/খ/গ/ঘ | ১,০১৬ |
| ID পুনরাবৃত্তি | ০ |
| আলাদা topic label | ৪৪ |
| question-এ সন্দেহজনক contamination (heuristic) | ৩৪৮ |
| nonempty question-এর মধ্যে heuristic-এ না ধরা | ১৮ |
| ফাঁকা question-এর source/explanation-এ সম্ভাব্য প্রশ্ন উদ্ধারের প্রার্থী | ২৩২ |
| একই question text-এর duplicate group | ৭ |
| ওই group-এ অতিরিক্ত পুনরাবৃত্ত সারি | ১২ |
| একই option একাধিকবার আছে | ৫ সারি |
| option_a ১৫০ অক্ষরের বেশি | ১০ সারি |
| topic label-এর ঘোষিত সংখ্যা ও সারি সংখ্যায় অমিল | ২২টি label |

হিউরিস্টিক মানে সন্দেহ শনাক্ত করার নিয়ম; এটি ভুলের নিশ্চিত সংখ্যা নয়। ১৮টি heuristic-এ ধরা পড়েনি মানেই সঠিক নয়। ২৩২টি recovery candidate মানেই উদ্ধারযোগ্য বা বৈধ প্রশ্ন নয়।

### Answer বণ্টন

| Answer | সংখ্যা |
|---|---:|
| ক | ২৫০ |
| খ | ২৫৭ |
| গ | ২৭৩ |
| ঘ | ২৩৬ |
| মোট | ১,০১৬ |

Answer ফিল্ডে বৈধ অক্ষর থাকলেও প্রশ্ন ও options সঠিকভাবে একসঙ্গে আছে কি না তা প্রমাণিত হয় না।

### JSON field উপস্থিতি

- ID, page, subject, topic, options, answer, explanation: ১,০১৬।
- chapter: ০।
- exam_ref: ৫৯১।
- question: ৩৬৬।
- source: ৪১১।

### CSV encoding ও তুলনার সীমা

CSV header-এ UTF-8 BOM পাওয়া গেছে। প্রথম raw comparison-এ সব সারি আলাদা দেখানো হয়েছিল; BOM বাদ না দিয়ে সেটিকে প্রকৃত mismatch বলা ভুল হতো। পূর্ণ row-by-row equality যাচাই সম্পন্ন হয়নি। সঠিক পদ্ধতি: UTF-8-SIG দিয়ে CSV পড়া, header normalize করে JSON-এর সঙ্গে ID ও সব field তুলনা করা; missing/extra ID এবং field-level mismatch আলাদা রিপোর্ট করা।

## ৩. বর্তমান ডেটার উদাহরণ

- ID ১: question field-এ অধ্যায়/পরিসংখ্যানধর্মী লেখা পাওয়া গেছে: “প্রোচিীন যুগে (চিযর্ণোপিদ) ... ৫০তিম বিসিএস”; এটি পূর্ণ MCQ নয়।
- ID ২: question ফাঁকা।
- ID ৩: question-এ “(মাহবিুবিুল আলম) ৪৭তিম বিসিএস”; প্রকৃত প্রশ্ন নয়।
- ID ৯: question-এ চর্যাপদের উদ্ধৃতি ও ব্যাখ্যার মতো লেখা আছে; প্রশ্ন ও ব্যাখ্যা মিশেছে।
- ID ১১ ও ১২: question-এ ব্যাখ্যাধর্মী লেখা।
- ID ৫, ৭, ২৫, ২৭, ২৯, ৩৫: source field-এ প্রশ্নের fragment পাওয়ার ইঙ্গিত।
- ID ৭-এর source-এ ‘গীতিগোবিন্দ’ কাব্যের রচয়িতা জয়দেব সম্পর্কিত প্রশ্নের fragment পাওয়া গেছে।
- ID ২৫-এর source-এ চর্যাপদ আবিষ্কার এবং বাংলা ভাষার প্রথম কাব্যসংকলন সম্পর্কিত fragment পাওয়া গেছে।

এগুলো recovery candidate; PDF-এর সঙ্গে মিলিয়ে যাচাই ছাড়া উদ্ধারকৃত সঠিক প্রশ্ন হিসেবে প্রকাশ করা যাবে না।

Topic label উদাহরণ: `টপিক ১.১ · ২৫টি প্রশ্ন`। label নিজেই প্রকৃত topic title নয়। আগের ফাইলে ১.২ label ৫৯ হলেও ৫৮ সারি, ১.৩ label ২৪ হলেও ২৫ সারি, ২.৫ label ৪১ হলেও ৩৯ সারি, ৮.৬ label ১ হলেও ৩ সারি পাওয়া গিয়েছিল।

## ৪. মূল PDF পরীক্ষা

ফাইল: `BCS_QBank_02_Bangla.pdf`। ৫০০ পৃষ্ঠা। Ononno Academy, নভেম্বর ২০২৬ সংস্করণ। কভারে:

- ৮টি অধ্যায়
- ৪৪টি টপিক
- ১,০২১টি প্রশ্ন
- প্রতি প্রশ্নের উত্তর ও ব্যাখ্যা
- সম্পূর্ণ ফ্রি; বিক্রয়ের জন্য নয়

পৃষ্ঠা বিন্যাস:

| PDF পৃষ্ঠা | বিষয় |
|---|---|
| ১ | প্রচ্ছদ |
| ২–৪ | সূচিপত্র |
| ৫ | নির্দেশনা |
| ৬ | প্রথম অধ্যায়ের সারাংশ |
| ৭–৪৯৯ | প্রশ্ন অংশ |
| ৫০০ | বিজ্ঞাপন |

PDF-এর text selectable; তবে PyMuPDF-এর plain text reading order দৃশ্যমান ক্রম নয়। কাস্টম ফন্টের কারণে অনেক অক্ষরও বিকৃত হয়ে বের হয়। পৃষ্ঠা ৭-এ প্রথমে topic statistics/exam/options/answer/explanation/source, তারপর প্রশ্ন ও প্রশ্ন নম্বর এসেছে। বর্তমান JSON-এর ভুলের সম্ভাব্য কারণ এটি; extraction pipeline-এর সম্পূর্ণ উৎস কোড পরীক্ষা না করে একে একমাত্র কারণ বলা যাবে না।

### PDF-এর প্রথম ও শেষ প্রশ্নের দৃশ্যমান যাচাই

পৃষ্ঠা ৭, প্রশ্ন ১: ‘কাআ তরুবর পঞ্চ বি ডাল’–পদটির রচয়িতা কে?

- ক) লুইপা
- খ) ভুসুকুপা
- গ) শবরপা
- ঘ) কাহুপা
- উত্তর: ক

পৃষ্ঠা ৪৯৯: প্রশ্ন ১০১৯–১০২১ আছে। প্রশ্ন ১০২১: ‘সততাই সর্বোৎকৃষ্ট পন্থা’–কোনটির অনুবাদ?

- ক) Honesty is the best virtue
- খ) Honesty is the better way
- গ) Honesty is a good way
- ঘ) Honesty is the best policy
- উত্তর: ঘ

পুরোনো JSON/CSV ১,০১৬ বনাম PDF ১,০২১; পার্থক্য ৫। কোন ৫টি প্রশ্ন বাদ গেছে, তা এখনও নির্ধারণ করা হয়নি। শুধু সংখ্যা দিয়ে ID gap চিহ্নিত করা যাবে না।

## ৫. PDF-এর প্রকৃত অধ্যায়

১. প্রাচীন ও মধ্যযুগের সাহিত্য  
২. আধুনিক যুগে: প্রধান সাহিত্যিক  
৩. আধুনিক যুগে: অন্যান্য সাহিত্যিক  
৪. সাহিত্য বিবিধ  
৫. ধ্বনি, বর্ণ ও বানান  
৬. শব্দ ও শব্দভাণ্ডার  
৭. শব্দগঠন ও পদ  
৮. বাক্য ও ভাষা  

### ৪৪টি টপিক — PDF সূচি অনুযায়ী

**অধ্যায় ১**
- ১.১ প্রাচীন যুগ (চর্যাপদ)
- ১.২ মধ্যযুগ (শ্রীকৃষ্ণকীর্তন, পদাবলি, মঙ্গলকাব্য, অনুবাদ ও রোমান্টিক কাব্য, আরাকান রাজসভা)
- ১.৩ লোকসাহিত্য, পুঁথি, গীতিকা, কবিগান ও বাউল

**অধ্যায় ২**
- ২.১ গদ্যের উদ্ভব ও বিকাশ (ফোর্ট উইলিয়াম কলেজ, রামমোহন, বিদ্যাসাগর, প্যারীচাঁদ)
- ২.২ মাইকেল মধুসূদন দত্ত
- ২.৩ বঙ্কিমচন্দ্র চট্টোপাধ্যায়
- ২.৪ মীর মশাররফ হোসেন
- ২.৫ রবীন্দ্রনাথ ঠাকুর
- ২.৬ কাজী নজরুল ইসলাম
- ২.৭ শরৎচন্দ্র চট্টোপাধ্যায়
- ২.৮ রোকেয়া সাখাওয়াত হোসেন
- ২.৯ জীবনানন্দ দাশ
- ২.১০ জসীমউদ্দীন

**অধ্যায় ৩**
- ৩.১ উনিশ শতকের অন্যান্য সাহিত্যিক (ঈশ্বর গুপ্ত, দীনবন্ধু, কায়কোবাদ প্রমুখ)
- ৩.২ বিশ শতকের অন্যান্য সাহিত্যিক (প্রমথ চৌধুরী, বিভূতিভূষণ, মানিক, মুজতবা আলী প্রমুখ)
- ৩.৩ বাংলাদেশের সাহিত্য (১৯৪৭-পরবর্তী: ফররুখ, শামসুর রাহমান, ওয়ালীউল্লাহ, মুনীর চৌধুরী প্রমুখ)
- ৩.৪ ভাষা আন্দোলন ও মুক্তিযুদ্ধভিত্তিক সাহিত্য

**অধ্যায় ৪**
- ৪.১ পত্রিকা ও সম্পাদক
- ৪.২ ছদ্মনাম ও উপাধি
- ৪.৩ পঙ্‌ক্তি ও উদ্ধৃতি
- ৪.৪ বিবিধ (সাহিত্যের ইতিহাস গ্রন্থ, সাহিত্যের রূপ, প্রতিষ্ঠান, পুরস্কার)

**অধ্যায় ৫**
- ৫.১ ধ্বনি ও বর্ণ (উচ্চারণ, ধ্বনি পরিবর্তন, যুক্তবর্ণ, অক্ষর)
- ৫.২ সন্ধি
- ৫.৩ ণত্ব ও ষত্ব বিধান
- ৫.৪ বানান

**অধ্যায় ৬**
- ৬.১ শব্দের শ্রেণিবিভাগ (উৎস, গঠন ও অর্থ অনুসারে)
- ৬.২ পারিভাষিক শব্দ
- ৬.৩ সমার্থক শব্দ
- ৬.৪ বিপরীতার্থক শব্দ
- ৬.৫ শব্দার্থ
- ৬.৬ এক কথায় প্রকাশ (বাক্য সংকোচন)
- ৬.৭ বাগধারা ও প্রবাদ-প্রবচন

**অধ্যায় ৭**
- ৭.১ সমাস
- ৭.২ প্রকৃতি ও প্রত্যয়
- ৭.৩ উপসর্গ
- ৭.৪ কারক ও বিভক্তি
- ৭.৫ পদ প্রকরণ (বিশেষ্য, বিশেষণ, সর্বনাম, অব্যয়, ক্রিয়া, ধাতু, কাল)
- ৭.৬ লিঙ্গ, বচন, পুরুষ ও দ্বিরুক্ত শব্দ

**অধ্যায় ৮**
- ৮.১ বাক্য প্রকরণ (গঠন, প্রকার, রূপান্তর, বাচ্য, উক্তি)
- ৮.২ বাক্য শুদ্ধি ও প্রয়োগ-অপপ্রয়োগ
- ৮.৩ বিরাম চিহ্ন
- ৮.৪ ভাষা, ব্যাকরণ ও অভিধান (ভাষার ইতিহাস, সাধু-চলিত, উপভাষা, লিপি)
- ৮.৫ ছন্দ ও অলংকার
- ৮.৬ অনুবাদ

উপরের বানান পাঠযোগ্য রূপে উপস্থাপিত; production taxonomy তৈরির আগে মূল সূচির সঙ্গে চূড়ান্ত যাচাই করতে হবে। ৪৪টি শিরোনাম থাকলেও প্রতি topic-এর PDF question count-এর পূর্ণ যোগফল এখনও পুনর্গণনা করা হয়নি।

## ৬. Home chapterSubjects ID পরীক্ষা

GitHub tree পর্যবেক্ষিত head: `68ca605bc630da61013b0843f555d354ac73e46e`।

Web HTML: `student/web/index.html` line 25:
```html
<div class="subject-picker-grid" id="chapterSubjects"></div>
```

Web এবং Android app.js-এর `renderChapterSubjects()`-এ একই subject key:

| ID | Home label | হার্ডকোডেড প্রশ্নসংখ্যা |
|---|---|---:|
| bn | ১. বাংলা | ৮০২ |
| en | ২. English | ১১,৫৪৫ |
| gk | ৩. সাধারণ জ্ঞান | ১,৪৯৫ |
| math | ৪. গণিত | ৮,৪৩৬ |
| science | ৫. বিজ্ঞান | ৮০৯ |
| ict | ৬. কম্পিউটার | ৬৬৩ |
| mental | ৭. মানসিক দক্ষতা | ১৬৮ |
| other | অন্যান্য | ৮৯১ |

এগুলো static সংখ্যা; live unique question count নয় বলে ধরে নিতে হবে। বাংলা PDF-এর ১,০২১-এর সঙ্গে Home-এর ৮০২ একই dataset হতে হবে এমন প্রমাণ নেই।

`bn` → `showBanglaIndex()`। `en` → `showEnglishIndex()`। অন্য subject-এর জন্য `renderSubjects()` ও matching `data-subject-id`। target না পেলে স্পষ্ট error handling পাওয়া যায়নি।

### বর্তমান বাংলা Home-এর UI taxonomy

বাংলা ব্যাকরণ:
- ১.১ ভাষা ও ব্যাকরণের ধারণা
- ১.২ ধ্বনিতত্ত্ব
- ১.৩ শব্দতত্ত্ব — শব্দ ও পদ
- ১.৪ বাক্যতত্ত্ব
- ১.৫ শব্দের অর্থ ও প্রয়োগ
- ১.৬ বানান ও উচ্চারণ

বাংলা সাহিত্য:
- ২.১ প্রাচীন ও মধ্যযুগ
- ২.২ আধুনিক যুগ
- ২.৩ পত্রপত্রিকা, ছদ্মনাম ও ছন্দ-অলংকার

এই UI numbering PDF-এর ১.১–৮.৬ numbering-এর সমতুল্য নয়। যেমন UI ১.১ ভাষা ও ব্যাকরণের ধারণা, PDF ১.১ প্রাচীন যুগ (চর্যাপদ)। সরাসরি নম্বর ধরে map করা যাবে না। কিছু Home chapter-এ nested topic card আছে, অন্য কিছুতে শুধু summary/description; সব ৪৪টি topic-এর জন্য বর্তমান UI-তে কার্যকর binding নিশ্চিত নয়।

### Chapter practice binding

Web ও Android উভয় app.js-এ `getChapterPracticeCatalog()` endpoint `/chapter-practice/catalog` থেকে nodes নেয়। `bindChapterPracticeTopicCards()` বাংলা ও English host-এর `details.home-subtopic-card` bind করে।

Matching শর্ত:
- node type topic
- subjectId নির্দিষ্ট `bn`/ `en`
- topic title UI title-এর সঙ্গে exact match
- status draft নয়
- parent ID chapter node-এর সঙ্গে মেলে
- parent chapter title UI title-এর সঙ্গে exact match
- ঠিক একটি candidate হতে হবে

একাধিক/কোনো candidate না থাকলে binding নীরবে বাদ যায়। Summary click `openChapterPracticeTopic(topic, chapter)` হয়ে `loadPublishedQuestions(topic.subjectId, chapter.title, topic.id)` ব্যবহার করে। অর্থাৎ বর্তমান code chapter title এবং singular topic ID-এর ওপর নির্ভরশীল। Web ও Android code মিল পাওয়া গেছে; live catalog/Firestore পরীক্ষা করা হয়নি।

## ৭. BCS DB ইন্টিগ্রেশন: আলাদা প্রস্তাব ও অসম্পূর্ণ পরীক্ষা

ব্যবহারকারী প্রথমে বলেছিলেন শুধু এই ফাইল পরীক্ষা করতে; পরে জিজ্ঞেস করেছেন BCS DB ও এই ফাইল কীভাবে একসঙ্গে সাজালে duplicate হবে না। নিচের অংশ দ্বিতীয় প্রশ্নের প্রেক্ষিতে; প্রথম ফাইলের গুণমান যাচাইয়ের প্রমাণ নয়।

`data/bcs_db/`-এর ১০ম–৫০তম BCS, ৪১টি JSON-কে ব্যবহারকারীর নির্দেশ অনুযায়ী trusted canonical reference ধরা হয়েছে। প্রত্যেকটিতে exam, ১০টি taxonomy item এবং subject_id/subject_en/subject_bn-সহ questions আছে। canonical ID/label পরিবর্তন করা যাবে না।

### আংশিক exact text matching পরীক্ষা

প্রথমে ৪১টি একসঙ্গে পরীক্ষা করতে গিয়ে tool-call limit হয়েছিল। পরে batch:

| পরীক্ষা | ফল |
|---|---:|
| ১০ম–১৭তম BCS | ১৫৭টি বাংলা reference question, exact match ০ |
| ১৮তম–২৫তম BCS | ১৪৪টি বাংলা reference question, exact match ০ |
| মোট ১৬টি পরীক্ষা | ৩০১টি বাংলা reference question, exact match ০ |
| ২৬তম–৫০তম | পরীক্ষা হয়নি |

Normalization: Unicode NFKC, lowercase, বাংলা অঙ্ককে ASCII, non-letter/non-number বাদ। Source JSON question field বনাম reference-এর subject_id 1। ভুল source question field, OCR বিকৃতি, এবং প্রশ্নের অনুপস্থিতি এই ০ ফলকে প্রভাবিত করতে পারে। এর মানে PDF-এ কোনো BCS প্রশ্ন নেই নয়। ২৬–৫০ পরীক্ষা না হওয়া এবং মূল PDF থেকে clean question extraction না হওয়া পর্যন্ত কোনো পূর্ণ matching percentage দেওয়া যাবে না।

### প্রস্তাবিত subject mapping (production নয়)

| Canonical BCS subject ID | প্রস্তাবিত Home subject ID |
|---:|---|
| 1 বাংলা | bn |
| 2 English | en |
| 3 বাংলাদেশ বিষয়াবলি | gk |
| 4 আন্তর্জাতিক বিষয়াবলি | gk |
| 5 ভূগোল, পরিবেশ ও দুর্যোগ ব্যবস্থাপনা | gk |
| 6 সাধারণ বিজ্ঞান | science |
| 7 কম্পিউটার ও তথ্যপ্রযুক্তি | ict |
| 8 গাণিতিক যুক্তি | math |
| 9 মানসিক দক্ষতা | mental |
| 10 নৈতিকতা, মূল্যবোধ ও সুশাসন | gk (সাময়িক প্রস্তাব) |

BCS canonical subject ID ও নাম আলাদা রেখে Home ID mapping করা উচিত। ID 10-এর mapping ব্যবহারকারীর অনুমোদন ছাড়া চূড়ান্ত নয়; বর্তমান code-এ ethics alias আছে, Home chapterSubjects-এ আলাদা ethics card নেই।

## ৮. Duplicate ছাড়া subject/chapter/topic ভিত্তিক প্রস্তাব

### মূল নীতি

একটি কেন্দ্রীয় question ID থাকবে। BCS view, chapter view, topic view ও exam view একই question record ব্যবহার করবে। একটি প্রশ্ন নতুন করে তৈরি হবে না শুধু অন্য topic বা exam-এ থাকার কারণে।

- BCS DB import: question ও exam history যুক্ত করবে।
- PDF exact verified match: বিদ্যমান প্রশ্নে chapter/topic/source যুক্ত করবে।
- PDF নতুন valid question: নতুন record।
- সন্দেহজনক মিল বা answer conflict: manual review।
- শুধু একই normalized text পাওয়া গেলেই সব ক্ষেত্রে blind merge নয়; subject context, options ও correct answer text পরীক্ষা করতে হবে।
- option order বদলালেও option text ও correct answer text মিলে গেলে duplicate candidate।
- original question, answer ও explanation নীরবে overwrite নয়।
- একটি প্রশ্ন একাধিক topic-এ থাকলে topic association আলাদা রাখা।
- unique question count ও topic association count আলাদা।

### উদাহরণ — শুধু নমুনা, বাস্তব ডেটা নয়

```json
{
  "id": "q_bn_000125",
  "subjectId": "bn",
  "chapterId": "bn_ch_01",
  "topicIds": ["bn_ch_01_topic_01"],
  "question": "উদাহরণ প্রশ্ন",
  "options": {"A":"বিকল্প ১","B":"বিকল্প ২","C":"বিকল্প ৩","D":"বিকল্প ৪"},
  "answer": "B",
  "sources": [
    {"type":"bcs_db","exam":"উদাহরণ পরীক্ষা"},
    {"type":"chapter_pdf","file":"BCS_QBank_02_Bangla.pdf","questionNumber":125}
  ]
}
```

উপরের ID, প্রশ্ন, answer ও exam কল্পিত। বর্তমান production schema হিসেবে ধরা যাবে না।

প্রস্তাবিত stable chapter ID: `bn_ch_01` থেকে `bn_ch_08`। Topic ID উদাহরণ `bn_ch_01_topic_01`, `bn_ch_02_topic_05`। এগুলোও প্রস্তাব; live ID যাচাই হয়নি।

### বর্তমান schema compatibility

বর্তমান practice loader singular `topic.id` এবং chapter title ব্যবহার করে। তাই `chapterId`/`topicIds` যুক্ত করার আগে:

1. live catalog-এর বাস্তব schema/export যাচাই।
2. বিদ্যমান chapter/topic ID পুনর্ব্যবহার সম্ভব কি না পরীক্ষা।
3. title exact matching থেকে ID-based matching-এ যাওয়ার পরিকল্পনা।
4. Web ও Android উভয় loader-এ backward compatibility।
5. API/Worker/Firestore query/index ও admin import যাচাই।
6. পুরোনো প্রশ্নের topicId migration-এর আগে backup এবং dry run।
7. live count কেবল unique published question দিয়ে গণনা।

এগুলো বাস্তবায়ন হয়নি। বর্তমান Home layout, রং, typography ও card design পরিবর্তন করার প্রয়োজন নেই।

## ৯. Smart Import সম্পর্কিত আগের code audit

- `valid()` subject ও chapter nonempty হলে গ্রহণ করে; `বিষয় শনাক্ত হয়নি`-ও nonempty হওয়ায় pass করতে পারে।
- duplicate lookup subject-scoped normalized question text। ভিন্ন subject-এ একই প্রশ্ন থাকলে duplicate নাও ধরা পড়তে পারে।
- আগের একটি পর্যবেক্ষণে options exact comparison-এর কথা বলা হয়েছিল; পরে code review-এ subject-scoped text lookup পাওয়া গেছে। কোন deployed version কার্যকর তা যাচাই না করে একটিকে সব version-এর জন্য চূড়ান্ত বলা যাবে না।
- existing match-এ original question/answer/explanation না বদলে exam history/legacy metadata update হয় — আগের audit অনুযায়ী।
- ব্যবহারকারীর লক্ষ্য: একই প্রশ্নে শুধু exam history/count/recent exam যোগ হবে; duplicate MCQ তৈরি হবে না।
- placeholder subject reject, global candidate search, conflict review ও topic-only update mode দরকার — এগুলো সুপারিশ, বর্তমান feature নয়।

## ১০. মূল PDF থেকে পুনরুদ্ধার পরিকল্পনা

বর্তমান ১,০১৬-row ফাইলকে patch করার বদলে মূল PDF থেকে fresh extraction প্রস্তাব।

1. PDF-এর page/coordinate/text block/font inspect।
2. দৃশ্যমান reading order অনুযায়ী question number anchor শনাক্ত।
3. question, exam reference, options, answer, explanation, source আলাদা block।
4. page-spanning question এবং multi-line option handling।
5. font decoding/OCR correction; মূল PDF-এর বিরুদ্ধে যাচাই।
6. TOC থেকে chapter ও topic boundary mapping।
7. ১–১,০২১ question number coverage, duplicate/missing/extra report।
8. প্রতিটি row-এ ৪টি option ও answer validity; answer text conflict review।
9. source page, original question number ও confidence/review status রাখা।
10. UTF-8-SIG CSV ও UTF-8 JSON export; round-trip field comparison।
11. ৪৪ topic count-এর sum ১,০২১ কি না পরীক্ষা।
12. সন্দেহজনক question/source/explanation leakage, empty field, repeated option, long option ও repeated question report।
13. clean data পাওয়া গেলে BCS DB exact/option matching; fuzzy candidate শুধু review।
14. Admin dry run; production write নয় যতক্ষণ না review ও approval সম্পন্ন।

OCR/text extraction সম্পন্ন হয়নি। PDF-এর ১,০২১ প্রশ্নই সঠিকভাবে machine-extracted হয়েছে বলে দাবি করা যাবে না।

## ১১. বাধা, সংশোধন ও সিদ্ধান্ত

- পুরোনো CSV/JSON import-ready নয়।
- মূল PDF পাওয়ার আগে BCS matching শুরু করা হয়েছিল; পরে ব্যবহারকারী শুধু এই ফাইল পরীক্ষা করতে বলেছেন। সে অনুযায়ী পৃথক ফাইল অডিট করা হয়েছে। BCS integration আলোচনা পরে ব্যবহারকারীর অনুরোধে।
- PDF selectable text থাকলেও extraction order ও glyph encoding সমস্যা আছে।
- পুরোনো ১,০১৬ বনাম PDF ১,০২১; missing ৫ শনাক্ত হয়নি।
- CSV/JSON সম্পূর্ণ equality যাচাই হয়নি।
- ২৬তম–৫০তম BCS matching হয়নি; ১০–২৫-এর exact zero ফল চূড়ান্ত নয়।
- live Firebase subject/catalog ও deployed Worker যাচাই হয়নি।
- static Home taxonomy এবং PDF taxonomy আলাদা; সরাসরি নম্বর/title mapping নিরাপদ নয়।
- topic/chapter IDs, ethics mapping, multi-topic schema, example import counts প্রস্তাব; ব্যবহারকারী অনুমোদিত বাস্তব schema নয়।
- PDF প্রকাশকের noncommercial নির্দেশ আছে; ChakriQ-এর ব্যবহার/পুনঃপ্রকাশের অনুমতি ও প্রযোজ্য সীমা যাচাই করা প্রয়োজন।
- এই নোটে কোনো প্রশ্ন JSON/CSV, app code, Firebase বা Worker পরিবর্তন করা হয়নি।

## ১২. পরবর্তী কাজের সুনির্দিষ্ট ক্রম

- [ ] মূল PDF থেকে ১০২১ প্রশ্নের fresh extraction।
- [ ] প্রশ্ন ১ ও ১০২১ এবং মাঝের random sample PDF-এর সঙ্গে মিল।
- [ ] missing/duplicate number এবং ৪৪ topic count পরীক্ষা।
- [ ] clean CSV/JSON equality test।
- [ ] live chapter catalog ID ও schema audit।
- [ ] Home taxonomy ↔ PDF taxonomy mapping table।
- [ ] BCS DB ১০–৫০ full exact/option matching report।
- [ ] candidate/conflict manual review।
- [ ] import dry run: নতুন প্রশ্ন / existing topic update / review / duplicate skipped।
- [ ] ব্যবহারকারীর অনুমোদনের পরই production migration/import।

শেষ সিদ্ধান্ত: **প্রথমে clean PDF extraction; এরপর stable topic mapping; এরপর duplicate-safe dry run। Home-এর বর্তমান design অপরিবর্তিত থাকবে।**


## ১৩. ২৬ ডিসেম্বর ২০২৬ — মূল PDF থেকে পুনরায় extraction ও matching-এর অগ্রগতি

কাজের branch: \`feature/bangla-qbank-pdf-extraction\`  
Backup base: \`backup/before-bangla-topic-mapping-2026-12-26\`  
মূল Home design ও student app files অপরিবর্তিত।

### ১৩.১ প্রশ্নসংখ্যা ও ক্রম — কাঠামোগত যাচাই

- PDF-এর প্রশ্ন অংশ ৭–৪৯৯ পৃষ্ঠা; মোট ৪৯৩ পৃষ্ঠা পড়া হয়েছে।
- PDF text-এর দৃশ্যমান reading order ধরে ১,০২১টি প্রশ্নের শুরু শনাক্ত হয়েছে।
- প্রশ্ন নম্বর ১–১,০২১: ১,০২১টি unique number; কোনো missing number নেই।
- প্রশ্ন ৯০৪-এর আগে \`★\` চিহ্ন থাকায় সাধারণ digit-only pattern দিয়ে ধরা যাচ্ছিল না; starred pattern যোগ করে সেটি উদ্ধার করা হয়েছে।
- ব্যাখ্যার ভেতরের ১৮০০, ১৯১৯, ১৯৭৯-এর মতো সালকে প্রশ্ন নম্বর হিসেবে বাদ দেওয়া হয়েছে।
- প্রতিটি question block-এ চারটি option ও explanation field পাওয়া গেছে।
- ১,০১৬টি answer entry পাওয়া গেছে; ৫টি প্রশ্নে answer entry নেই। এর মধ্যে ২টিতে PDF বলেছে সঠিক উত্তর option-এ নেই (প্রশ্ন ১৮৯, ৪৩১), ৩টি প্রশ্ন সমস্যাযুক্ত হিসেবে চিহ্নিত (প্রশ্ন ৫২৬, ৫৩৬, ৯২২)। প্রশ্ন ২৩৫-এ উত্তর থাকলেও ব্যাখ্যায় প্রশ্নটিকে সমস্যাযুক্ত বলা হয়েছে।
- PDF-এর selectable text-এ custom font/spacing artifact আছে। তাই এই ধাপটি structure/order extraction; OCR/text correction এবং manual review শেষ না হওয়া পর্যন্ত extracted wording-কে clean final content বলা যাবে না।

### ১৩.২ Topic count ও range — যাচাইকৃত

- PDF-এর ৪৪টি topic heading পাওয়া গেছে।
- সব heading-এর printed question count যোগফল ১,০২১।
- প্রতিটি heading থেকে পরবর্তী heading পর্যন্ত question number গুনেও সংশ্লিষ্ট heading-এর count-এর সঙ্গে মিলেছে; ৪৪টির একটিতেও অমিল নেই।
- Topic range ধারাবাহিকভাবে ১–১,০২১ কভার করে।
- ৮টি chapter, ৪৪টি topic, question range, page start এবং proposed stable ID-সহ mapping file যোগ করা হয়েছে:
  \`data/chapterSubjects/BCS_QBank_02_Bangla_Topic_Mapping.json\`
- Commit: \`ce747e3c991122cc32e435add8af63140574de17\`
- এই ID-গুলো PDF-এর embedded ID নয়; এগুলো mapping-এর proposed ID। PDF-এর printed topic number (যেমন ১.১, ৮.৬) source key হিসেবে রাখা হয়েছে।

### ১৩.৩ BCS DB duplicate matching — প্রাথমিক fuzzy candidate report

৪১টি \`data/bcs_db/*.json\` ফাইলে \`subject_id=1\` বাংলা প্রশ্ন মিলিয়ে মোট ১,০০৮টি reference question পাওয়া গেছে। প্রশ্নের text এবং চারটি option normalize করে fuzzy similarity-তে:

| ফল | সংখ্যা |
|---|---:|
| BCS reference-এর candidate match pair | ৮৩৫ |
| আলাদা PDF question যেগুলোর অন্তত একটি candidate match আছে | ৮৩০ |
| একই exam slug-এ candidate match | ৫৮২ |
| অন্য exam slug-এ candidate match | ২৫৩ |
| বর্তমান threshold-এ candidate match না পাওয়া PDF question | ১৯১ |
| non-empty answer থাকা candidate pair-এ answer conflict | ১৮ |
| PDF answer অনুপস্থিত এমন candidate pair | ৪ |

এগুলো fuzzy candidate; confirmed duplicate count নয়। ২৫৩টি cross-exam candidate-এর ক্ষেত্রে একই প্রশ্ন অন্য BCS-এ এসেছে কি না, নাকি text similarity ভুল match করেছে, তা আলাদা করে যাচাই করতে হবে। ১৯১টি unmatched-এর মধ্যে OCR/font extraction noise-এর কারণে false negative থাকতে পারে।

কয়েকটি sample:
- PDF প্রশ্ন ১ ↔ \`50th_bcs_q173\`: answer A/A মিলে।
- PDF প্রশ্ন ২ ↔ \`49th_bcs_q088\`: PDF answer D, BCS DB answer B — conflict; কোনো merge/overwrite নয়।
- PDF প্রশ্ন ৩ ↔ \`47th_bcs_q001\`: answer A/A মিলে।

১৮টি answer conflict manual review queue-তে যাবে। PDF ও BCS DB-এর কোনো answer স্বয়ংক্রিয়ভাবে অন্যটির ওপর লেখা যাবে না।

### ১৩.৪ PDF-এর ভেতরে duplicate পরীক্ষা

- normalized question text-এ ১৯টি repeated-text group পাওয়া গেছে; এর অনেকগুলো generic stem (যেমন “কোন বানানটি শুদ্ধ?”), কিন্তু options আলাদা। শুধু question text দিয়ে merge করা যাবে না।
- question text + চারটি option একই এমন ১টি exact duplicate group পাওয়া গেছে: PDF প্রশ্ন ৮৭৪ ও ৮৭৫। দুইটির answer ও explanation-ও মিলে; exam badge আলাদা (২৪তম ও ১৭তম BCS)। এটি একটি question record এবং একাধিক exam appearance হিসেবে রাখার শক্তিশালী merge candidate।
- এই ফলেও বাকি fuzzy near-duplicate বা OCR-missed duplicate পুরোপুরি বাদ গেছে—এমন দাবি করা হচ্ছে না।

### ১৩.৫ ID নীতি ও পরবর্তী ধাপ

- \`bcs_db\` question object-এ explicit unique \`id\` field নেই; \`exam_slug\` ও \`question_number\` আছে।
- BCS reference ID তৈরির নিয়ম: \`<exam_slug>_q<zero-padded question_number>\`, যেমন \`50th_bcs_q173\`।
- PDF source question-এর provisional ID হতে পারে \`bn_pdf_q0001\`; BCS match নিশ্চিত হলে canonical BCS reference-এ link হবে। PDF topic ID আলাদা থাকবে।
- বর্তমানে ১৬৫টি unmatched-question-যুক্ত পৃষ্ঠা উচ্চ resolution-এ পুনরায় OCR করে পরীক্ষা চলছে। OCR ফলের পর fuzzy matching, unmatched ও conflict list আবার গণনা করতে হবে।
- Topic mapping JSON ছাড়া এখনো কোনো question JSON/CSV production file তৈরি বা import করা হয়নি।
- \`student/web/index.html\`, Web/Android \`app.js\`, Home design, Firebase ও Worker-এ কোনো পরিবর্তন করা হয়নি।

**বর্তমান সিদ্ধান্ত:** ১,০২১ প্রশ্নের কাঠামো ও ৪৪ topic range যাচাই হয়েছে; mapping file branch-এ যোগ হয়েছে। Question text-এর OCR correction, ১৯১ unmatched review, ১৮ answer conflict review এবং cross-exam duplicate confirmation বাকি। Import অনুমোদিত নয়।


### ১৩.৬ Matching পদ্ধতির সংশোধন — ২৬ ডিসেম্বর ২০২৬

আগের ১৩.৩-এর প্রথম হিসাবের দুটি সীমাবদ্ধতা সংশোধন করা হলো:

1. PDF exam badge থেকে প্রথমে সব slug-এ \`th\` suffix বসানো হয়েছিল। কিন্তু repository-তে \`11st_bcs\`, \`12nd_bcs\`, \`13rd_bcs\`, \`21st_bcs\` ইত্যাদি suffix আছে। তাই একই exam শনাক্ত করতে slug string নয়, exam number তুলনা করা হয়েছে।
2. শুধু answer letter তুলনা করা ভুল, কারণ PDF ও BCS JSON-এ একই প্রশ্নের option order আলাদা হতে পারে। এখন BCS-এর সঠিক option text-কে PDF-এর চারটি option text-এর সঙ্গে মিলিয়ে দেখা হচ্ছে।

সংশোধিত প্রাথমিক ফল:

| ফল | সংখ্যা |
|---|---:|
| Candidate match pair | ৮৩৫ |
| আলাদা PDF question matched | ৮৩০ |
| একই exam number-এ candidate pair | ৮০১ |
| ভিন্ন exam number-এ candidate pair | ৩৪ |
| Candidate match নেই | ১৯১ |
| Selected option text consistent | ৬৯২ |
| Answer text conflict candidate | ৯ |
| Option text OCR/encoding review | ১২৯ |
| Matched pair-এ PDF answer অনুপস্থিত | ৪ |

এখানে ৯টি conflict-ও এখনো candidate; high-resolution OCR ও manual review-এর আগে final conflict বলা যাবে না। Candidate question নম্বর: ২, ৭৮, ২৩৫, ৫০৬, ৬৫০, ৭৪৫, ৮৫৮, ৯০৪, ৯৫১। প্রশ্ন ২৩৫ PDF-এ নিজেই problematic; ৯৫১, ৯০৪ ও ৭৪৫-এ OCR/option-text review বিশেষভাবে দরকার। আগের letter-only ১৮ conflict সংখ্যাটি ব্যবহার করা যাবে না।

### ১৩.৭ BCS DB-তে repeated question — যাচাইকৃত উদাহরণ

একাধিক BCS JSON-এ একই question ও options পুনরাবৃত্তির ৬টি group সরাসরি প্রশ্ন, option ও answer মিলিয়ে যাচাই করা হয়েছে:

| BCS reference | পুনরাবৃত্তি |
|---|---|
| \`10th_bcs_q007\` ↔ \`12nd_bcs_q001\` | একই প্রশ্ন, option ও answer |
| \`13rd_bcs_q029\` ↔ \`29th_bcs_q012\` | একই প্রশ্ন, option ও answer |
| \`24th_bcs_q009\` ↔ \`26th_bcs_q034\` | একই প্রশ্ন, option ও answer |
| \`30th_bcs_q008\` ↔ \`48th_bcs_q062\` | একই প্রশ্ন, option ও answer |
| \`39th_bcs_q075\` ↔ \`45th_bcs_q044\` | একই প্রশ্ন; option order আলাদা, correct answer text একই |
| \`17th_bcs_q019\` ↔ \`24th_bcs_q018\` | একই প্রশ্ন, option ও answer |

PDF-এর প্রশ্ন ৮৭৪ ও ৮৭৫ শেষের group-এর একই প্রশ্ন; একটিমাত্র question record রেখে দুই exam appearance সংরক্ষণ করা উচিত। অন্য পাঁচটি group-ও একাধিক exam appearance হিসেবে link করতে হবে, নতুন MCQ হিসেবে duplicate করা যাবে না।

**নীতি:** answer letter নয়, নির্বাচিত answer option-এর text তুলনা করতে হবে। option order আলাদা হলে answer text একই থাকলে সেটি conflict নয়। একই প্রশ্নের BCS reference একাধিক হলে একটি canonical question record এবং সব exam reference রাখতে হবে।


### ১৩.৮ PDF serial বনাম BCS question number — গুরুত্বপূর্ণ সংশোধন

আগের ১৩.১-এ “প্রশ্ন নম্বর ১–১,০২১ unique” বলা হয়েছিল; এটি নির্ভুল বর্ণনা নয়। PDF-এর selectable text/custom font mapping এবং OCR কিছু printed digit ভুল পড়ছে। যেমন page ৪৪৩-এর দৃশ্যমান serial ৯০৩/৯০৪ হলেও native text extraction সেটিকে ৯০৪/৯০৫ হিসেবে তুলেছিল; OCR-ও কিছু ক্ষেত্রে ১০৩/১০৪ পড়েছে। তাই extracted digit-কে নির্ভরযোগ্য ID ধরা যাবে না।

এখন থেকে তিনটি পরিচয় আলাদা থাকবে:

- \`pdf_sequence\`: PDF-এর ১,০২১টি question block-এর দৃশ্যমান reading order অনুযায়ী ১–১,০২১ serial। এটি আমাদের তৈরি source-position ID; PDF-এর embedded unique ID নয়।
- \`exam_slug\`: প্রশ্নের পাশে থাকা BCS exam badge, যেমন \`36th_bcs\`।
- \`bcs_question_ref\`: BCS JSON-এর প্রকৃত \`question_number\` ব্যবহার করে তৈরি reference, যেমন \`36th_bcs_q103\`।

Topic range-গুলো \`pdf_sequence\`-এর ওপর ভিত্তি করে; এগুলো BCS JSON-এর \`question_number\` নয়। \`bn_pdf_q0001\`-এর মতো PDF source ID-ও sequence থেকে তৈরি হবে। Native text-এর আগের \`question_number\` field-কে unique বা authoritative ID হিসেবে ব্যবহার করা যাবে না।

**যা এখনো ঠিক আছে:** ৪৪টি topic heading-এর count যোগফল ১,০২১; প্রতিটি heading segment-এ question block count-ও তার printed count-এর সঙ্গে মিলে। ফলে ৮ chapter/৪৪ topic-এর sequence range ঠিক আছে। তবে mapping JSON-এর field name-এ \`question_range\` বদলে \`pdf_sequence_range\` করতে হবে।


### ১৩.৯ PDF serial যাচাইয়ের পুনঃসংশোধন

১৩.৮-এর সতর্কতাটি আবার visual verification দিয়ে পরীক্ষা করা হয়েছে। Native selectable text-এর ১,০২১টি question block-এর serial আসলে ১–১,০২১ পর্যন্ত unique ও ধারাবাহিক; কোনো serial missing বা duplicate নেই। Page ৪৪৩-এর image-এ ৯০৩ ও ৯০৪ দেখা যায় এবং native extraction-ও ৯০৩/৯০৪ দিয়েছে। OCR ওই leading digit বাদ দিয়ে ১০৩/১০৪ পড়েছিল। Page ২৬৭-এ image/native text ৫০৬ দেখায়, OCR ৩০৬ পড়েছিল।

অতএব:
- Native PDF text থেকে পাওয়া \`question_number\` এই PDF-এর global serial; এটিকে \`pdf_sequence\` হিসেবে ব্যবহার করা যাবে।
- OCR output-এর digit-কে একা authoritative ধরা যাবে না; native text ও page visual মিলিয়ে নিতে হবে।
- \`pdf_sequence\` এবং BCS JSON-এর per-exam \`question_number\` আলাদা field থাকবে।
- ১৩.৮-এর “native text ৯০৪/৯০৫ পড়েছিল” উদাহরণটি ভুল ছিল; সেটি বাতিল। ১৩.৮-এর বাকি নীতি—PDF serial ও BCS question number আলাদা রাখা—বহাল।
