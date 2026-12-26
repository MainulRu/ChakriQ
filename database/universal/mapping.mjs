const aliases={
 bn:['বাংলা','bangla','bengali','বাংলা ভাষা ও সাহিত্য'],
 en:['english','ইংরেজি','english language & literature','ইংরেজি ভাষা ও সাহিত্য'],
 gk:['সাধারণ জ্ঞান','general knowledge','bangladesh affairs','international affairs','বাংলাদেশ বিষয়াবলি','বাংলাদেশ বিষয়াবলি','আন্তর্জাতিক বিষয়াবলি','আন্তর্জাতিক বিষয়াবলি','ভূগোল','ভূগোল, পরিবেশ ও দুর্যোগ ব্যবস্থাপনা','geography, environment & disaster management','নৈতিকতা','নৈতিকতা, মূল্যবোধ ও সুশাসন','ethics, values & good governance'],
 math:['গণিত','mathematics','mathematical reasoning','গাণিতিক যুক্তি'],
 science:['বিজ্ঞান','general science','সাধারণ বিজ্ঞান'],
 ict:['কম্পিউটার','computer','ict','কম্পিউটার ও তথ্য প্রযুক্তি','কম্পিউটার ও তথ্যপ্রযুক্তি','computer & information technology'],
 mental:['মানসিক দক্ষতা','mental ability'],
 other:['অন্যান্য']
};
const norm=s=>String(s??'').normalize('NFKC').trim().toLowerCase().replace(/[\\u200b-\\u200d\\ufeff]/g,'').replace(/\\s+/g,' ').replace(/[–—]/g,'-');
export function homeSubject(label){
 const n=norm(label);
 return Object.entries(aliases).find(([,values])=>values.some(value=>norm(value)===n))?.[0]??null;
}
export function mapBcs(doc,file){
 const taxonomy=doc.taxonomy??[];
 return (doc.questions??[]).map(row=>{
  const tax=taxonomy.find(item=>String(item.id)===String(row.subject_id));
  const subjectBn=row.subject_bn??tax?.subject_bn??'';
  const subjectEn=row.subject_en??tax?.subject_en??'';
  return {
   row:{
    ...row,
    subjectId:homeSubject(subjectBn)||homeSubject(subjectEn),
    sourceMetadata:{
     sourceSubjectId:row.subject_id??null,
     sourceSubjectBn:subjectBn,
     sourceSubjectEn:subjectEn,
     sourceExamSlug:row.exam_slug??doc.exam?.slug??null,
     sourceExamTitle:doc.exam?.title??null,
     sourceExamDate:doc.exam?.date??null,
     sourceQuestionNumber:row.question_number??null
    },
    examHistory:[{examSlug:row.exam_slug??doc.exam?.slug??null,questionNumber:row.question_number??null,exam:doc.exam??null}]
   },
   source:{type:'bcs',file}
  };
 });
}
export function mapBangla(rows,file){
 return rows.map(row=>({
  row:{
   ...row,
   subjectId:homeSubject(row.subject),
   sourceMetadata:{
    sourceSubjectLabel:row.subject??'',
    sourceChapterLabel:row.chapter??'',
    sourceTopicLabel:row.topic??'',
    sourceExamRef:row.exam_ref??'',
    sourcePage:row.page??null,
    sourceQuestionNumber:row.id??null
   },
   examHistory:row.exam_ref?[{sourceLabel:row.exam_ref}]:[]
  },
  source:{type:'bangla_qbank',file}
 }));
}
