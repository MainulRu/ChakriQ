import test from 'node:test';
import assert from 'node:assert/strict';
import {persistBcsBatch} from './d1-adapter.mjs';

function fakeDb(){
  const calls=[];
  return {calls,prepare(sql){return {sql,bind(...args){return {sql,args}}}},async batch(items){calls.push(...items);return items.map(()=>({success:true}))}};
}
const files=Array.from({length:41},(_,i)=>`data/bcs_db/${i+10}-bcs.json`);

test('rejects non-BCS or incomplete source scope before writes',async()=>{
  const db=fakeDb();
  await assert.rejects(()=>persistBcsBatch(db,{batchId:'b1',sourceFiles:files.slice(1),results:[]}),/exactly 41/);
  await assert.rejects(()=>persistBcsBatch(db,{batchId:'b1',sourceFiles:files.map((x,i)=>i?x:'data/chapterSubjects/a.json'),results:[]}),/Only data\/bcs_db/);
  assert.equal(db.calls.length,0);
});

test('persists create, merge and review into isolated universal tables',async()=>{
  const db=fakeDb();
  const record={id:'q_abc',question:'Q',options:{A:'a',B:'b',C:'c',D:'d'},answer:'A',status:'draft'};
  const result=await persistBcsBatch(db,{batchId:'b1',sourceFiles:files,now:'2026-12-27T00:00:00.000Z',results:[
    {action:'create',record},{action:'merge',record},{action:'review',record:{question:''},reasons:['invalid_content'],source:{type:'bcs',file:files[0]}}
  ]});
  assert.deepEqual(result,{batchId:'b1',scope:'bcs-only',total:3,create:1,merge:1,review:1});
  assert.equal(db.calls.length,4);
  assert.match(db.calls[0].sql,/universal_import_batches/);
  assert.match(db.calls[1].sql,/universal_questions/);
  assert.match(db.calls[3].sql,/universal_review_queue/);
  assert.ok(db.calls.every(x=>!/content_questions|dashboard_question_items/.test(x.sql)));
});
