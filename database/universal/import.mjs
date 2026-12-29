import {createHash} from 'node:crypto';
const keys=['A','B','C','D'];
const norm=s=>String(s??'').normalize('NFKC').trim().replace(/\s+/g,' ').toLowerCase();
const hash=s=>createHash('sha256').update(s).digest('hex');
const key=x=>({'ক':'A','খ':'B','গ':'C','ঘ':'D','a':'A','b':'B','c':'C','d':'D'}[norm(x)]??String(x??'').toUpperCase());
const arr=x=>Array.isArray(x)?x:[];
export function adapt(row,source){
 if(!source?.file||!source?.type) throw Error('source file and type required');
 const sourceId=row.id??row.number??row.question_number;
 if(sourceId==null) throw Error('source ID required');
 const options=Object.fromEntries(keys.map((k,i)=>[k,String(row['option_'+k.toLowerCase()]??row.options?.[k]??row.options?.[['ক','খ','গ','ঘ'][i]]??'').trim()]));
 const answer=key(row.answer??row.correct_option??row.correct_answer);
 const chapterId=row.chapterId??arr(row.chapterIds)[0]??null;
 const questionImages=arr(row.questionImages??row.question_image_paths), explanationImages=arr(row.explanationImages??row.solve_note_image_paths);
 const sources=arr(row.sources).length?arr(row.sources):[{type:source.type,file:source.file,questionNumber:sourceId}];
 return {question:String(row.question??'').trim(),options,answer,subjectId:row.subjectId??null,subjectEn:row.subjectEn??row.subject_en??row.sourceMetadata?.sourceSubjectEn??'',subjectBn:row.subjectBn??row.subject_bn??row.subject??row.sourceMetadata?.sourceSubjectBn??row.sourceMetadata?.sourceSubjectLabel??'',chapterId,chapterNo:row.chapterNo??row.chapter_no??null,chapterName:row.chapterName??row.chapter??'',topicNo:String(row.topicNo??row.topic_no??''),topicName:row.topicName??row.topic_name??'',topic:row.topic??row.sourceMetadata?.sourceTopicLabel??'',sources,hasQuestionImage:questionImages.length>0,hasExplanationImage:explanationImages.length>0,hasImage:questionImages.length+explanationImages.length>0,chapterIds:arr(row.chapterIds),topicIds:arr(row.topicIds),explanation:String(row.explanation??row.solve_note??''),questionImages:arr(row.questionImages??row.question_image_paths),explanationImages:arr(row.explanationImages??row.solve_note_image_paths),examHistory:arr(row.examHistory),sourceMetadata:row.sourceMetadata??{},sourceRefs:[{...source,sourceId:String(sourceId),page:row.page??null,examSlug:row.exam_slug??null,sourceMetadata:row.sourceMetadata??{}}],status:'draft'};
}
export function identity(q){
 const question=norm(q.question);
 const images=arr(q.questionImages).map(norm).filter(Boolean).sort();
 if((!question&&!images.length)||keys.some(k=>!norm(q.options[k]))) return null;
 const sorted=keys.map(k=>norm(q.options[k])).sort();
 // Repeated option text can be legitimate source data; it is not an identity failure.
 // Image-only questions use their exam-scoped source image paths as identity material.
 return hash(JSON.stringify([question||{imageOnly:images},sorted]));
}
export function correctText(q){return norm(q.options[q.answer]);}
export function globalId(q){const h=identity(q);if(!h)throw Error('invalid question');return 'q_'+h;}
const union=(a,b)=>[...new Set([...arr(a),...arr(b)])];
const mergeRefs=(a,b)=>{const m=new Map();for(const v of [...arr(a),...arr(b)])m.set(JSON.stringify(v),v);return [...m.values()];};
const examHistoryKey=value=>{
 const examSlug=norm(value?.examSlug??value?.exam?.slug);
 const examName=norm(value?.examName??value?.exam?.title??value?.exam?.name);
 const examDate=norm(value?.examDate??value?.exam?.date);
 const questionNumber=String(value?.questionNumber??'').trim();
 const institution=norm(value?.institutionId??value?.institutionName);
 const sourceLabel=norm(value?.sourceLabel);
 // A missing optional date/name on re-import must not create a second
 // occurrence when the exam and question number already identify it.
 if(examSlug&&questionNumber)return [institution,examSlug,questionNumber].join('|');
 if(examSlug||examName||sourceLabel)return [institution,examSlug,examName,examDate,questionNumber,sourceLabel].join('|');
 return JSON.stringify(value);
};
const mergeExamHistory=(a,b)=>{
 const map=new Map();
 for(const item of [...arr(a),...arr(b)]){
  const key=examHistoryKey(item),previous=map.get(key);
  map.set(key,previous?{...item,...previous,exam:{...(item?.exam??{}),...(previous?.exam??{})}}:item);
 }
 return [...map.values()];
};
export function importRecord(existing,incoming){
 const reasons=[];
 if(!incoming.subjectId)reasons.push('subject_missing');
 if(!identity(incoming))return {action:'review',reasons:[...reasons,'invalid_content'],record:incoming};
 if(!existing&&!['A','B','C','D'].includes(String(incoming.answer||'')))return {action:'review',reasons:[...reasons,'answer_missing'],record:incoming};
 if(!existing)return {action:reasons.length?'review':'create',reasons,record:{...incoming,id:globalId(incoming),status:reasons.length?'review':'draft'}};
 if(identity(existing)!==identity(incoming))return {action:'review',reasons:['not_exact_match'],record:incoming};
 if(existing.answer&&incoming.answer&&correctText(existing)!==correctText(incoming))return {action:'review',reasons:['answer_conflict'],record:incoming};
 if(existing.subjectId&&incoming.subjectId&&existing.subjectId!==incoming.subjectId)return {action:'review',reasons:['subject_conflict'],record:incoming};
 const fill=(a,b)=>a==null||a===''?b:a;
 const questionImages=union(existing.questionImages,incoming.questionImages),explanationImages=union(existing.explanationImages,incoming.explanationImages);
 const record={...existing,answer:existing.answer||incoming.answer,subjectId:existing.subjectId??incoming.subjectId,subjectEn:fill(existing.subjectEn,incoming.subjectEn),subjectBn:fill(existing.subjectBn,incoming.subjectBn),chapterId:fill(existing.chapterId,incoming.chapterId),chapterNo:fill(existing.chapterNo,incoming.chapterNo),chapterName:fill(existing.chapterName,incoming.chapterName),topicNo:fill(existing.topicNo,incoming.topicNo),topicName:fill(existing.topicName,incoming.topicName),topic:fill(existing.topic,incoming.topic),explanation:fill(existing.explanation,incoming.explanation),questionImages,explanationImages,hasQuestionImage:questionImages.length>0,hasExplanationImage:explanationImages.length>0,hasImage:questionImages.length+explanationImages.length>0,chapterIds:union(existing.chapterIds,incoming.chapterIds),topicIds:union(existing.topicIds,incoming.topicIds),sources:mergeRefs(existing.sources,incoming.sources),examHistory:mergeExamHistory(existing.examHistory,incoming.examHistory),sourceRefs:mergeRefs(existing.sourceRefs,incoming.sourceRefs)};
 return {action:'merge',reasons:[],record};
}
export function dryRun(rows,source,existing=[]){
 const index=new Map(existing.map(q=>[identity(q),q]));const results=[];
 for(const row of rows){const q=adapt(row,source), h=identity(q), r=importRecord(h?index.get(h):null,q);results.push(r);if(h&&r.action!=='review')index.set(h,r.record);}
 return {total:rows.length,created:results.filter(r=>r.action==='create').length,merged:results.filter(r=>r.action==='merge').length,review:results.filter(r=>r.action==='review').length,results};
}
