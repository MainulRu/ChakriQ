import {readFile,writeFile,mkdir,rm} from 'node:fs/promises';
import {resolve} from 'node:path';

const snapshotPath=resolve('data/bcs_db/dataset/universal_admin_questions.json');
const outputDir=resolve('data/bcs_db/dataset/admin-shards');
const manifestPath=resolve(outputDir,'manifest.json');
const shardSize=200; // Keep each GitHub Admin page bounded to a small JSON file; GitHub remains the only source of truth.

const snapshot=JSON.parse(await readFile(snapshotPath,'utf8'));
if(snapshot?.schemaVersion!==1||!Array.isArray(snapshot.questions)) {
  throw new Error('Invalid Universal Admin master snapshot; refusing to build shards');
}
const seen=new Set();
const records=snapshot.questions
  .filter(record=>record&&typeof record==='object'&&!record.deleted&&['draft','review'].includes(String(record.status)))
  .map(record=>{
    const id=String(record.id||'');
    if(!/^q_[a-f0-9]{64}$/.test(id)||seen.has(id)) throw new Error('Invalid or duplicate question ID: '+id);
    if(!record.payload||typeof record.payload!=='object'||Array.isArray(record.payload)) throw new Error('Missing payload for '+id);
    seen.add(id);
    return {
      id,
      payload:record.payload,
      status:String(record.status),
      createdAt:String(record.updatedAt||''),
      updatedAt:String(record.updatedAt||''),
      version:Number(record.version||1),
      source:'GitHub Master Dataset'
    };
  })
  .sort((a,b)=>a.id.localeCompare(b.id));

await rm(outputDir,{recursive:true,force:true});
await mkdir(outputDir,{recursive:true});
const shards=[];
for(let offset=0,index=0;offset<records.length;offset+=shardSize,index++){
  const page=records.slice(offset,offset+shardSize);
  const filename='drafts-'+String(index+1).padStart(4,'0')+'.json';
  await writeFile(resolve(outputDir,filename),JSON.stringify({
    schemaVersion:1,
    snapshotUpdatedAt:String(snapshot.updatedAt||''),
    records:page
  })+'\n');
  shards.push({
    file:filename,
    firstId:page[0].id,
    lastId:page[page.length-1].id,
    count:page.length
  });
}
const manifest={
  schemaVersion:1,
  snapshotUpdatedAt:String(snapshot.updatedAt||''),
  totalDrafts:records.length,
  shardSize,
  shards
};
await writeFile(manifestPath,JSON.stringify(manifest,null,2)+'\n');
console.log(JSON.stringify({
  status:'built',
  source:'GitHub master snapshot',
  totalDrafts:records.length,
  shardCount:shards.length,
  shardSize,
  manifest:manifestPath
}));
