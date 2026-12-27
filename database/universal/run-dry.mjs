import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {adapt,identity,importRecord} from './import.mjs';
import {mapBcsDataset} from './mapping.mjs';

const root=resolve(process.argv[2]??'.');
const out=resolve(process.argv[3]??'database/universal/output');
const sourceFile='data/bcs_db/dataset/bcs_preliminary_question_bank.json';
const doc=JSON.parse(await readFile(resolve(root,sourceFile),'utf8'));
const mapped=mapBcsDataset(doc,sourceFile);
const index=new Map(),results=[],stats={files:1,exams:doc.exams.length,total:0,create:0,merge:0,review:0,reasons:{}};
for(const {row,source} of mapped){
 const q=adapt(row,source),h=identity(q),r=importRecord(h?index.get(h):null,q);
 stats.total++;
 stats[r.action]++;
 for(const reason of r.reasons)stats.reasons[reason]=(stats.reasons[reason]??0)+1;
 results.push({source:q.sourceRefs[0],action:r.action,reasons:r.reasons,record:r.record});
 if(h&&r.action!=='review')index.set(h,r.record);
}
// Fail closed if accounting or source provenance is incomplete.
if(stats.total!==stats.create+stats.merge+stats.review) throw new Error('Dry-run action totals do not reconcile');
if(results.some(item=>!item.source?.file||!item.source?.sourceId)) throw new Error('Dry-run result missing source provenance');
const reviewByReason={};
for(const item of results.filter(item=>item.action==='review')){
 for(const reason of item.reasons){
  (reviewByReason[reason]??=[]).push({sourceId:item.source.sourceId,examSlug:item.source.examSlug??null,file:item.source.file,question:item.record.question});
 }
}
await mkdir(out,{recursive:true});
const summary={scope:'bcs-only',sourceDirectory:'data/bcs_db/dataset',sourceFiles:[sourceFile],examCount:doc.exams.length,examSlugs:doc.exams.map(exam=>exam.slug),subjectCount:doc.taxonomy.length,total:stats.total,unique:index.size,stats};
summary.reviewByReason=Object.fromEntries(Object.entries(reviewByReason).map(([reason,items])=>[reason,items.length]));
await writeFile(resolve(out,'summary.json'),JSON.stringify(summary,null,2));
await writeFile(resolve(out,'review-by-reason.json'),JSON.stringify(reviewByReason,null,2));
await writeFile(resolve(out,'records.json'),JSON.stringify([...index.values()],null,2));
await writeFile(resolve(out,'report.json'),JSON.stringify(results,null,2));
const reviewCandidates=results.filter(item=>item.action==='review').map(item=>({source:item.source,reasons:item.reasons,candidate:item.record}));
await writeFile(resolve(out,'review-candidates.json'),JSON.stringify(reviewCandidates,null,2));
console.log(JSON.stringify(summary,null,2));
