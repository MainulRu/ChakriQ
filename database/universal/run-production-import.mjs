import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';

const outputDir=resolve(process.argv[2]??'database/universal/output');
const accountId=process.env.CLOUDFLARE_ACCOUNT_ID||'4e3e9fe56687ae49a72da1d92f83bfe7';
const databaseId='e3085ba2-56ad-41bc-a127-6e9c2162f606';
const token=process.env.CLOUDFLARE_API_TOKEN;
const batchId='bcs-dataset-5350-cba62cd88d130cb6f5e6a4a2c8f3a2645f8ca9c1';
const sourceFile='data/bcs_db/dataset/bcs_preliminary_question_bank.json';
const now=new Date().toISOString();
if(!token)throw new Error('CLOUDFLARE_API_TOKEN is required');

const [summary,report,records,reviews]=await Promise.all(
 ['summary.json','report.json','records.json','review-candidates.json'].map(name=>readFile(resolve(outputDir,name),'utf8').then(JSON.parse))
);
const stats=summary.stats;
if(summary.scope!=='bcs-only'||summary.sourceFiles?.length!==1||summary.sourceFiles[0]!==sourceFile||
 summary.examCount!==41||summary.subjectCount!==10||summary.total!==5350||
 stats.total!==5350||stats.create!==5314||stats.merge!==24||stats.review!==12||
 report.length!==5350||records.length!==5314||reviews.length!==12)
 throw new Error('Dry-run report does not match the approved 5,350-question / 41-exam / 10-subject dataset');
const actionCounts={create:0,merge:0,review:0};
for(const row of report){if(!Object.hasOwn(actionCounts,row.action))throw new Error('Unknown dry-run action');actionCounts[row.action]++;}
if(actionCounts.create!==5314||actionCounts.merge!==24||actionCounts.review!==12)throw new Error('Dry-run action counts changed');
const expected=new Map();
for(const q of records){
 if(!/^q_[a-f0-9]{64}$/.test(q.id)||!['A','B','C','D'].includes(q.answer)||
   !q.subjectId||!['A','B','C','D'].every(k=>String(q.options?.[k]??'').trim())||
   (!String(q.question??'').trim()&&!(Array.isArray(q.questionImages)&&q.questionImages.length)))
  throw new Error('Invalid accepted record: '+(q.id??'missing-id'));
 if(expected.has(q.id))throw new Error('Duplicate canonical record ID: '+q.id);
 if(q.status!=='draft')throw new Error('New BCS records must remain Draft');
 expected.set(q.id,q);
}
for(const item of reviews)if(!item.reasons?.includes('answer_missing'))throw new Error('Unexpected review reason in approved dry-run');

const canonical=value=>{
 if(Array.isArray(value))return value.map(canonical);
 if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(k=>[k,canonical(value[k])]));
 return value;
};
const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
const sha=value=>createHash('sha256').update(value).digest('hex');
const api=async(body)=>{
 let last;
 for(let attempt=0;attempt<4;attempt++){
  try{
   const response=await fetch('https://api.cloudflare.com/client/v4/accounts/'+accountId+'/d1/database/'+databaseId+'/query',{
    method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)
   });
   const data=await response.json();
   if(response.ok&&data.success)return data.result;
   last=new Error('Cloudflare D1 API failed: '+JSON.stringify(data.errors??data).slice(0,1500));
   if(response.status!==429&&response.status<500)throw last;
  }catch(error){last=error;if(!String(error).includes('fetch failed')&&attempt===3)throw error;}
  await new Promise(resolve=>setTimeout(resolve,500*(attempt+1)));
 }
 throw last??new Error('Cloudflare D1 API retry limit reached');
};
const query=async(sql,params=[])=>{
 const result=await api({sql,params:params.map(v=>String(v??''))});
 return result?.[0]?.results??[];
};
const batch=async(statements)=>{
 const result=await api({batch:statements});
 if(!Array.isArray(result)||result.some(item=>!item.success))throw new Error('A D1 batch statement failed');
};
const counts=(await query(`SELECT
 (SELECT COUNT(*) FROM universal_questions) AS questions,
 (SELECT COUNT(*) FROM universal_import_batches) AS batches,
 (SELECT COUNT(*) FROM universal_review_queue) AS reviews`))[0]??{};
const prior=await query('SELECT id,scope,source_files_json,total,created_count,merged_count,review_count,status FROM universal_import_batches WHERE id=?',[batchId]);
if(prior.length){
 const b=prior[0];
 if(b.scope!=='bcs-only'||Number(b.total)!==5350||Number(b.created_count)!==5314||Number(b.merged_count)!==24||Number(b.review_count)!==12||b.source_files_json!==JSON.stringify([sourceFile]))
  throw new Error('Existing batch metadata does not match this approved import');
 if(b.status==='completed'){
  if(Number(counts.questions)!==5314||Number(counts.reviews)!==12)throw new Error('Completed batch counts do not match expected totals');
  console.log(JSON.stringify({status:'already-imported',batchId,questions:5314,reviews:12}));
  process.exit(0);
 }
 if(b.status!=='failed')throw new Error('Existing import batch is in an unexpected state: '+b.status);
}else if(Number(counts.questions)!==0||Number(counts.batches)!==0||Number(counts.reviews)!==0){
 throw new Error('Universal tables contain records without the matching resumable BCS batch; refusing to mix imports');
}

