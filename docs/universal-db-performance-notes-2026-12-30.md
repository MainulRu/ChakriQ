# ChakriQ — Universal Database Performance Notes

তারিখ: ২০২৬-১২-৩০
স্ট্যাটাস: ভবিষ্যৎ উন্নয়ন নোট (বাস্তবায়িত নয়)

## ৬. GitHub Database ব্যবস্থার উন্নয়ন
- GitHub Universal Database-এর মূল Source of Truth থাকবে।
- GitHub বাদ না দিয়ে বর্তমান ব্যবস্থা উন্নত করতে হবে।
- Cache invalidation উন্নত করতে হবে।
- Read-after-write নিশ্চিত করতে হবে, যাতে Edit, Publish, Delete ও Restore-এর পর সর্বশেষ সঠিক তথ্য দেখা যায়।
- সংশ্লিষ্ট পেজগুলোর মধ্যে status consistency যাচাই করতে হবে।
- বিদ্যমান UI, layout, রং, font ও spacing অপরিবর্তিত থাকবে।

## ৭. Performance লক্ষ্যমাত্রা

| অপারেশন | লক্ষ্য |
|---|---|
| Edit | ১–৫ সেকেন্ড |
| Publish | ১–৫ সেকেন্ড |
| Delete | ১–৫ সেকেন্ড |
| Restore | ২–৫ সেকেন্ড |
| সংশ্লিষ্ট পেজে আপডেট | সর্বোচ্চ ৫ সেকেন্ড |

এই সময়গুলো প্রস্তাবিত লক্ষ্য; বর্তমান পরীক্ষিত বা নিশ্চিত গতি নয়। বাস্তবায়নের পর end-to-end পরীক্ষা করে যাচাই করতে হবে।
