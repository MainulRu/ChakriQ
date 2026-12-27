# Think — ChakriQ Full Audit নির্দেশনা

ChakriQ-এর (https://github.com/MainulRu/ChakriQ) সম্পূর্ণ Full Audit শুরু করো।

## কাজের নিয়ম
1. প্রথমে পুরো repository-এর code, folder structure, configuration, workflows, API, database rules, student app, admin app এবং Android WebView integration পরীক্ষা করো।
2. বর্তমান UI, design, layout, feature flow এবং existing code অকারণে পরিবর্তন করবে না।
3. নতুন design বা নতুন feature তৈরি করবে না। শুধু audit-এ পাওয়া সমস্যা, ঝুঁকি, bug, inconsistency এবং improvement opportunity চিহ্নিত করবে।
4. প্রতিটি finding-এর জন্য file path, সম্ভব হলে line number, সমস্যার ব্যাখ্যা, impact/severity এবং নিরাপদ সমাধানের প্রস্তাব দেবে।
5. আগের audit-এর findings পুনরায় যাচাই করবে; পুরোনো তথ্যকে যাচাই ছাড়া সত্য ধরে নেবে না।
6. Static review-এর পাশাপাশি সম্ভব হলে tests, build, CI workflows এবং platform parity যাচাই করবে। যেসব পরীক্ষা চালানো সম্ভব নয়, স্পষ্টভাবে উল্লেখ করবে।
7. ব্যবহারকারীর অনুমতি ছাড়া কোনো source code, design, configuration বা deployment পরিবর্তন করবে না।
8. সম্পূর্ণ audit report বাংলায় লিখবে এবং repository-তে Markdown ফাইলে সংরক্ষণ করবে।

## শুরু করার আগে
বর্তমান branch ও commit শনাক্ত করো, repository structure পর্যালোচনা করো, তারপর ধাপে ধাপে audit চালাও। কোনো পরিবর্তন করার আগে অনুমতি নাও।