const existingQuestions=[];
for(let offset=0;;offset+=200){
 const page=await query('SELECT id,identity_hash,payload_json FROM universal_questions ORDER BY id LIMIT 200 OFFSET ?',[offset]);
 existingQuestions.push(...page);
 if(page.length<200)break;
}
for(const row of existingQuestions){
 const expectedRecord=expected.get(row.id);
 if(!expectedRecord||row.identity_hash!==row.id.slice(2)||!same(JSON.parse(row.payload_json),expectedRecord))
  throw new Error('Existing partial-import question does not match this dataset: '+row.id);
}
const expectedReviews=new Map(reviews.map(item=>{
 const source=item.source??item.candidate?.sourceRefs?.[0]??{};
 const candidate=item.candidate??{};
 const reasons=item.reasons??[];
 const id='r_'+sha(batchId+'|'+JSON.stringify(source)+'|'+JSON.stringify(reasons));
 return [id,{source,candidate,reasons}];
}));
const existingReviews=[];
for(let offset=0;;offset+=200){
 const page=await query('SELECT id,batch_id,question_id,source_ref_json,payload_json,reasons_json FROM universal_review_queue ORDER BY id LIMIT 200 OFFSET ?',[offset]);
 existingReviews.push(...page);
 if(page.length<200)break;
}
for(const row of existingReviews){
 const item=expectedReviews.get(row.id);
 if(!item||row.batch_id!==batchId||row.question_id!==(item.candidate.id??null)||
  !same(JSON.parse(row.source_ref_json),item.source)||!same(JSON.parse(row.payload_json),item.candidate)||
  !same(JSON.parse(row.reasons_json),item.reasons))
  throw new Error('Existing partial-import review row does not match this dataset: '+row.id);
}
if(existingQuestions.length>5314||existingReviews.length>12)throw new Error('Partial import contains more rows than approved totals');

if(!prior.length){
 await batch([{
  sql:`INSERT INTO universal_import_batches
  (id,scope,source_files_json,total,created_count,merged_count,review_count,status,created_at)
  VALUES(?,?,?,?,?,?,?,?,?)`,
  params:[batchId,'bcs-only',JSON.stringify([sourceFile]),5350,5314,24,12,'failed',now]
 }]);
}

const statements=records.filter(q=>!existingQuestions.some(row=>row.id===q.id)).map(q=>({
 sql:`INSERT OR IGNORE INTO universal_questions
 (id,identity_hash,payload_json,status,created_at,updated_at)
 VALUES(?,?,?,?,?,?)`,
 params:[q.id,q.id.slice(2),JSON.stringify(q),'draft',now,now]
}));
for(let i=0;i<statements.length;i+=100){
 await batch(statements.slice(i,i+100));
 console.log('question batch '+(Math.floor(i/100)+1)+'/'+Math.ceil(statements.length/100));
}
const reviewStatements=[...expectedReviews].filter(([id])=>!existingReviews.some(row=>row.id===id)).map(([id,item])=>({
 sql:`INSERT OR IGNORE INTO universal_review_queue
 (id,batch_id,question_id,source_ref_json,payload_json,reasons_json,status,created_at,updated_at)
 VALUES(?,?,?,?,?,?, 'open',?,?)`,
 params:[id,batchId,item.candidate.id??null,JSON.stringify(item.source),JSON.stringify(item.candidate),JSON.stringify(item.reasons),now,now]
}));
if(reviewStatements.length)await batch(reviewStatements);
await batch([{sql:"UPDATE universal_import_batches SET status='completed' WHERE id=?",params:[batchId]}]);
const verified=(await query(`SELECT
 (SELECT COUNT(*) FROM universal_questions) AS questions,
 (SELECT COUNT(*) FROM universal_review_queue WHERE status='open') AS open_reviews,
 (SELECT COUNT(*) FROM universal_import_batches WHERE id=? AND status='completed') AS completed_batches`,[batchId]))[0]??{};
if(Number(verified.questions)!==5314||Number(verified.open_reviews)!==12||Number(verified.completed_batches)!==1)
 throw new Error('Post-import verification failed: '+JSON.stringify(verified));
console.log(JSON.stringify({status:'completed',batchId,sourceFile,examCount:41,subjectCount:10,total:5350,created:5314,merged:24,review:12,resumedQuestions:existingQuestions.length,resumedReviews:existingReviews.length,verified},null,2));
