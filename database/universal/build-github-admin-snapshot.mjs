import {readFile,writeFile,access} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {adapt,identity,importRecord} from './import.mjs';
import {mapBcsDataset} from './mapping.mjs';

const root=resolve('.');
const sourcePath='data/bcs_db/dataset/bcs_preliminary_question_bank.json';
const outputPath=resolve(root,'data/bcs_db/dataset/universal_admin_questions.json');
try{await access(outputPath);throw new Error('Admin snapshot already exists; refusing to overwrite it.');}catch(error){if(error.message.includes('refusing to overwrite'))throw error;}
const sourceBytes=await readFile(resolve(root,sourcePath));
const sourceSha=createHash('sha1').update('blob '+sourceBytes.length+'\0').update(sourceBytes).digest('hex');
if(sourceSha!=='cba62cd88d130cb6f5e6a4a2c8f3a2645f8ca9c1')throw new Error('Canonical BCS source blob changed; refusing to build snapshot.');
const doc=JSON.parse(sourceBytes.toString('utf8'));
const mapped=mapBcsDataset(doc,sourcePath);
const index=new Map(),reviews=[];
const stats={create:0,merge:0,review:0};
for(const {row,source} of mapped){
 const incoming=adapt(row,source),h=identity(incoming),existing=h?index.get(h):null;
 let result=importRecord(existing,incoming);
 // Match the approved production batch rule: unanswered rows remain in Review
 // unless a duplicate already has a verified answer to preserve.
 if((!incoming.answer||!['A','B','C','D'].includes(incoming.answer))&&(!existing||!existing.answer)){
  result={action:'review',reasons:[...new Set([...(result.reasons||[]),'answer_missing'])],record:{...result.record,status:'review'}};
 }
 stats[result.action]++;
 if(result.action==='review')reviews.push({source:incoming.sourceRefs[0],reasons:result.reasons,candidate:result.record});
 if(h&&result.action!=='review')index.set(h,result.record);
}
if(mapped.length!==5350||doc.exams.length!==41||doc.taxonomy.length!==10||
 stats.create!==5314||stats.merge!==24||stats.review!==12||index.size!==5314||
 reviews.some(item=>!item.reasons.includes('answer_missing')))
 throw new Error('Canonical import parity check failed: '+JSON.stringify({rows:mapped.length,exams:doc.exams.length,subjects:doc.taxonomy.length,stats,unique:index.size}));
const now=new Date().toISOString(),batchId='bcs-dataset-5350-cba62cd88d130cb6f5e6a4a2c8f3a2645f8ca9c1';
const questions=[...index.values()].map(record=>({id:record.id,status:'draft',version:1,updatedAt:now,updatedBy:'github-canonical-dataset-import',deleted:false,payload:record})).sort((a,b)=>a.id.localeCompare(b.id));
const reviewQueue=await Promise.all(reviews.map(async item=>{
 const id='r_'+createHash('sha256').update(batchId+'|'+JSON.stringify(item.source)+'|'+JSON.stringify(item.reasons)).digest('hex');
 return {id,batchId,questionId:item.candidate.id??null,source:item.source,payload:item.candidate,reasons:item.reasons,status:'open',createdAt:now,updatedAt:now,version:1};
}));
const snapshot={schemaVersion:1,updatedAt:now,backfillComplete:true,reviewQueueBackfillComplete:true,source:{file:sourcePath,gitBlobSha:sourceSha,exams:41,subjects:10,totalRows:5350,created:5314,merged:24,review:12},questions,reviewQueue};
await writeFile(outputPath,JSON.stringify(snapshot,null,2)+'\n');
console.log(JSON.stringify({outputPath,sourceSha,questions:questions.length,reviewQueue:reviewQueue.length,stats,bytes:(await readFile(outputPath)).length},null,2));
