import test from 'node:test';
import assert from 'node:assert/strict';
import {persistBcsBatch,assertBcsProductionGate} from './d1-adapter.mjs';

function fakeDb(existing=null){
  const calls=[];
  return {calls,prepare(sql){return {sql,bind(...args){return {sql,args,first:async()=>existing}}}},async batch(items){calls.push(...items);return items.map(()=>({success:true}))}};
}
const files=Array.from({length:41},(_,i)=>`data/bcs_db/${i+10}-bcs.json`);
const summary={scope:'bcs-only',sourceFiles:files,stats:{total:3,create:1,merge:1,review:1}};
const approval={enabled:true,banglaCleanupComplete:true,confirmation:'IMPORT-41-BCS-ONLY',dryRunSummary:summary};
const canonicalId='q_'+'a'.repeat(64);

test('production gate fails closed without explicit cleanup and approval',()=>{
  assert.throws(()=>assertBcsProductionGate({sourceFiles:files,approval:{...approval,enabled:false}}),/disabled/);
  assert.throws(()=>assertBcsProductionGate({sourceFiles:files,approval:{...approval,banglaCleanupComplete:false}}),/Bangla cleanup/);
  assert.throws(()=>assertBcsProductionGate({sourceFiles:files,approval:{...approval,confirmation:''}}),/confirmation/);
  assert.throws(()=>assertBcsProductionGate({sourceFiles:files.slice(1),approval}),/exactly 41/);
  assert.throws(()=>assertBcsProductionGate({sourceFiles:files,approval:{...approval,dryRunSummary:{...summary,sourceFiles:files.slice(1)}}}),/manifest/);
});

test('rejects non-BCS or incomplete source scope before writes',async()=>{
  const db=fakeDb();
  await assert.rejects(()=>persistBcsBatch(db,{batchId:'b1',sourceFiles:files.slice(1),results:[],approval}),/exactly 41/);
  await assert.rejects(()=>persistBcsBatch(db,{batchId:'b1',sourceFiles:files.map((x,i)=>i?x:'data/chapterSubjects/a.json'),results:[],approval}),/exactly 41/);
  assert.equal(db.calls.length,0);
});

test('persists create, merge and review into isolated universal tables',async()=>{
  const original={id:canonicalId,question:'Original Q',options:{A:'a',B:'b',C:'c',D:'d'},answer:'A',explanation:'Original explanation',subjectId:'bn',chapterIds:['bn-1'],examHistory:[{exam:'old'}],sourceRefs:[{file:'old.json'}],status:'published'};
  const db=fakeDb({identity_hash:'a'.repeat(64),payload_json:JSON.stringify(original),status:'published'});
  const incoming={id:canonicalId,question:'Changed Q',options:{A:'a',B:'b',C:'c',D:'d'},answer:'A',explanation:'Changed explanation',subjectId:'bn',examHistory:[{exam:'new'}],sourceRefs:[{file:'new.json'}]};
  const result=await persistBcsBatch(db,{batchId:'b1',sourceFiles:files,approval,now:'2026-12-27T00:00:00.000Z',results:[
    {action:'create',record:{...incoming,id:'q_'+'b'.repeat(64)}},
    {action:'merge',record:incoming},
    {action:'review',record:{question:''},reasons:['invalid_content'],source:{type:'bcs',file:files[0]}}
  ]});
  assert.deepEqual(result,{batchId:'b1',scope:'bcs-only',total:3,create:1,merge:1,review:1});
  assert.equal(db.calls.length,4);
  assert.match(db.calls[0].sql,/universal_import_batches/);
  assert.match(db.calls[1].sql,/universal_questions/);
  const merged=JSON.parse(db.calls[2].args[2]);
  assert.equal(merged.question,'Original Q');
  assert.equal(merged.answer,'A');
  assert.equal(merged.explanation,'Original explanation');
  assert.deepEqual(merged.chapterIds,['bn-1']);
  assert.deepEqual(merged.examHistory,[{exam:'old'},{exam:'new'}]);
  assert.deepEqual(merged.sourceRefs,[{file:'old.json'},{file:'new.json'}]);
  assert.equal(db.calls[2].args[3],'published');
  assert.match(db.calls[3].sql,/universal_review_queue/);
  assert.ok(db.calls.every(x=>!/content_questions|dashboard_question_items/.test(x.sql)));
});

test('rejects result counts that differ from approved dry-run',async()=>{
  const db=fakeDb();
  await assert.rejects(()=>persistBcsBatch(db,{batchId:'b1',sourceFiles:files,approval,results:[{action:'create',record:{}}]}),/do not match/);
  assert.equal(db.calls.length,0);
});

test('persists image-only questions while still requiring an image for blank text',async()=>{
  const db=fakeDb();
  const imageApproval={...approval,dryRunSummary:{scope:'bcs-only',sourceFiles:files,stats:{total:1,create:1,merge:0,review:0}}};
  const imageRecord={id:canonicalId,question:'',questionImages:['images/10th_bcs/q6_img1.jpg'],options:{A:'a',B:'b',C:'c',D:'d'},answer:'A',subjectId:'bn',explanationImages:[]};
  const result=await persistBcsBatch(db,{batchId:'image-only',sourceFiles:files,approval:imageApproval,results:[{action:'create',record:imageRecord}]});
  assert.equal(result.create,1);
  const payload=JSON.parse(db.calls[1].args[2]);
  assert.equal(payload.question,'');
  assert.deepEqual(payload.questionImages,['images/10th_bcs/q6_img1.jpg']);
  const invalidDb=fakeDb();
  await assert.rejects(()=>persistBcsBatch(invalidDb,{batchId:'blank-no-image',sourceFiles:files,approval:imageApproval,results:[{action:'create',record:{...imageRecord,questionImages:[]}}]}),/missing required canonical fields/);
  assert.equal(invalidDb.calls.length,0);
});
