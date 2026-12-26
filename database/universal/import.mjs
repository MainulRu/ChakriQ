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
 return {question:String(row.question??'').trim(),options,answer,subjectId:row.subjectId??null,chapterIds:arr(row.chapterIds),topicIds:arr(row.topicIds),explanation:String(row.explanation??row.solve_note??''),questionImages:arr(row.questionImages??row.question_image_paths),explanationImages:arr(row.explanationImages??row.solve_note_image_paths),examHistory:arr(row.examHistory),sourceMetadata:row.sourceMetadata??{},sourceRefs:[{...source,sourceId:String(sourceId),page:row.page??null,examSlug:row.exam_slug??null,sourceMetadata:row.sourceMetadata??{}}],status:'draft'};
}
export function identity(q){
 if(!norm(q.question)||keys.some(k=>!norm(q.options[k]))||!keys.includes(q.answer)) return null;
 const sorted=keys.map(k=>norm(q.options[k])).sort();
 if(new Set(sorted).size!==4) return null;
 return hash(JSON.stringify([norm(q.question),sorted]));
}
export function correctText(q){return norm(q.options[q.answer]);}
export function globalId(q){const h=identity(q);if(!h)throw Error('invalid question');return 'q_'+h;}
const union=(a,b)=>[...new Set([...arr(a),...arr(b)])];
const mergeRefs=(a,b)=>{const m=new Map();for(const v of [...arr(a),...arr(b)])m.set(JSON.stringify(v),v);return [...m.values()];};
export function importRecord(existing,incoming){
 const reasons=[];
 if(!incoming.subjectId)reasons.push('subject_missing');
 if(!identity(incoming))return {action:'review',reasons:[...reasons,'invalid_content'],record:incoming};
 if(!existing)return {action:reasons.length?'review':'create',reasons,record:{...incoming,id:globalId(incoming),status:reasons.length?'review':'draft'}};
 if(identity(existing)!==identity(incoming))return {action:'review',reasons:['not_exact_match'],record:incoming};
 if(correctText(existing)!==correctText(incoming))return {action:'review',reasons:['answer_conflict'],record:incoming};
 if(existing.subjectId&&incoming.subjectId&&existing.subjectId!==incoming.subjectId)return {action:'review',reasons:['subject_conflict'],record:incoming};
 const record={...existing,subjectId:existing.subjectId??incoming.subjectId,chapterIds:union(existing.chapterIds,incoming.chapterIds),topicIds:union(existing.topicIds,incoming.topicIds),examHistory:mergeRefs(existing.examHistory,incoming.examHistory),sourceRefs:mergeRefs(existing.sourceRefs,incoming.sourceRefs)};
 return {action:'merge',reasons:[],record};
}
export function dryRun(rows,source,existing=[]){
 const index=new Map(existing.map(q=>[identity(q),q]));const results=[];
 for(const row of rows){const q=adapt(row,source), h=identity(q), r=importRecord(h?index.get(h):null,q);results.push(r);if(h&&r.action!=='review')index.set(h,r.record);}
 return {total:rows.length,created:results.filter(r=>r.action==='create').length,merged:results.filter(r=>r.action==='merge').length,review:results.filter(r=>r.action==='review').length,results};
}
