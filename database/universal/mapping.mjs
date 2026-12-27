const aliases={
 bn:['bangla language & literature','বাংলা','bangla','bengali','বাংলা ভাষা ও সাহিত্য'],
 en:['english','english language & literature','ইংরেজি','english language & literature','ইংরেজি ভাষা ও সাহিত্য'],
 gk:['geography, environment & disaster management','ethics, values & good governance','সাধারণ জ্ঞান','general knowledge','bangladesh affairs','international affairs','বাংলাদেশ বিষয়াবলি','বাংলাদেশ বিষয়াবলি','আন্তর্জাতিক বিষয়াবলি','আন্তর্জাতিক বিষয়াবলি','ভূগোল','ভূগোল, পরিবেশ ও দুর্যোগ ব্যবস্থাপনা','geography, environment & disaster management','নৈতিকতা','নৈতিকতা, মূল্যবোধ ও সুশাসন','ethics, values & good governance'],
 math:['গণিত','mathematics','mathematical reasoning','গাণিতিক যুক্তি'],
 science:['বিজ্ঞান','general science','সাধারণ বিজ্ঞান'],
 ict:['কম্পিউটার','computer','ict','কম্পিউটার ও তথ্য প্রযুক্তি','কম্পিউটার ও তথ্যপ্রযুক্তি','computer & information technology'],
 mental:['মানসিক দক্ষতা','mental ability'],
 other:['অন্যান্য']
};
const norm=s=>String(s??'').normalize('NFKC').trim().toLowerCase().replace(/[\u200b-\u200d\ufeff]/g,'').replace(/\s+/g,' ').replace(/[–—]/g,'-');
export function homeSubject(label){
 const n=norm(label);
 return Object.entries(aliases).find(([,values])=>values.some(value=>norm(value)===n))?.[0]??null;
}
function history(row,exam){
 if(!exam&&!row.exam_slug)return [];
 return [{institutionId:exam?.institutionId??exam?.institution_id??null,institutionName:exam?.institutionName??exam?.institution_name??null,examName:exam?.title??exam?.name??null,examSlug:row.exam_slug??exam?.slug??null,questionNumber:row.question_number??null,examDate:exam?.date??exam?.exam_date??null,year:exam?.year??(exam?.date?Number(String(exam.date).slice(0,4)):null),setCode:exam?.setCode??exam?.set_code??null,totalMarks:exam?.totalMarks??exam?.total_marks??null,exam:exam??null}];
}
export function mapDocx(rows,file){
 return rows.map(row=>({row:{...row,subjectId:homeSubject(row.subject),subjectBn:row.subject??'',chapterNo:row.chapter_no??null,chapterName:row.chapter??'',topicNo:String(row.topic_no??''),topicName:row.topic_name??'',topic:row.topic??'',examHistory:row.exam?[{sourceLabel:row.exam}]:[]},source:{type:'bangla_docx',file}}));
}
export function mapBanglaReview(rows,file){return mapBangla(rows,file).map(x=>({...x,source:{type:'bangla_review',file}}));}
function mapRow(row,exam,file,type='bcs'){
 const subjectBn=row.subject_bn??'';
 const subjectEn=row.subject_en??'';
 return {
  row:{
   ...row,
   subjectId:homeSubject(subjectBn)||homeSubject(subjectEn),
   sourceMetadata:{
    sourceSubjectId:row.subject_id??null,
    sourceSubjectBn:subjectBn,
    sourceSubjectEn:subjectEn,
    sourceExamSlug:row.exam_slug??exam?.slug??null,
    sourceExamTitle:exam?.title??null,
    sourceExamDate:exam?.date??null,
    sourceQuestionNumber:row.question_number??null
   },
   examHistory:history(row,exam)
  },
  source:{type,file}
 };
}
export function mapBcs(doc,file){
 const taxonomy=doc.taxonomy??[];
 return (doc.questions??[]).map(row=>{
  const tax=taxonomy.find(item=>String(item.id)===String(row.subject_id));
  const exam=doc.exam??null;
  return mapRow({...row,subject_bn:row.subject_bn??tax?.subject_bn,subject_en:row.subject_en??tax?.subject_en},exam,file);
 });
}
export function mapBcsDataset(doc,file='data/bcs_db/dataset/bcs_preliminary_question_bank.json'){
 if(!Array.isArray(doc.exams)||doc.exams.length!==41)throw new Error('Merged BCS dataset must contain exactly 41 exams');
 if(!Array.isArray(doc.taxonomy)||doc.taxonomy.length!==10)throw new Error('Merged BCS dataset must contain the 10 canonical subjects');
 if(!Array.isArray(doc.questions)||doc.questions.length!==5350)throw new Error('Merged BCS dataset must contain exactly 5,350 questions');
 const exams=new Map(doc.exams.map(exam=>[exam.slug,exam]));
 if(exams.size!==41)throw new Error('Merged BCS dataset has duplicate or missing exam slugs');
 const referenced=new Set();
 const mapped=doc.questions.map(row=>{
  const exam=exams.get(row.exam_slug);
  if(!exam)throw new Error('Question references an unknown BCS exam: '+row.exam_slug);
  referenced.add(row.exam_slug);
  const tax=doc.taxonomy.find(item=>String(item.id)===String(row.subject_id));
  if(!tax)throw new Error('Question references an unknown canonical subject: '+row.subject_id);
  return mapRow({...row,subject_bn:row.subject_bn??tax.subject_bn,subject_en:row.subject_en??tax.subject_en},exam,file,'bcs_dataset');
 });
 if(referenced.size!==41)throw new Error('All 41 BCS exams must be represented in the question dataset');
 return mapped;
}
export function mapBangla(rows,file){
 return rows.map(row=>({
  row:{
   ...row,
   subjectId:homeSubject(row.subject),subjectBn:row.subject??'',chapterName:row.chapter??'',topic:row.topic??'',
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
