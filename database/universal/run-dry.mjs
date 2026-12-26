import {readFile,readdir,writeFile,mkdir} from 'node:fs/promises';import {resolve,relative} from 'node:path';import {adapt,identity,importRecord} from './import.mjs';import {mapBcs,mapBangla} from './mapping.mjs';
const root=resolve(process.argv[2]??'.');const out=resolve(process.argv[3]??'database/universal/output');const index=new Map(), results=[],stats={};let total=0;
for(const [kind,files] of [['bcs',(await readdir(resolve(root,'data/bcs_db'))).filter(f=>f.endsWith('.json')).sort().map(f=>'data/bcs_db/'+f)],['bangla',['data/chapterSubjects/BCS_QBank_02_Bangla_Full.json']]]){
 const s=stats[kind]={files:files.length,total:0,create:0,merge:0,review:0,reasons:{}};
 for(const file of files){const doc=JSON.parse(await readFile(resolve(root,file),'utf8'));const mapped=kind==='bcs'?mapBcs(doc,file):mapBangla(doc,file);
 for(const {row,source} of mapped){const q=adapt(row,source),h=identity(q),r=importRecord(h?index.get(h):null,q);total++;s.total++;s[r.action]++;for(const reason of r.reasons)s.reasons[reason]=(s.reasons[reason]??0)+1;results.push({source:r.record.sourceRefs?.at(-1)??q.sourceRefs[0],action:r.action,reasons:r.reasons});if(h&&r.action!=='review')index.set(h,r.record);}
 }}
await mkdir(out,{recursive:true});await writeFile(resolve(out,'summary.json'),JSON.stringify({total,unique:index.size,stats},null,2));await writeFile(resolve(out,'records.json'),JSON.stringify([...index.values()],null,2));await writeFile(resolve(out,'report.json'),JSON.stringify(results,null,2));console.log(JSON.stringify({total,unique:index.size,stats},null,2));
