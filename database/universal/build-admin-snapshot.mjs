import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {adapt,identity,importRecord} from './import.mjs';
import {mapBcsDataset} from './mapping.mjs';

const sourceFile='data/bcs_db/dataset/bcs_preliminary_question_bank.json';
const batchId='bcs-dataset-5350-cba62cd88d130cb6f5e6a4a2c8f3a2645f8ca9c1';
const output=resolve('data/bcs_db/dataset/universal_admin_questions.json');
const reviewOutput=resolve('data/bcs_db/dataset/universal_admin_review_queue.json');
async function ensureDedicatedReviewSnapshot(){
 try{
  const current=JSON.parse(await readFile(reviewOutput,'utf8'));
  if(current.schemaVersion!==1||!Array.isArray(current.reviewQueue))throw new Error('Dedicated Review Queue snapshot is invalid; refusing to replace it');
  console.log(JSON.stringify({status:'dedicated-review-snapshot-preserved',file:reviewOutput,reviews:current.reviewQueue.length}));
 }catch(error){
  if(error?.code!=='ENOENT')throw error;
  const master=JSON.parse(await readFile(output,'utf8'));
  const dedicated={schemaVersion:1,updatedAt:String(master.updatedAt||now),reviewQueue:Array.isArray(master.reviewQueue)?master.reviewQueue:[]};
  await writeFile(reviewOutput,JSON.stringify(dedicated,null,2)+'\\n');
  console.log(JSON.stringify({status:'dedicated-review-snapshot-created',file:reviewOutput,reviews:dedicated.reviewQueue.length}));
 }
}
const doc=JSON.parse(await readFile(resolve(sourceFile),'utf8'));
const mapped=mapBcsDataset(doc,sourceFile);
const index=new Map(),results=[];
const stats={total:0,create:0,merge:0,review:0,reasons:{}};
for(const {row,source} of mapped){
 const q=adapt(row,source),h=identity(q),result=importRecord(h?index.get(h):null,q);
 stats.total++;stats[result.action]++;
 for(const reason of result.reasons)stats.reasons[reason]=(stats.reasons[reason]??0)+1;
 results.push({source:q.sourceRefs[0],action:result.action,reasons:result.reasons,record:result.record});
 if(h&&result.action!=='review')index.set(h,result.record);
}
if(stats.total!==5350||stats.create!==5314||stats.merge!==24||stats.review!==12||index.size!==5314)
 throw new Error('Canonical dataset reconciliation failed: '+JSON.stringify({stats,unique:index.size}));
const now=new Date().toISOString();
const questions=[...index.values()].map(record=>({id:record.id,status:'draft',version:1,updatedAt:now,updatedBy:'github-dataset-import',deleted:false,payload:record}));
const reviewQueue=results.filter(item=>item.action==='review').map(item=>{
 const source=item.source??item.record.sourceRefs?.[0]??{};
 const reasons=item.reasons??[];
 const reviewId='r_'+createHash('sha256').update(batchId+'|'+JSON.stringify(source??null)+'|'+JSON.stringify(reasons??null)).digest('hex');
 return {id:reviewId,batchId,questionId:item.record.id??null,source,payload:item.record,reasons,status:'open',createdAt:now,updatedAt:now,version:1};
});
if(reviewQueue.length!==12||reviewQueue.some(item=>!item.reasons.includes('answer_missing')))
 throw new Error('Review queue must contain exactly 12 unanswered source items');
const snapshot={schemaVersion:1,updatedAt:now,backfillComplete:true,reviewQueueBackfillComplete:true,source:{file:sourceFile,gitBlobSha:'cba62cd88d130cb6f5e6a4a2c8f3a2645f8ca9c1',exams:41,subjects:10,totalRows:5350,created:5314,merged:24,review:12},questions,reviewQueue};
try{
 const existingText=await readFile(output,'utf8');
 const existing=JSON.parse(existingText.endsWith('\\n')?existingText.slice(0,-2):existingText);
 const existingQuestionIds=(existing.questions??[]).map(item=>item.id).sort();
 const expectedQuestionIds=questions.map(item=>item.id).sort();
 const existingReviewIds=(existing.reviewQueue??[]).map(item=>item.id).sort();
 const expectedReviewIds=reviewQueue.map(item=>item.id).sort();
 if(existingQuestionIds.length!==5314||existingReviewIds.length!==12||
   JSON.stringify(existingQuestionIds)!==JSON.stringify(expectedQuestionIds)||
   JSON.stringify(existingReviewIds)!==JSON.stringify(expectedReviewIds))
  throw new Error('Existing GitHub snapshot does not match canonical source; refusing to overwrite admin data');
 let migrated=false;
 if(!existing.source){existing.source={file:sourceFile,gitBlobSha:'cba62cd88d130cb6f5e6a4a2c8f3a2645f8ca9c1',exams:41,subjects:10,totalRows:5350,created:5314,merged:24,review:12};migrated=true}
 existing.backfillComplete=true;existing.reviewQueueBackfillComplete=true;
 existing.reviewQueue=(existing.reviewQueue??[]).map(item=>{
  const next={...item};
  if(next.batchId===undefined&&next.batch_id!==undefined){next.batchId=next.batch_id;migrated=true}
  if(next.questionId===undefined&&next.question_id!==undefined){next.questionId=next.question_id;migrated=true}
  if(next.createdAt===undefined&&next.created_at!==undefined){next.createdAt=next.created_at;migrated=true}
  if(next.updatedAt===undefined&&next.updated_at!==undefined){next.updatedAt=next.updated_at;migrated=true}
  delete next.batch_id;delete next.question_id;delete next.created_at;delete next.updated_at;
  return next;
 });
 if(migrated){existing.updatedAt=now;await writeFile(output,JSON.stringify(existing,null,2)+'\n')}
 console.log(JSON.stringify({status:migrated?'review-schema-normalized':'already-seeded-preserved',file:output,questions:existingQuestionIds.length,reviews:existingReviewIds.length,updatedAt:existing.updatedAt}));
 process.exit(0);
}catch(error){
 if(error?.code!=='ENOENT')throw error;
}
await mkdir(resolve('data/bcs_db/dataset'),{recursive:true});
await writeFile(output,JSON.stringify(snapshot,null,2)+'\n');
console.log(JSON.stringify({status:'created',file:output,sourceRows:5350,questions:questions.length,reviews:reviewQueue.length,stats,bytes:(await readFile(output)).length}));

await ensureDedicatedReviewSnapshot();
