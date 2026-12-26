import {readFile,readdir,writeFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {adapt,identity,importRecord} from './import.mjs';
import {mapBcs} from './mapping.mjs';

const root=resolve(process.argv[2]??'.');
const out=resolve(process.argv[3]??'database/universal/output');
const sourceDir=resolve(root,'data/bcs_db');
const files=(await readdir(sourceDir)).filter(name=>name.endsWith('.json')).sort();
if(files.length!==41)throw new Error(`BCS-only import requires exactly 41 JSON files; found ${files.length}`);

const index=new Map(),results=[],stats={files:files.length,total:0,create:0,merge:0,review:0,reasons:{}};
for(const name of files){
 const file='data/bcs_db/'+name;
 const doc=JSON.parse(await readFile(resolve(sourceDir,name),'utf8'));
 const mapped=mapBcs(doc,file);
 for(const {row,source} of mapped){
  const q=adapt(row,source),h=identity(q),r=importRecord(h?index.get(h):null,q);
  stats.total++;
  stats[r.action]++;
  for(const reason of r.reasons)stats.reasons[reason]=(stats.reasons[reason]??0)+1;
  results.push({source:q.sourceRefs[0],action:r.action,reasons:r.reasons,...(r.action==='review'?{record:r.record}:{})});
  if(h&&r.action!=='review')index.set(h,r.record);
 }
}
await mkdir(out,{recursive:true});
const summary={scope:'bcs-only',sourceDirectory:'data/bcs_db',sourceFiles:files,total:stats.total,unique:index.size,stats};
await writeFile(resolve(out,'summary.json'),JSON.stringify(summary,null,2));
await writeFile(resolve(out,'records.json'),JSON.stringify([...index.values()],null,2));
await writeFile(resolve(out,'report.json'),JSON.stringify(results,null,2));
const reviewCandidates=results.filter(item=>item.action==='review').map(item=>({source:item.source,reasons:item.reasons,candidate:item.record}));
await writeFile(resolve(out,'review-candidates.json'),JSON.stringify(reviewCandidates,null,2));
console.log(JSON.stringify(summary,null,2));
